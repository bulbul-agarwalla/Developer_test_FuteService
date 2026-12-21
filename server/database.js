import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import pg from "pg";

export const tenants = [
  {
    id: "alpha",
    name: "Alpha",
    project: "A",
    title: "Cedar Heights",
    roles: ["Designer", "Reviewer", "Marketing", "Sales"],
    branding: {
      accent: "#116552",
      tagline: "Cedar Heights Change Control",
    },
    approval: { requireComment: true },
  },
  {
    id: "beta",
    name: "Beta",
    project: "B",
    title: "Maple Court",
    roles: ["Reviewer", "Designer"],
    seed: "beta-v1.txt",
    branding: {
      accent: "#1e4d7b",
      tagline: "Maple Court Change Control",
    },
    approval: { requireComment: true },
  },
];

export function matches(input, stored) {
  const [salt, hash] = stored.split(".");
  return timingSafeEqual(scryptSync(input, salt, 32), Buffer.from(hash, "hex"));
}

function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => "$" + ++i);
}

function createSqliteAdapter(path) {
  const raw = new DatabaseSync(path);
  raw.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const adapter = {
    kind: "sqlite",
    async get(sql, params = []) {
      return raw.prepare(sql).get(...params);
    },
    async all(sql, params = []) {
      return raw.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      return raw.prepare(sql).run(...params);
    },
    async transaction(fn) {
      raw.exec("BEGIN IMMEDIATE");
      try {
        const value = await fn(adapter);
        raw.exec("COMMIT");
        return value;
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
    async close() {
      raw.close();
    },
  };
  return adapter;
}

function createPgAdapter(connectionString, env) {
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new pg.Pool({
    connectionString,
    ssl:
      env.NODE_ENV === "production" || !isLocal
        ? { rejectUnauthorized: false }
        : false,
  });
  const wrap = (client) => ({
    kind: "postgres",
    async get(sql, params = []) {
      const { rows } = await client.query(toPg(sql), params);
      return rows[0];
    },
    async all(sql, params = []) {
      const { rows } = await client.query(toPg(sql), params);
      return rows;
    },
    async run(sql, params = []) {
      const res = await client.query(toPg(sql), params);
      return { changes: res.rowCount, lastInsertRowid: res.rows[0]?.id };
    },
  });
  return {
    ...wrap(pool),
    async init() {
      await pool.query(
        readFileSync(new URL("./schema.pg.sql", import.meta.url), "utf8"),
      );
    },
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const value = await fn(wrap(client));
        await client.query("COMMIT");
        return value;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

export async function openDatabase(path, env) {
  const db = env.DATABASE_URL
    ? createPgAdapter(env.DATABASE_URL, env)
    : createSqliteAdapter(path);
  if (db.init) await db.init();
  await db.transaction(async (tx) => {
    for (const t of tenants) {
      await tx.run(
        "INSERT INTO organizations(id, name) VALUES(?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name",
        [t.id, t.name],
      );
      await tx.run(
        "INSERT INTO projects(id, org, name) VALUES(?, ?, ?) ON CONFLICT(id) DO NOTHING",
        [t.project, t.id, t.title],
      );
      for (const role of t.roles) {
        const id = t.id + "-" + role.toLowerCase();
        const password =
          env[id.replace("-", "_").toUpperCase() + "_PASSWORD"] ||
          (env.NODE_ENV !== "production" && env.DEMO_PASSWORD);
        if (!password || password.length < 12)
          throw Error("Set a password of at least 12 characters for " + id);
        const existing = await tx.get(
          "SELECT password FROM users WHERE id=?",
          [id],
        );
        if (existing && matches(password, existing.password)) continue;
        const salt = randomBytes(16).toString("hex");
        await tx.run(
          "INSERT INTO users(id, org, role, password) VALUES(?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET password=excluded.password",
          [
            id,
            t.id,
            role,
            salt + "." + scryptSync(password, salt, 32).toString("hex"),
          ],
        );
        await tx.run('DELETE FROM sessions WHERE "user"=?', [id]);
      }
      if (t.seed) {
        const seeded = await tx.get(
          "SELECT id FROM versions WHERE project=? AND number=1",
          [t.project],
        );
        if (!seeded) {
          await tx.run(
            "INSERT INTO versions(project,number,filename,content,uploader,status) VALUES(?,1,?,?,?,'Baseline') ON CONFLICT(project,number) DO NOTHING",
            [
              t.project,
              t.seed,
              readFileSync(
                new URL("../samples/" + t.seed, import.meta.url),
                "utf8",
              ),
              t.id + "-designer",
            ],
          );
        }
      }
    }
  });
  return db;
}
