import { mkdirSync } from "node:fs";
import { openDatabase } from "./database.js";
import { createApp } from "./app.js";
const dir = process.env.DATA_DIR || "data";
if (!process.env.DATABASE_URL) mkdirSync(dir, { recursive: true });
const db = await openDatabase(dir + "/desk.sqlite", process.env);
const port = Number(process.env.PORT || 3000);
createApp(db, process.env).listen(
  port,
  process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
  () =>
    console.log(
      "Desk listening on port",
      port,
      "(" + db.kind + ")",
    ),
);
