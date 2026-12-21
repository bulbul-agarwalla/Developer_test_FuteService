import React, { useState } from "react";
import { ArrowRight, Eye, EyeOff, Building2, ShieldCheck, FileDiff, Bell } from "lucide-react";
import { Brand } from "./Brand";
import { api } from "./api";
import { Architecture } from "./Architecture";
export function Login({ onLogin }) {
  const [visible, show] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    try {
      await api("login", Object.fromEntries(new FormData(e.target)));
      await onLogin();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <main className="login">
      <section>
        <Brand />
        <form onSubmit={submit}>
          <small>WORKSPACE ACCESS</small>
          <h1>Welcome back</h1>
          <p>Sign in to manage project brief changes.</p>
          <label>
            Account ID
            <input
              required
              name="id"
              autoComplete="username"
              placeholder="e.g. alpha-designer"
            />
          </label>
          <label>
            Password
            <div className="password">
              <input
                required
                type={visible ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
              />
              <button
                className="icon"
                type="button"
                aria-label="Toggle password"
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary">
            Sign in <ArrowRight />
          </button>
        </form>
        <footer>
          <Building2 /> Real estate project workspace
        </footer>
      </section>
      <aside>
        <div className="hero-copy">
          <small>MULTI-ORG CHANGE CONTROL</small>
          <h2>Every brief change, verified before launch.</h2>
          <p>
            One workspace for design revisions, evidence-backed diffs, reviewer
            approvals, and department alerts.
          </p>
          <ul className="hero-pills">
            <li>
              <FileDiff /> Evidence-backed diffs
            </li>
            <li>
              <ShieldCheck /> Tenant-isolated reviews
            </li>
            <li>
              <Bell /> Department alerts
            </li>
          </ul>
        </div>
        <Architecture />
      </aside>
    </main>
  );
}
