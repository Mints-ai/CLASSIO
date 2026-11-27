type Snapshot = Record<string, unknown>;
type SavedDemo = { snapshot: Snapshot | null; revision: number };

export const usesBrowserStorage = process.env.NEXT_PUBLIC_CLASSIO_STORAGE !== "postgres";

function connectBrowserDemo() {
  const key = "classroom-day-demo-v1";
  let snapshot: Snapshot | null = null;
  try { snapshot = JSON.parse(localStorage.getItem(key) ?? "null"); }
  catch {}
  return {
    snapshot,
    save(value: Snapshot, announce: (message: string) => void) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        announce("Browser storage is unavailable. Changes will last until this page closes.");
        return false;
      }
    },
  };
}

export async function connectDemo(signal: AbortSignal) {
  if (usesBrowserStorage) return connectBrowserDemo();
  const response = await fetch("/api/demo/state", {cache: "no-store", signal});
  if (!response.ok) throw new Error("Could not open demo storage.");
  const current: SavedDemo = await response.json();
  let revision = current.revision;
  let pending: string | undefined;
  let saving = false;
  let blocked = false;

  async function flush(announce: (message: string) => void) {
    if (saving || blocked) return;
    saving = true;
    try {
      while (pending !== undefined && !signal.aborted) {
        const snapshot = pending;
        pending = undefined;
        const result = await fetch("/api/demo/state", {
          method: "PUT", headers: {"Content-Type": "application/json"},
          body: `{"revision":${revision},"snapshot":${snapshot}}`, keepalive: snapshot.length < 12000,
        });
        if (result.status === 409) {
          blocked = true;
          announce("Another tab saved changes. Reload before editing again.");
          return;
        }
        if (!result.ok) throw new Error("Failed to save.");
        revision = (await result.json()).revision;
      }
    } catch {
      announce("Changes could not be saved. Make another edit to retry before closing this page.");
    } finally { saving = false; }
  }

  return {
    snapshot: current.snapshot,
    save(snapshot: Snapshot, announce: (message: string) => void) {
      if (blocked) { announce("Reload before editing again."); return false; }
      pending = JSON.stringify(snapshot);
      void flush(announce);
      return true;
    },
  };
}
