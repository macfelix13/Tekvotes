"use client";

import { useEffect, useState } from "react";
import { Bell, Download, RefreshCw, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "tv_pwa_prompt_dismissed_at";
const DISMISS_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const PUSH_PROMPT_KEY = "tv_push_auto_prompt_at";
const PUSH_PROMPT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const PUSH_SYNC_KEY = "tv_push_last_synced_at";
const PUSH_SYNC_INTERVAL_MS = 2 * 60 * 1000;

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

async function syncPushSubscription(publicKey: string, force = false): Promise<void> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    Notification.permission !== "granted"
  ) {
    return;
  }

  if (!force) {
    try {
      const lastSynced = Number(sessionStorage.getItem(PUSH_SYNC_KEY) || "0");
      if (lastSynced && Date.now() - lastSynced < PUSH_SYNC_INTERVAL_MS) {
        return;
      }
    } catch {
      // Ignore storage errors
    }
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;

    const res = await fetch("/api/v1/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        topics: ["general", "votes", "tickets", "nominations", "events"],
      }),
    });

    if (res.ok) {
      try {
        sessionStorage.setItem(PUSH_SYNC_KEY, String(Date.now()));
      } catch {
        // Ignore
      }
    }
  } catch {
    // Best-effort silent background push registration
  }
}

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
  const [openedPush, setOpenedPush] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Display tapped push notification message so it never disappears on open
    try {
      const params = new URLSearchParams(window.location.search);
      const nt = params.get("_nt")?.trim();
      const nb = params.get("_nb")?.trim();
      if (nt || nb) {
        setOpenedPush({
          title: nt || "TekVotes Notification",
          body: nb || "",
        });
        params.delete("_nt");
        params.delete("_nb");
        const cleanSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ""}${window.location.hash}`;
        window.history.replaceState(window.history.state, "", cleanUrl);
      }
    } catch {
      // Ignore URL parsing failures
    }

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; title?: string; body?: string } | null;
      if (data?.type === "TEKVOTES_PUSH_OPENED" && (data.title || data.body)) {
        setOpenedPush({
          title: data.title || "TekVotes Notification",
          body: data.body || "",
        });
      }
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {});
    }

    // Automatic PWA Web Push setup & silent account re-sync
    let pushCleanup: (() => void) | null = null;
    let cancelled = false;
    if (
      "Notification" in window &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      Notification.permission !== "denied"
    ) {
      void fetch("/api/v1/push/subscribe")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { configured?: boolean; publicKey?: string | null } | null) => {
          if (cancelled || !data?.configured || !data.publicKey) return;
          const vapidKey = data.publicKey;

          if (Notification.permission === "granted") {
            void syncPushSubscription(vapidKey);
            return;
          }

          if (Notification.permission === "default") {
            try {
              const lastPrompted = Number(localStorage.getItem(PUSH_PROMPT_KEY) || "0");
              if (lastPrompted && Date.now() - lastPrompted < PUSH_PROMPT_COOLDOWN_MS) {
                return;
              }
            } catch {
              // Ignore storage failures
            }

            const requestOnFirstGesture = () => {
              try {
                localStorage.setItem(PUSH_PROMPT_KEY, String(Date.now()));
              } catch {
                // Ignore
              }
              void Notification.requestPermission()
                .then((perm) => {
                  if (perm === "granted") {
                    return syncPushSubscription(vapidKey, true);
                  }
                })
                .catch(() => {});
            };

            window.addEventListener("click", requestOnFirstGesture, {
              once: true,
              capture: true,
            });
            pushCleanup = () => {
              window.removeEventListener("click", requestOnFirstGesture, {
                capture: true,
              });
            };
          }
        })
        .catch(() => {});
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      return () => {
        cancelled = true;
        pushCleanup?.();
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.removeEventListener("message", handleSwMessage);
        }
      };
    }

    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || "0");
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_DAYS_MS) {
        return () => {
          cancelled = true;
          pushCleanup?.();
          if ("serviceWorker" in navigator) {
            navigator.serviceWorker.removeEventListener("message", handleSwMessage);
          }
        };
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
        cancelled = true;
        pushCleanup?.();
        window.clearTimeout(t);
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.removeEventListener("message", handleSwMessage);
        }
      };
    }

    return () => {
      cancelled = true;
      pushCleanup?.();
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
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

  if (!visible && !openedPush) return null;

  return (
    <>
      {openedPush ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 rounded-2xl bg-[#11131C] text-white border border-[#EAB338]/40 shadow-2xl p-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2E269E] text-[#EAB338] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <p className="font-heading font-bold text-sm text-white leading-snug">
                  {openedPush.title}
                </p>
                <button
                  type="button"
                  onClick={() => setOpenedPush(null)}
                  aria-label="Dismiss notification message"
                  className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {openedPush.body ? (
                <p className="text-xs text-[#D9DBEA] mt-1 leading-relaxed break-words">
                  {openedPush.body}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {visible ? (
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
      ) : null}
    </>
  );
}
