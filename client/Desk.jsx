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
async function readBriefFile(file, label) {
  const name = file?.name?.toLowerCase() || "";
  if (name.endsWith(".txt")) {
    if (file.size > 16384)
      throw Error("TXT file must be up to 16 KB for " + label + ".");
    return { filename: file.name, content: await file.text() };
  }
  if (name.endsWith(".pdf")) {
    if (file.size > 524288)
      throw Error("PDF file must be up to 512 KB for " + label + ".");
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192)
      bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { filename: file.name, pdfBase64: btoa(bin) };
  }
  throw Error("Choose a TXT or text-based PDF for " + label + ".");
}
function UploadForm({ current, upload }) {
  const [baseline, setBaseline] = useState();
  const [updated, setUpdated] = useState();
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        upload(async () => {
          const items = [];
          if (!current) {
            items.push(await readBriefFile(baseline, "the baseline brief"));
            if (updated) {
              items.push(await readBriefFile(updated, "the updated version"));
            }
          } else {
            items.push(await readBriefFile(updated, "the updated version"));
          }
          return items;
        });
      }}
    >
      <h2>Upload brief for comparison</h2>
      <p>
        Use a TXT (up to 16 KB) or text-based PDF (up to 512 KB).{" "}
        {current
          ? "Your new file will be compared against the current baseline."
          : "Upload the baseline first, or pick both files to compare in one step."}
      </p>
      <div className="upload-grid">
        <div className="upload-box">
          <small>1 · BASELINE BRIEF</small>
          {current ? (
            <>
              <h3>
                <FileText /> v{current.number} · {current.filename}
              </h3>
              <p>
                Status: <strong>{current.status}</strong>. All new uploads are
                compared against this version.
              </p>
            </>
          ) : (
            <>
              <label htmlFor="baseline-file">
                Baseline file (first version)
              </label>
              <input
                id="baseline-file"
                type="file"
                required
                accept=".txt,.pdf"
                onChange={(e) => setBaseline(e.target.files[0])}
              />
              <p>Stored as v1 reference outside the approved feed.</p>
            </>
          )}
        </div>
        <div className="upload-box">
          <small>2 · UPDATED VERSION</small>
          <label htmlFor="updated-file">
            Updated brief {current ? "(required)" : "(optional now)"}
          </label>
          <input
            id="updated-file"
            type="file"
            required={Boolean(current)}
            accept=".txt,.pdf"
            onChange={(e) => setUpdated(e.target.files[0])}
          />
          <p>
            {current
              ? "Compared automatically against v" + current.number + "."
              : "If selected, it uploads after the baseline and runs comparison automatically."}
          </p>
        </div>
      </div>
      <button className="primary">
        <Upload />
        {current
          ? "Upload & compare against v" + current.number
          : updated
            ? "Upload baseline & compare"
            : "Upload baseline"}
      </button>
    </form>
  );
}
export function Desk({
  session: { projects, user, source, branding, approval },
  exit,
}) {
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
    document.documentElement.style.setProperty(
      "--accent",
      branding?.accent || "#116552",
    );
  }, [branding]);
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
  function upload(getItems) {
    run(async () => {
      const items = await getItems();
      try {
        for (const body of items) {
          await api(path + "/versions", body);
        }
      } finally {
        await refresh();
      }
      select("Review");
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
                {branding?.tagline ? " · " + branding.tagline.toUpperCase() : ""}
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
            <UploadForm current={current} upload={upload} />
          ) : list.length ? (
            list.map((v) => (
              <Revision
                key={v.id}
                version={v}
                user={user}
                approval={approval}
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
