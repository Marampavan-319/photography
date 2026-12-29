"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { restoreBackend } from "@/lib/backend-v2";
import { getAmbassadorSession, type AmbassadorSession } from "@/lib/ambassador-demo";

export type AmbassadorSessionStatus =
  | "restoring"
  | "authenticated"
  | "unauthenticated"
  | "error";

let sharedRestorePromise: Promise<unknown> | null = null;

function deduplicatedRestoreBackend(): Promise<unknown> {
  if (!sharedRestorePromise) {
    sharedRestorePromise = restoreBackend().finally(() => {
      sharedRestorePromise = null;
    });
  }
  return sharedRestorePromise!;
}

export function useAmbassadorSession() {
  const router = useRouter();
  const [status, setStatus] = useState<AmbassadorSessionStatus>("restoring");
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const generationRef = useRef(0);

  const retry = useCallback(() => {
    setErrorMessage(null);
    setStatus("restoring");
    setAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const currentGen = ++generationRef.current;

    const verify = async () => {
      setStatus("restoring");
      setErrorMessage(null);

      try {
        if (!getAmbassadorSession()) {
          await deduplicatedRestoreBackend();
        }
      } catch (err) {
        if (!active || generationRef.current !== currentGen) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Unable to verify your session. Please check your connection and retry.";
        setErrorMessage(msg);
        setStatus("error");
        return;
      }

      if (!active || generationRef.current !== currentGen) return;

      const parsed = getAmbassadorSession();
      if (!parsed) {
        setSession(null);
        setStatus("unauthenticated");
        router.replace("/ambassador/auth");
        return;
      }

      setSession(parsed);
      setStatus("authenticated");
    };

    void verify();

    const handleRevoked = (event:Event) => {
      const detail=(event as CustomEvent).detail;if(detail?.reason==="login"||(detail?.portal&&detail.portal!=="ambassador"))return;
      generationRef.current++;
      if (!active) return;
      setSession(null);
      setStatus("unauthenticated");
      router.replace("/ambassador/auth");
    };

    window.addEventListener("mp-session-ended", handleRevoked);
    window.addEventListener("mp-account-access-revoked", handleRevoked);

    return () => {
      active = false;
      window.removeEventListener("mp-session-ended", handleRevoked);
      window.removeEventListener("mp-account-access-revoked", handleRevoked);
    };
  }, [attempt, router]);

  return {
    status,
    session,
    setSession,
    errorMessage,
    retry,
    isRestoring: status === "restoring",
    isAuthenticated: status === "authenticated" && session !== null,
    isError: status === "error",
  };
}
