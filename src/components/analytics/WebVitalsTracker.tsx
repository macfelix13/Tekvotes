"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function WebVitalsTracker() {
  const pathname = usePathname();
  const sentPathRef = useRef<string>("");

  useEffect(() => {
    if (typeof window === "undefined" || !pathname) return;
    if (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/org") ||
      pathname.startsWith("/judge") ||
      pathname.startsWith("/gate") ||
      pathname.startsWith("/auth")
    ) {
      return;
    }

    let lcpMs: number | null = null;
    let fcpMs: number | null = null;
    let ttfbMs: number | null = null;
    let clsValue = 0;
    let hasCls = false;

    try {
      const navEntries = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      if (navEntries.length > 0 && navEntries[0].responseStart > 0) {
        ttfbMs = Math.round(navEntries[0].responseStart);
      }

      const paintEntries = performance.getEntriesByType("paint");
      const fcpEntry = paintEntries.find((e) => e.name === "first-contentful-paint");
      if (fcpEntry) fcpMs = Math.round(fcpEntry.startTime);
    } catch {
      // Ignore unsupported performance APIs
    }

    let lcpObserver: PerformanceObserver | null = null;
    let clsObserver: PerformanceObserver | null = null;
    let paintObserver: PerformanceObserver | null = null;

    if (typeof PerformanceObserver !== "undefined") {
      try {
        lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) lcpMs = Math.round(last.startTime);
        });
        lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
      } catch {
        // Unsupported
      }

      try {
        clsObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<
            PerformanceEntry & { value?: number; hadRecentInput?: boolean }
          >) {
            if (!entry.hadRecentInput && typeof entry.value === "number") {
              clsValue += entry.value;
              hasCls = true;
            }
          }
        });
        clsObserver.observe({ type: "layout-shift", buffered: true });
      } catch {
        // Unsupported
      }

      try {
        paintObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === "first-contentful-paint") {
              fcpMs = Math.round(entry.startTime);
            }
          }
        });
        paintObserver.observe({ type: "paint", buffered: true });
      } catch {
        // Unsupported
      }
    }

    const flush = () => {
      if (sentPathRef.current === pathname) return;
      if (lcpMs == null && fcpMs == null && ttfbMs == null && !hasCls) return;
      sentPathRef.current = pathname;

      const payload = JSON.stringify({
        path: pathname,
        lcpMs,
        fcpMs,
        ttfbMs,
        cls: hasCls ? Number(clsValue.toFixed(4)) : 0,
      });

      try {
        if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
          navigator.sendBeacon(
            "/api/v1/public/vitals",
            new Blob([payload], { type: "application/json" })
          );
        } else {
          void fetch("/api/v1/public/vitals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      } catch {
        // Best-effort
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };

    const timer = window.setTimeout(flush, 4500);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flush);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flush);
      lcpObserver?.disconnect();
      clsObserver?.disconnect();
      paintObserver?.disconnect();
    };
  }, [pathname]);

  return null;
}
