export type LogoutStatus = "idle" | "pending" | "failed";

type LogoutActions = {
  requestServerLogout: () => Promise<Pick<Response, "ok" | "redirected" | "json">>;
  signOutInBrowser: () => Promise<{ error: unknown | null }>;
  navigateToLogin: () => void;
  setStatus: (status: LogoutStatus) => void;
  resetOnSuccess?: boolean;
};

async function confirmLogout({ requestServerLogout, signOutInBrowser }: LogoutActions) {
  try {
    const response = await requestServerLogout();
    if (response.ok && !response.redirected && (await response.json())?.ok === true) return true;
  } catch {
    // Try the browser SDK if the server did not confirm sign-out.
  }

  try {
    const { error } = await signOutInBrowser();
    return error === null;
  } catch {
    return false;
  }
}

export function createLogoutAction(actions: LogoutActions) {
  let pending = false;

  return async function signOut() {
    if (pending) return;
    pending = true;
    actions.setStatus("pending");

    if (await confirmLogout(actions)) {
      actions.navigateToLogin();
      if (actions.resetOnSuccess) {
        pending = false;
        actions.setStatus("idle");
      }
      return true;
    }

    pending = false;
    actions.setStatus("failed");
    return false;
  };
}
