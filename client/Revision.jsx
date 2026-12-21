import React, { useState } from "react";
import { ArrowRight, ArrowLeftRight, ChevronDown } from "lucide-react";
const date = (value) =>
  new Date(
    value.includes("T") ? value : value.replace(" ", "T") + "Z",
  ).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export function Revision({ version: v, user, approval, send, department }) {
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
          <div className="change-list">
            {changes.map((c) => (
              <details className="change-item" key={c.field}>
                <summary className="change-summary">
                  <div className="change-title">
                    <b>{c.field}</b>
                    <span className="change-preview">
                      <del>{c.oldValue}</del>
                      <ArrowRight />
                      <strong>{c.newValue}</strong>
                    </span>
                  </div>
                  <div className="change-meta">
                    <span className={"badge " + c.department}>
                      {c.department}
                    </span>
                    <span className="badge muted">Inferred</span>
                    <ChevronDown className="chevron" />
                  </div>
                </summary>
                <div className="change-body">
                  <div className="diff-grid">
                    <div className="diff-col before">
                      <small>PREVIOUS · v{v.baseNumber}</small>
                      <div className="diff-val">{c.oldValue}</div>
                      <pre>{c.oldEvidence}</pre>
                    </div>
                    <div className="diff-col after">
                      <small>UPDATED · v{v.number}</small>
                      <div className="diff-val">{c.newValue}</div>
                      <pre>{c.newEvidence}</pre>
                    </div>
                  </div>
                  <div className="action-row">
                    <small>SUGGESTED ACTION</small>
                    <p>{c.action}</p>
                  </div>
                </div>
              </details>
            ))}
          </div>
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
                disabled={(approval?.requireComment ?? true) && !comment.trim()}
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
