import React, { useState, useEffect } from "react";
import {
  LogOut,
  Upload,
  FileText,
  Clock3,
  CheckCircle2,
  Bell,
  History,
  RefreshCw,
} from "lucide-react";
import { Architecture } from "./Architecture";
import { Brand } from "./Brand";
import { Revision } from "./Revision";
import { api } from "./api";
function UploadForm({ send }) {
  const [file, setFile] = useState();
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        send("", async () => {
          if (
            !file ||
            file.size > 16384 ||
            !file.name.toLowerCase().endsWith(".txt")
          )
            throw Error("Choose a TXT file up to 16 KB.");
          return { filename: file.name, content: await file.text() };
        });
      }}
    >
      <h2>Upload brief</h2>
      <p>
        Use the project TXT template, up to 16 KB. The first file establishes
        the baseline. Later uploads run a comparison automatically.
      </p>
      <input
        type="file"
        required
        accept=".txt"
        onChange={(e) => setFile(e.target.files[0])}
      />
      <button className="primary">
        <Upload />
        Upload version
      </button>
    </form>
  );
}
export function Desk({ session: { projects, user, source }, exit }) {
  const [project, setProject] = useState(projects[0]);
  const department = ["Marketing", "Sales"].includes(user.role);
  const [tab, select] = useState(department ? "Approved" : "Review");
  const [{ versions, alerts }, setData] = useState({
    versions: [],
    alerts: [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = "projects/" + project.id;
  async function run(task) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (err) {
      if (err.status === 401) exit();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setData(await api(path));
  }
  useEffect(() => {
    run(refresh);
  }, [project]);
  function send(route, getBody = () => ({})) {
    run(async () => {
      await api(path + "/versions" + route, await getBody());
      await refresh();
      select(route.endsWith("decision") ? "History" : "Review");
    });
  }
  const pending = versions.filter((v) => v.status === "Pending");
  const approved = versions.filter((v) => v.status === "Approved");
  const current = approved[0] || versions.find((v) => v.status === "Baseline");
  const tabs = department
    ? { Approved: CheckCircle2, Alerts: Bell }
    : { Review: Clock3, Versions: FileText, Approved: CheckCircle2, History };
  const list = {
    Review: pending,
    Versions: versions,
    Approved: approved,
    History: versions.filter((v) => v.decided),
    Alerts: approved.filter((v) => alerts.some((a) => a.version === v.id)),
  }[tab];
  return (
    <>
      <header>
        <nav>
          <Brand />
          <div className="actions">
            <div className="avatar">
              {user.name[0]}
              {user.role[0]}
            </div>
            <b>
              {user.name} {user.role}
            </b>
            <button
              title="Sign out"
              aria-label="Sign out"
              className="icon"
              onClick={() =>
                run(async () => {
                  await api("logout", {});
                  exit();
                })
              }
            >
              <LogOut />
            </button>
          </div>
        </nav>
      </header>
      <main className="desk">
        <fieldset disabled={busy}>
          <div className="row">
            <div>
              <small>
                {user.name.toUpperCase()} &nbsp; / &nbsp; PROJECT {project.id}
              </small>
              <h1>{project.name}</h1>
            </div>
            <div className="actions">
              <button aria-label="Refresh" onClick={() => run(refresh)}>
                <RefreshCw />
              </button>
              {user.role === "Designer" && !pending.length && (
                <button className="primary" onClick={() => select("Upload")}>
                  <Upload />
                  Upload brief
                </button>
              )}
            </div>
          </div>
          {projects.length > 1 && (
            <select
              onChange={(e) => setProject(projects[e.target.selectedIndex])}
            >
              {projects.map((p) => (
                <option key={p.id}>{p.name}</option>
              ))}
            </select>
          )}
          <p>
            {current
              ? "Current version · v" + current.number
              : "No current version"}{" "}
            &nbsp; | &nbsp;{" "}
            {department
              ? alerts.length + " department alerts"
              : source + " comparison"}
          </p>
          <div className="tabs">
            {Object.entries(tabs).map(([label, Icon]) => (
              <button
                key={label}
                className={tab === label ? "active" : ""}
                onClick={() => {
                  select(label);
                  setError("");
                }}
              >
                <Icon />
                {label}
                {label === "Review" && <i>{pending.length}</i>}
                {label === "Alerts" && <i>{alerts.length}</i>}
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          {busy && <p role="status">Updating workspace…</p>}
          {tab === "Upload" ? (
            <UploadForm send={send} />
          ) : list.length ? (
            list.map((v) => (
              <Revision
                key={v.id}
                version={v}
                user={user}
                send={send}
                department={tab === "Alerts"}
              />
            ))
          ) : (
            <div className="empty panel">
              <div>
                <small>{tab.toUpperCase()}</small>
                <h2>
                  {tab === "Review"
                    ? current
                      ? "All caught up"
                      : "Start with a baseline"
                    : {
                        Approved: "No approved changes yet",
                        History: "No decisions yet",
                        Alerts: "No department alerts yet",
                        Versions: "No versions yet",
                      }[tab]}
                </h2>
                <p>
                  {tab === "Review"
                    ? current
                      ? "There are no pending revisions."
                      : "The first project brief will be used to compare future revisions."
                    : "Reviewed revisions will appear here."}
                </p>
                {current && !department && (
                  <button onClick={() => select("Versions")}>
                    <FileText />
                    View versions
                  </button>
                )}
              </div>
              <Architecture />
            </div>
          )}
        </fieldset>
      </main>
    </>
  );
}
