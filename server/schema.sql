PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS organizations(id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY, org TEXT NOT NULL REFERENCES organizations, role TEXT NOT NULL CHECK(role IN ('Designer','Reviewer','Marketing','Sales')), password TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT REFERENCES users, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, org TEXT NOT NULL REFERENCES organizations, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versions(
 id INTEGER PRIMARY KEY, project TEXT NOT NULL REFERENCES projects, number INTEGER NOT NULL,
 filename TEXT NOT NULL, content TEXT NOT NULL, uploader TEXT NOT NULL REFERENCES users,
 created TEXT DEFAULT CURRENT_TIMESTAMP, base INTEGER REFERENCES versions,
 status TEXT NOT NULL CHECK(status IN ('Baseline','Pending','Approved','Rejected')),
 changes TEXT, source TEXT, error TEXT, UNIQUE(project,number)
);
CREATE UNIQUE INDEX IF NOT EXISTS single_pending ON versions(project) WHERE status='Pending';
CREATE TABLE IF NOT EXISTS decisions(
 version INTEGER PRIMARY KEY REFERENCES versions, reviewer TEXT NOT NULL REFERENCES users,
 decision TEXT NOT NULL CHECK(decision IN ('Approved','Rejected')), comment TEXT NOT NULL, decided TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS alerts(
 version INTEGER REFERENCES decisions(version), department TEXT NOT NULL, PRIMARY KEY(version,department)
);
