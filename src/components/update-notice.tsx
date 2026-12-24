"use client";

import { useEffect, useState } from "react";

const buildVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? "";
const checkIntervalMs = 60_000;

export function UpdateNotice() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !buildVersion) return;

    let cancelled = false;
    const checkVersion = async () => {
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const { version } = (await response.json()) as { version?: unknown };
        if (!cancelled && typeof version === "string" && version && version !== buildVersion) {
          setUpdateAvailable(true);
        }
      } catch {
        // Stay silent when the check fails.
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkVersion();
    };

    const intervalId = window.setInterval(checkVersion, checkIntervalMs);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-notice-in fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-xl border-2 border-[#2D1E17] bg-[#FFF9EE] px-4 py-3 text-sm text-[#2D1E17] shadow-[0_4px_0_#2D1E17]"
    >
      <span className="font-medium">An update is available.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-[#2D1E17] transition hover:opacity-90 active:scale-95"
      >
        Refresh
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss update notice"
        className="rounded-md px-1.5 text-[#6B5549] transition hover:bg-[#F8F0DF] hover:text-[#2D1E17]"
      >
        ×
      </button>
    </div>
  );
}
