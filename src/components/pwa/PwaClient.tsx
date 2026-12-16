"use client";

import { useEffect, useState } from "react";
import { Download, RefreshCw, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "tv_pwa_prompt_dismissed_at";
const DISMISS_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function OfflineRetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] cursor-pointer"
    >
      <RefreshCw className="w-4 h-4" /> Retry
    </button>
  );
}

export function PwaClient() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {});
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || "0");
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_DAYS_MS) {
        return;
      }
    } catch {
      // Ignore storage failures
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    const ua = window.navigator.userAgent || "";
    const isIos = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      const t = window.setTimeout(() => {
        setShowIosHint(true);
        setVisible(true);
      }, 2500);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") {
      setVisible(false);
    }
    setDeferredPrompt(null);
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Install TekVotes app"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-40 rounded-2xl bg-[#11131C] text-white border border-white/15 shadow-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt="TekVotes"
          className="w-10 h-10 rounded-xl shrink-0 border border-white/15"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="font-heading font-bold text-sm text-white">Install TekVotes App</p>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss install banner"
              className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {showIosHint && !deferredPrompt ? (
            <p className="text-xs text-[#D9DBEA] mt-1 leading-relaxed">
              Tap <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#EAB338]" />{" "}
              <strong>Share</strong> then <strong>Add to Home Screen</strong> for instant mobile access.
            </p>
          ) : (
            <div className="mt-1 space-y-2.5">
              <p className="text-xs text-[#D9DBEA]">
                Vote faster, keep QR tickets on your home screen, and scan offline at venue gates.
              </p>
              <button
                type="button"
                onClick={() => void handleInstall()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAB338] text-[#11131C] text-xs font-extrabold hover:bg-[#f2be47] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Install App
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
