"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, CheckCircle2, Loader2 } from "lucide-react";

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

export function PushNotificationToggle({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const [supported, setSupported] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      return;
    }

    setSupported(true);
    setPermission(Notification.permission);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/v1/push/subscribe");
        if (!res.ok) return;
        const data = (await res.json()) as { configured?: boolean; publicKey?: string | null };
        if (cancelled) return;
        setConfigured(Boolean(data.configured && data.publicKey));
        setPublicKey(data.publicKey ?? null);

        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (!cancelled && existing) {
          setSubscribed(true);
        }
      } catch {
        // Ignore initialization failures
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!supported || !configured || !publicKey) {
    return null;
  }

  const handleSubscribe = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setStatusMsg("Notifications blocked in browser settings.");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Incomplete push subscription keys.");
      }

      const res = await fetch("/api/v1/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
          topics: ["general", "votes", "tickets", "events"],
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Could not save subscription.");
      }

      setSubscribed(true);
      setStatusMsg("Alerts enabled on this device.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not enable notifications.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/v1/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
      setSubscribed(false);
      setStatusMsg("Alerts turned off for this device.");
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={subscribed ? handleUnsubscribe : handleSubscribe}
        disabled={busy || permission === "denied"}
        title={
          permission === "denied"
            ? "Notifications blocked in browser settings"
            : subscribed
            ? "Turn off push alerts"
            : "Enable push alerts"
        }
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
          subscribed
            ? "bg-[#E6F6EF] text-[#0D8A5B] border-[#0D8A5B]/25 hover:bg-[#D5EFE4]"
            : "bg-white text-[#11131C] border-[#E2E0D8] hover:border-[#2E269E]"
        } ${className}`}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : subscribed ? (
          <CheckCircle2 className="w-3.5 h-3.5" />
        ) : (
          <Bell className="w-3.5 h-3.5 text-[#2E269E]" />
        )}
        <span>{subscribed ? "Alerts On" : "Enable Alerts"}</span>
      </button>
    );
  }

  return (
    <div
      className={`rounded-2xl bg-white border border-[#E2E0D8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            subscribed ? "bg-[#E6F6EF] text-[#0D8A5B]" : "bg-[#ECEBFF] text-[#2E269E]"
          }`}
        >
          {subscribed ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
        </div>
        <div>
          <p className="font-heading font-bold text-sm text-[#11131C]">
            Instant Push Notifications
          </p>
          <p className="text-xs text-[#575B70]">
            {permission === "denied"
              ? "Notifications are blocked in your browser site settings."
              : subscribed
              ? "This device receives instant alerts for tickets, vote confirmations, and live event updates."
              : "Get instant browser/mobile alerts when tickets issue, votes credit, or live results drop."}
          </p>
          {statusMsg ? (
            <p className="text-[11px] font-semibold text-[#2E269E] mt-1">{statusMsg}</p>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={subscribed ? handleUnsubscribe : handleSubscribe}
        disabled={busy || permission === "denied"}
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
          subscribed
            ? "bg-[#F7F6F2] text-[#11131C] border border-[#E2E0D8] hover:bg-[#ECEAE2]"
            : "bg-[#2E269E] text-white hover:bg-[#221B7A]"
        }`}
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
        <span>{subscribed ? "Turn Off" : "Enable Alerts"}</span>
      </button>
    </div>
  );
}
