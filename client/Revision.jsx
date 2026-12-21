import React, { useState } from "react";
import { ArrowRight, ArrowLeftRight } from "lucide-react";
const date = (value) =>
  new Date(value.replace(" ", "T") + "Z").toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export function Revision({ version: v, user, send, department }) {
  const [comment, setComment] = useState("");
  const pending = v.status === "Pending";
  const changes = v.changes?.filter(
    (c) => !department || c.department === user.role,
  );
  return (
    <article className="panel">
      <div className="row">
        <h2>
          Version {v.number}{" "}
          {v.baseNumber && <em>compared with v{v.baseNumber}</em>}
        </h2>
        <span className={v.status}>{v.status}</span>
      </div>
      <p>
        {v.filename} · {v.uploader} · {date(v.created)}
      </p>
      {v.content && (
        <details>
          <summary>Original brief</summary>
          <pre>{v.content}</pre>
        </details>
      )}
      {pending && !changes && (
        <>
          <p role="alert">{v.error || "Comparison has not completed."}</p>
          {user.role === "Designer" && (
            <button onClick={() => send("/" + v.id + "/retry")}>
              Retry comparison
            </button>
          )}
        </>
      )}
      {changes && (
        <>
          <h3>
            <ArrowLeftRight />
            {changes.length} {changes.length === 1 ? "change" : "changes"} ·{" "}
            {v.source}
          </h3>
          {changes.map((c) => (
            <section className="change" key={c.field}>
              <div className="row">
                <b>{c.field}</b>
                <em>{c.department} · inferred</em>
              </div>
              <div className="values">
                <del>{c.oldValue}</del>
                <ArrowRight />
                <strong>{c.newValue}</strong>
              </div>
              <p>Suggested action · {c.action}</p>
              <details>
                <summary>View evidence</summary>
                <pre>
                  v{v.baseNumber} &nbsp;{c.oldEvidence}
                  {"\n"}v{v.number} &nbsp;{c.newEvidence}
                </pre>
              </details>
            </section>
          ))}
        </>
      )}
      {pending && changes && user.role === "Reviewer" && (
        <div>
          <label>
            Review comment
            <textarea
              value={comment}
              placeholder="Explain your decision for this revision"
              maxLength="500"
              onChange={(e) => setComment(e.target.value)}
            />
          </label>
          <div className="actions">
            {["Approved", "Rejected"].map((decision) => (
              <button
                key={decision}
                disabled={!comment.trim()}
                className={decision === "Approved" ? "primary" : "reject"}
                onClick={() =>
                  send("/" + v.id + "/decision", () => ({ comment, decision }))
                }
              >
                {decision === "Approved" ? "Approve" : "Reject"} revision
              </button>
            ))}
          </div>
        </div>
      )}
      {v.decided && (
        <div className="decision">
          <b>
            {v.reviewer} · {date(v.decided)}
          </b>
          <div>{v.comment}</div>
        </div>
      )}
    </article>
  );
}
