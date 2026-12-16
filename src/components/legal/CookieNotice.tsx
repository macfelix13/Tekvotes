"use client";

import Link from "next/link";
import { useCallback, useSyncExternalStore } from "react";
import { ShieldCheck, X } from "lucide-react";

const STORAGE_KEY = "tv_cookie_notice_ack_v1";
const NOTICE_EVENT = "tv-cookie-notice-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(NOTICE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(NOTICE_EVENT, callback);
  };
}

function getSnapshot(): boolean {
  try {
    return !window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

export function CookieNotice() {
  const visible = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(NOTICE_EVENT));
  }, []);

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Essential cookies notice"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 z-40 sm:max-w-md rounded-2xl bg-[#11131C]/95 backdrop-blur-md text-white border border-white/10 shadow-xl px-4 py-3.5 text-xs flex items-start gap-3"
    >
      <div className="w-8 h-8 rounded-xl bg-[#2E269E]/40 text-[#9EA8FF] flex items-center justify-center shrink-0 mt-0.5">
        <ShieldCheck className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 leading-relaxed text-[#E2E4EC]">
        <p className="font-semibold text-white">Essential Cookies Only</p>
        <p className="mt-0.5 text-[11px] text-[#B7BCCB]">
          TekVotes uses strictly essential cookies for secure sign-in, gate scanning, and payment protection — no ad trackers.{" "}
          <Link href="/privacy" className="underline text-white hover:text-[#F0C84D]">
            Privacy Policy
          </Link>
        </p>
        <div className="mt-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="px-3 py-1.5 rounded-lg bg-[#2E269E] hover:bg-[#3A31BA] text-white font-bold text-[11px] cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss cookie notice"
        className="p-1 text-[#9DA3B4] hover:text-white cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
