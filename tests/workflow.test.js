import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.js";
import { createApp } from "../server/app.js";
import { validate, compare } from "../server/comparison.js";

const project = "/projects/A";
const upload = (n) => ({
  filename: "brief.txt",
  content: readFileSync("samples/alpha-v" + n + ".txt", "utf8"),
});
async function setup(t, analyze) {
  const env = { DEMO_PASSWORD: randomUUID() };
  const db = await openDatabase(":memory:", env);
  const server = createApp(db, env, analyze).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await db.close();
  });
  return async (id) => {
    let cookie = "";
    async function request(path, body, status = 200) {
      const res = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api" + path,
        {
          method: body ? "POST" : "GET",
          headers: { cookie, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      assert.equal(res.status, status, path);
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return res.json();
    }
    if (id) await request("/login", { id, password: env.DEMO_PASSWORD });
    return request;
  };
}
test("tenant boundary, authentication and permission checks", async (t) => {
  const login = await setup(t);
  await (
    await login()
  )(project, undefined, 401);
  const beta = await login("beta-reviewer");
  await beta(project, undefined, 404);
  await beta(project + "/versions/1/decision", {}, 404);
  await beta("/projects/B/versions", upload(1), 403);
  const designer = await login("alpha-designer");
  await designer(project + "/versions/1/decision", {}, 403);
  await designer(
    project + "/versions",
    { ...upload(1), filename: "bad.pdf" },
    400,
  );
  await designer(project + "/versions", { ...upload(1), content: " " }, 400);
});
test("timeout, retry, rejection, approval, department routing and duplicate decision", async (t) => {
  let first = true;
  const login = await setup(t, (...args) => {
    if (first) {
      first = false;
      throw Error("timeout");
    }
    return compare(...args);
  });
  const designer = await login("alpha-designer"),
    reviewer = await login("alpha-reviewer"),
    marketing = await login("alpha-marketing"),
    sales = await login("alpha-sales");
  const path = project + "/versions";
  await designer(path, upload(1), 201);
  await designer(path, upload(2), 201);
  const [v] = (await reviewer(project)).versions;
  assert.equal(v.status, "Pending");
  assert.ok(v.error);
  const decision = { decision: "Approved", comment: "Checked both briefs" };
  const url = path + "/" + v.id;
  await reviewer(url + "/decision", decision, 409);
  await designer(url + "/retry", {});
  assert.deepEqual(await marketing(project), { versions: [], alerts: [] });
  await reviewer(url + "/decision", { ...decision, decision: "Rejected" });
  await designer(path, upload(2), 201);
  const [next, rejected, base] = (await reviewer(project)).versions;
  assert.equal(next.base, base.id);
  assert.equal(rejected.status, "Rejected");
  assert.equal(next.changes.length, 3);
  await reviewer(path + "/" + next.id + "/decision", decision);
  await reviewer(path + "/" + next.id + "/decision", decision, 409);
  for (const account of [marketing, sales]) {
    const data = await account(project);
    assert.equal(data.versions.length, 1);
    assert.equal(data.versions[0].status, "Approved");
    assert.equal(data.alerts.length, 1);
    assert.equal(
      data.alerts[0].department,
      account === marketing ? "Marketing" : "Sales",
    );
  }
});
test("fabricated evidence and omitted changes fail closed", () => {
  const change = { field: "Entrance facade", newEvidence: "real" };
  assert.throws(() =>
    validate([change], [{ ...change, newEvidence: "invented" }]),
  );
  assert.throws(() => validate([change], []));
});

test("OpenAI adapter requests strict JSON and accepts grounded output", async (t) => {
  const expected = [
    {
      field: "Entrance facade",
      oldValue: "limestone",
      newValue: "terracotta",
      oldEvidence: "Entrance facade: limestone.",
      newEvidence: "Entrance facade: terracotta.",
      department: "Marketing",
      action: "Update the brochure.",
    },
  ];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    const body = JSON.parse(options.body);
    assert.equal(body.response_format.json_schema.strict, true);
    assert.equal(body.store, false);
    return Response.json({
      choices: [
        { message: { content: JSON.stringify({ changes: expected }) } },
      ],
    });
  });
  assert.deepEqual(
    await compare(expected, upload(1).content, upload(2).content, {
      OPENAI_API_KEY: randomUUID(),
    }),
    expected,
  );
});
