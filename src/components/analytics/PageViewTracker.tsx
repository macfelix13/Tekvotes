"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function PageViewTracker() {
  const pathname = usePathname();
  const lastPathRef = useRef<string>("");

  useEffect(() => {
    if (!pathname) return;
    if (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/org") ||
      pathname.startsWith("/judge") ||
      pathname.startsWith("/gate") ||
      pathname.startsWith("/auth")
    ) {
      return;
    }

    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;

    const payload = JSON.stringify({
      path: pathname,
      referrer: typeof document !== "undefined" ? document.referrer || "" : "",
    });

    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon("/api/v1/public/track", blob);
      } else {
        void fetch("/api/v1/public/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Best-effort non-blocking page view tracking
    }
  }, [pathname]);

  return null;
}
