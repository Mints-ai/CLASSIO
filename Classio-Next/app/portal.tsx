"use client";

import { useEffect, useRef, useState } from "react";

import type { AuthSession } from "../lib/auth";

export default function Portal({ session, onLogout }: { session: AuthSession; onLogout: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState("Loading Classio…");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const target = root.current;
    if (!target) return;
    const controller = new AbortController();
    let dispose: (() => void) | undefined;
    import("../feature/portal").then(async ({ mount }) => {
      if (controller.signal.aborted) return;
      dispose = await mount(target, controller.signal, session);
      if (!controller.signal.aborted) setLoading("");
    }).catch(() => {
      if (!controller.signal.aborted) setLoading("Classio could not connect to its data store.");
    });
    return () => { controller.abort(); dispose?.(); };
  }, [attempt, session]);

  return <div ref={root}>
    <a className="skip" href="#main">Skip to content</a>
    <div className="app portal-app">
      <aside className="sidebar" data-menu-open={menuOpen}>
        <div className="portal-brand-row">
          <a className="brand" href="#today" onClick={() => setMenuOpen(false)}><span className="brand-mark" aria-hidden="true">◒</span><span>Classio</span></a>
          <button type="button" className="portal-menu-toggle" aria-expanded={menuOpen} aria-controls="portal-menu" onClick={() => setMenuOpen(open => !open)}>
            <span aria-hidden="true">☰</span> Menu
          </button>
        </div>
        <div id="portal-menu" className="portal-menu" onKeyDown={event => {
          if (event.key === "Escape" && menuOpen) {
            setMenuOpen(false);
            root.current?.querySelector<HTMLButtonElement>(".portal-menu-toggle")?.focus();
          }
        }}>
          <p className="school-name">Sunrise Public School</p>
          <nav id="navigation" aria-label="Dashboard sections" onClick={() => setMenuOpen(false)} />
          <div className="sidebar-bottom">
            <div id="profile" className="profile" />
            <div className="portal-account-actions">
              <button type="button" id="reset" className="reset" hidden>Reset demo</button>
              <button type="button" className="reset login-sign-out" onClick={onLogout}>Sign out</button>
            </div>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="portal-location">
            <span id="portal-role" className="portal-role" />
            <strong id="portal-section" />
          </div>
          <span id="portal-class" className="portal-class">Classes 1–4</span>
          <div id="teacher-status" hidden />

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
