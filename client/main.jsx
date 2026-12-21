import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import { api } from "./api";
import { Desk } from "./Desk";
import { Login } from "./Login";
function App() {
  const [session, set] = useState();
  async function load() {
    set(await api("me"));
  }
  useEffect(() => {
    load().catch(() => set(null));
  }, []);
  return session === undefined ? null : session ? (
    <Desk session={session} exit={() => set(null)} />
  ) : (
    <Login onLogin={load} />
  );
}
createRoot(document.getElementById("root")).render(<App />);
