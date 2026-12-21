import express from "express";
import { randomBytes } from "node:crypto";
import { matches, tenants } from "./database.js";
import { parse, diff, compare, extractPdfText } from "./comparison.js";

function check(condition, status, message) {
  if (!condition) throw Object.assign(Error(message), { status });
}
function limit(count) {
  const attempts = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [key, value] of attempts)
      if (value.until <= now) attempts.delete(key);
    const key = req.user?.id || req.ip;
    const bucket = attempts.get(key) || { until: now + 60000, total: 0 };
    attempts.set(key, bucket);
    check(
      ++bucket.total <= count,
      429,
      "Too many requests. Try again in a minute.",
    );
    next();
  };
}
export function createApp(db, env, analyze = compare) {
  const app = express();
  const live = env.NODE_ENV === "production";
  const source = env.OPENAI_API_KEY
    ? "OpenAI"
    : env.NEON_AI_GATEWAY_TOKEN
      ? "Neon AI Gateway"
      : "Offline rules";
  const busy = new Set();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "Content-Security-Policy":
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    if (req.method === "POST")
      check(req.is("application/json"), 415, "JSON required");
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.get("/api/health", async (req, res) => {
    await db.get("SELECT 1 AS ok");
    res.json({
      ok: true,
      db: db.kind,
      neon: {
        branch: env.NEON_BRANCH || null,
        auth: Boolean(env.NEON_AUTH_BASE_URL && env.NEON_AUTH_JWKS_URL),
        aiGateway: Boolean(
          env.NEON_AI_GATEWAY_BASE_URL && env.NEON_AI_GATEWAY_TOKEN,
        ),
        functions: Boolean(env.NEON_FUNCTION_HOST_SUFFIX),
        realtime: Boolean(env.NEON_REALTIME_URL && env.NEON_REALTIME_SECRET),
      },
    });
  });
  app.post("/api/login", limit(20), async (req, res) => {
    const { id, password } = req.body;
    const user =
      typeof id === "string"
        ? await db.get("SELECT * FROM users WHERE id=?", [id])
        : null;
    check(
      user && typeof password === "string" && matches(password, user.password),
      401,
      "Check your account and password.",
    );
    const token = randomBytes(32).toString("hex");
    await db.run("DELETE FROM sessions WHERE expires<=?", [Date.now()]);
    await db.run('INSERT INTO sessions(token, "user", expires) VALUES(?,?,?)', [
      token,
      id,
      Date.now() + 8 * 3600000,
    ]);
    res
      .cookie("desk", token, {
        httpOnly: true,
        sameSite: "strict",
        secure: live,
      })
      .json({});
  });
  app.use("/api", async (req, res, next) => {
    req.token =
      req.headers.cookie?.match(/(?:^|; *)desk=([a-f0-9]{64})/)?.[1] || "";
    req.user = await db.get(
      'SELECT u.id,u.role,u.org,o.name FROM sessions s JOIN users u ON s."user"=u.id JOIN organizations o ON o.id=u.org WHERE token=? AND expires>?',
      [req.token, Date.now()],
    );
    check(req.user, 401, "Sign in to continue.");
    next();
  });
  app.post("/api/logout", async (req, res) => {
    await db.run("DELETE FROM sessions WHERE token=?", [req.token]);
    res.clearCookie("desk").json({});
  });
  app.get("/api/me", async (req, res) => {
    const tenant = tenants.find((t) => t.id === req.user.org);
    res.json({
      user: req.user,
      source,
      branding: tenant?.branding || { accent: "#116552", tagline: "" },
      approval: tenant?.approval || { requireComment: true },
      projects: await db.all("SELECT id,name FROM projects WHERE org=?", [
        req.user.org,
      ]),
    });
  });
  // Resolve the tenant boundary before every project read or mutation.
  app.use("/api/projects/:project", async (req, res, next) => {
    req.project = await db.get("SELECT * FROM projects WHERE id=? AND org=?", [
      req.params.project,
      req.user.org,
    ]);
    check(req.project, 404, "Project unavailable.");
    next();
  });
  const path = "/api/projects/:project";
  app.get(path, async (req, res) => {
    const department = ["Marketing", "Sales"].includes(req.user.role);
    const versions = await db.all(
      `SELECT v.*,d.comment,d.decided,d.reviewer,b.number AS "baseNumber" FROM versions v LEFT JOIN decisions d ON v.id=d.version LEFT JOIN versions b ON b.id=v.base WHERE v.project=? AND (?=0 OR v.status='Approved') ORDER BY v.number DESC`,
      [req.project.id, Number(department)],
    );
    for (const v of versions) {
      v.changes = v.changes ? JSON.parse(v.changes) : null;
      if (department) {
        delete v.content;
        delete v.comment;
      }
    }
    const alerts = await db.all(
      "SELECT a.* FROM alerts a JOIN versions v ON a.version=v.id WHERE v.project=? AND a.department=? ORDER BY v.number DESC",
      [req.project.id, req.user.role],
    );
    res.json({ versions, alerts });
  });
  const designer = (req, res, next) => {
    check(req.user.role === "Designer", 403, "Designer access required.");
    next();
  };
  const quota = limit(8);
  app.post(path + "/versions", designer, quota, async (req, res) => {
    const { filename, content: rawContent, pdfBase64 } = req.body;
    const p = req.project;
    const isPdf = typeof filename === "string" && /^[^/\\]{1,120}\.pdf$/i.test(filename);
    const isTxt = typeof filename === "string" && /^[^/\\]{1,120}\.txt$/i.test(filename);
    check(isTxt || isPdf, 400, "Choose a TXT (up to 16 KB) or text-based PDF (up to 512 KB).");
    let content = rawContent;
    if (isPdf) {
      check(typeof pdfBase64 === "string" && pdfBase64.length <= 720000, 400, "PDF file is missing or exceeds 512 KB.");
      content = await extractPdfText(pdfBase64);
      check(content && Buffer.byteLength(content) <= 16384, 400, "Could not extract valid text from PDF. Upload a text-based PDF or TXT.");
    } else {
      check(
        typeof content === "string" && Buffer.byteLength(content) <= 16384,
        400,
        "Choose a TXT file up to 16 KB.",
      );
    }
    const after = parse(content, p.name);
    check(
      after,
      400,
      "Check the project name and all required fields against the sample TXT.",
    );
    const latest = await db.get(
      "SELECT * FROM versions WHERE project=? ORDER BY number DESC LIMIT 1",
      [p.id],
    );
    check(
      latest?.status !== "Pending",
      409,
      "Resolve the pending revision first.",
    );
    const base = await db.get(
      "SELECT * FROM versions WHERE project=? AND status IN ('Baseline','Approved') ORDER BY number DESC LIMIT 1",
      [p.id],
    );
    if (base)
      check(
        diff(parse(base.content, p.name), after).length,
        400,
        "No fields changed against the current brief.",
      );
    const inserted = await db.get(
      "INSERT INTO versions(project,number,filename,content,uploader,base,status) VALUES(?,?,?,?,?,?,?) RETURNING id",
      [
        p.id,
        (latest?.number || 0) + 1,
        filename,
        content,
        req.user.id,
        base?.id ?? null,
        base ? "Pending" : "Baseline",
      ],
    );
    if (base) await runComparison(inserted.id, p);
    res.status(201).json({});
  });
  async function runComparison(id, p) {
    const v = await db.get(
      "SELECT v.content,b.content AS prior FROM versions v JOIN versions b ON v.base=b.id WHERE v.id=? AND v.project=? AND v.status='Pending' AND v.changes IS NULL",
      [Number(id), p.id],
    );
    check(
      v && !busy.has(String(id)),
      409,
      "Comparison unavailable or already running.",
    );
    busy.add(String(id));
    try {
      const expected = diff(parse(v.prior, p.name), parse(v.content, p.name));
      const changes = await analyze(expected, v.prior, v.content, env);
      await db.run(
        "UPDATE versions SET changes=?,source=?,error=NULL WHERE id=? AND project=?",
        [JSON.stringify(changes), source, Number(id), p.id],
      );
    } catch (error) {
      console.warn(
        "Comparison failed",
        id,
        error.name,
        error.message.startsWith("OpenAI HTTP") ? error.message : "",
      );
      await db.run("UPDATE versions SET error=? WHERE id=? AND project=?", [
        "Comparison failed. The revision is saved. A designer can retry.",
        Number(id),
        p.id,
      ]);
    } finally {
      busy.delete(String(id));
    }
  }
  app.post(path + "/versions/:id/retry", designer, quota, async (req, res) => {
    check(/^[1-9]\d*$/.test(req.params.id), 400, "Invalid version.");
    await runComparison(req.params.id, req.project);
    res.json({});
  });
  app.post(path + "/versions/:id/decision", async (req, res) => {
    check(req.user.role === "Reviewer", 403, "Reviewer access required.");
    const tenant = tenants.find((t) => t.id === req.user.org);
    const requireComment = tenant?.approval?.requireComment ?? true;
    const { decision, comment = "" } = req.body;
    check(
      ["Approved", "Rejected"].includes(decision) &&
        typeof comment === "string" &&
        (!requireComment || comment.trim()) &&
        comment.length <= 500,
      400,
      requireComment
        ? "Choose a decision and include a comment."
        : "Choose a decision.",
    );
    await db.transaction(async (tx) => {
      const version = await tx.get(
        "UPDATE versions SET status=? WHERE project=? AND id=? AND status='Pending' AND changes IS NOT NULL RETURNING id,changes",
        [decision, req.project.id, Number(req.params.id)],
      );
      check(
        version,
        409,
        "Revision is not ready or has already been reviewed.",
      );
      await tx.run(
        "INSERT INTO decisions(version,reviewer,decision,comment) VALUES(?,?,?,?)",
        [version.id, req.user.id, decision, comment.trim()],
      );
      if (decision === "Approved")
        for (const change of JSON.parse(version.changes))
          await tx.run(
            "INSERT INTO alerts(version,department) VALUES(?,?) ON CONFLICT(version,department) DO NOTHING",
            [version.id, change.department],
          );
    });
    res.json({});
  });
  app.use("/api", (req, res) => res.sendStatus(404));
  app.use(express.static("dist"));
  app.use((err, req, res, next) => {
    if (!err.status) console.error(err.name, err.code);
    res.status(err.status || 500).json({
      error: err.type
        ? "Invalid or oversized request."
        : err.status
          ? err.message
          : "Unable to complete request.",
    });
  });
  return app;
}
