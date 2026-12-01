"use client";

import { useEffect, useRef, useState } from "react";
import type { AuthSession } from "../lib/auth";

export default function Portal({
  session,
  onLogout,
}: {
  session: AuthSession;
  onLogout: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState("Loading Classio…");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const target = root.current;
    if (!target) return;
    const controller = new AbortController();
    let dispose: (() => void) | undefined;
    import("../feature/portal")
      .then(async ({ mount }) => {
        if (controller.signal.aborted) return;
        dispose = await mount(target, controller.signal, session);
        if (!controller.signal.aborted) setLoading("");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoading("Classio could not connect to its data store.");
        }
      });
    return () => {
      controller.abort();
      dispose?.();
    };
  }, [attempt, session]);

  return (
    <div ref={root}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="app">
        <aside className="sidebar">
          <a className="brand" href="#today" title="Classio · Sunrise Public School">
            <span className="brand-mark" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
              </svg>
            </span>
            <span className="brand-text">
              classio<span className="brand-period">.</span>
            </span>
          </a>
          <p className="school-name">Sunrise Public School</p>
          <nav id="navigation" aria-label="Dashboard sections" />
          <div className="sidebar-bottom">
            <div className="sidebar-actions">
              <button type="button" id="reset" className="reset" title="Reset demo" hidden>
                <span aria-hidden="true">↺</span>
                <span className="nav-label">Reset demo</span>
              </button>
              <button
                type="button"
                className="reset sign-out"
                title="Sign out"
                onClick={onLogout}
              >
                <span aria-hidden="true">↪</span>
                <span className="nav-label">Sign out</span>
              </button>
            </div>
            <div id="profile" className="profile" />
          </div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="portal-location">
              <span id="portal-role" className="portal-role" />
              <strong id="portal-section" />
            </div>
            <span id="portal-class" className="portal-class">
              Classes 1–4
            </span>
            <div id="teacher-status" hidden />
          </header>
          <div id="simulation-guide" hidden />
          {loading && (
            <div className="main" role="status">
              <p>{loading}</p>
              {loading.startsWith("Classio could") && (
                <button
                  className="btn secondary"
                  onClick={() => {
                    setLoading("Loading Classio…");
                    setAttempt((current) => current + 1);
                  }}
                >
                  Retry
                </button>
              )}
            </div>
          )}
          <main id="main" className="main" tabIndex={-1} />
        </div>
      </div>
      <dialog id="dialog" aria-labelledby="dialog-title" />
      <div id="status" className="toast" role="status" aria-live="polite" />
    </div>
  );
}
