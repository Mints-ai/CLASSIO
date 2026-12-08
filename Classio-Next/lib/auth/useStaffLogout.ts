"use client";

import { useRef, useState } from "react";
import { createSupabaseBrowserClient } from "../supabase/client";
import { createLogoutAction, type LogoutStatus } from "./client-logout";

export function useStaffLogout(options?: { onSuccess?: () => void }) {
  const onSuccessRef = useRef(options?.onSuccess);
  onSuccessRef.current = options?.onSuccess;
  const [status, setStatus] = useState<LogoutStatus>("idle");
  const [signOut] = useState(() => createLogoutAction({
    requestServerLogout: () => fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    }),
    signOutInBrowser: () => createSupabaseBrowserClient().auth.signOut(),
    // A fresh document starts from the updated Auth cookies and drops the old client.
    navigateToLogin: () => {
      if (onSuccessRef.current) {
        onSuccessRef.current();
      } else {
        window.location.replace("/login");
      }
    },
    resetOnSuccess: Boolean(options?.onSuccess),
    setStatus,
  }));

  return {
    signOut,
    signingOut: status === "pending",
    logoutError: status === "failed"
      ? "Sign-out could not be completed. Your session may still be active. Please try again."
      : null,
  };
}
