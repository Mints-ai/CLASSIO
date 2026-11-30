"use client";

import { useEffect, useRef, useState } from "react";
import type { ClassioRole } from "../lib/auth";

interface PortalProps {
  initialRole?: ClassioRole;
  onLogout?: () => void;
}

export default function Portal({ initialRole = "management", onLogout }: PortalProps) {
  const root = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState("Loading Classio…");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const target = root.current;
    if (!target) return;
    const controller = new AbortController();
    let dispose: (() => void) | undefined;
    import("../feature/portal").then(async ({ mount }) => {
      if (controller.signal.aborted) return;
      dispose = await mount(target, controller.signal, { initialRole });
      if (!controller.signal.aborted) setLoading("");
    }).catch(() => {
      if (!controller.signal.aborted) setLoading("Classio could not connect to its data store.");
    });
    return () => { controller.abort(); dispose?.(); };
  }, [attempt, initialRole]);

  return <div ref={root}>
    <a className="skip" href="#main">Skip to content</a>
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#today"><span className="brand-mark" aria-hidden="true">◒</span><span>Classio</span></a>
        <p className="school-name">Sunrise Public School</p>
        <nav id="navigation" aria-label="Dashboard sections" />
        <div className="sidebar-bottom">
          <div className="sidebar-actions">
            <button type="button" id="reset" className="reset" hidden>Reset demo</button>
            {onLogout && <button type="button" className="reset sign-out" onClick={onLogout}>Sign out</button>}
          </div>
          <div id="profile" className="profile" />
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="location"><span>Sunrise Public School</span><span aria-hidden="true">/</span><strong>Classes 1–4</strong></div>
          <div id="teacher-status" hidden />
          <div className="role-control"><span id="role-label">Demo view</span><div className="roles" id="roles" role="group" aria-labelledby="role-label" /></div>
        </header>
        <div id="simulation-guide" hidden />
        {loading && <div className="main" role="status">
          <p>{loading}</p>
          {loading.startsWith("Classio could") && <button className="btn secondary" onClick={() => { setLoading("Loading Classio…"); setAttempt((current) => current + 1); }}>Retry</button>}
        </div>}
        <main id="main" className="main" tabIndex={-1} />
      </div>
    </div>
    <dialog id="dialog" aria-labelledby="dialog-title" />
    <div id="status" className="toast" role="status" aria-live="polite" />
  </div>;
}
