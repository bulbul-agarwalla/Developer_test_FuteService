import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const tenants = [
  {
    id: "alpha",
    name: "Alpha",
    project: "A",
    title: "Cedar Heights",
    roles: ["Designer", "Reviewer", "Marketing", "Sales"],
  },
  {
    id: "beta",
    name: "Beta",
    project: "B",
    title: "Maple Court",
    roles: ["Reviewer", "Designer"],
    seed: "beta-v1.txt",
  },
];
export function matches(input, stored) {
  const [salt, hash] = stored.split(".");
  return timingSafeEqual(scryptSync(input, salt, 32), Buffer.from(hash, "hex"));
}
export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
export function openDatabase(path, env) {
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  transaction(db, () => {
    for (const t of tenants) {
      db.prepare(
        "INSERT INTO organizations VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name",
      ).run(t.id, t.name);
      db.prepare("INSERT OR IGNORE INTO projects VALUES(?,?,?)").run(
        t.project,
        t.id,
        t.title,
      );
      for (const role of t.roles) {
        const id = t.id + "-" + role.toLowerCase();
        const password =
          env[id.replace("-", "_").toUpperCase() + "_PASSWORD"] ||
          (env.NODE_ENV !== "production" && env.DEMO_PASSWORD);
        if (!password || password.length < 12)
          throw Error("Set a password of at least 12 characters for " + id);
        const existing = db
          .prepare("SELECT password FROM users WHERE id=?")
          .get(id);
        if (existing && matches(password, existing.password)) continue;
        const salt = randomBytes(16).toString("hex");
        db.prepare(
          "INSERT INTO users VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET password=excluded.password",
        ).run(
          id,
          t.id,
          role,
          salt + "." + scryptSync(password, salt, 32).toString("hex"),
        );
        db.prepare("DELETE FROM sessions WHERE user=?").run(id);
      }
      if (t.seed)
        db.prepare(
          "INSERT OR IGNORE INTO versions(project,number,filename,content,uploader,status) VALUES(?,1,?,?,?,'Baseline')",
        ).run(
          t.project,
          t.seed,
          readFileSync(
            new URL("../samples/" + t.seed, import.meta.url),
            "utf8",
          ),
          t.id + "-designer",
        );
    }
  });
  return db;
}
