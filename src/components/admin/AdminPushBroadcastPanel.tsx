"use client";

import { useEffect, useState } from "react";
import { Bell, Loader2, Send } from "lucide-react";

export function AdminPushBroadcastPanel({
  onNotice,
}: {
  onNotice?: (notice: { kind: "ok" | "err"; text: string }) => void;
}) {
  const [loadingStats, setLoadingStats] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [activeSubscribers, setActiveSubscribers] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [topic, setTopic] = useState<"all" | "general" | "votes" | "tickets" | "events">("all");
  const [sending, setSending] = useState(false);

  const loadStats = async () => {
    setLoadingStats(true);
    try {
      const res = await fetch("/api/v1/admin/push/send");
      if (!res.ok) return;
      const data = (await res.json()) as {
        configured?: boolean;
        activeSubscribers?: number;
      };
      setConfigured(Boolean(data.configured));
      setActiveSubscribers(data.activeSubscribers ?? 0);
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/v1/admin/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          url: url.trim() || "/",
          topic,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotice?.({
          kind: "err",
          text: data.message || "Failed to send push notification.",
        });
        return;
      }

      onNotice?.({
        kind: "ok",
        text: `Push broadcast sent to ${data.sent ?? 0} device(s) (${data.deactivated ?? 0} expired removed).`,
      });
      setTitle("");
      setBody("");
      await loadStats();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E2E0D8] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#ECEBFF] text-[#2E269E] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-heading font-bold text-base text-[#11131C]">
              Web Push Broadcast
            </h3>
            <p className="text-xs text-[#575B70]">
              Send instant alerts to subscribed mobile and desktop PWA devices.
            </p>
          </div>
        </div>
        <div className="text-xs font-bold px-3 py-1.5 rounded-full bg-[#F7F6F2] border border-[#E2E0D8] text-[#11131C] self-start sm:self-auto">
          {loadingStats ? (
            "Checking subscribers..."
          ) : !configured ? (
            <span className="text-[#A36E0A]">VAPID keys missing in env</span>
          ) : (
            <span>{activeSubscribers} active subscriber(s)</span>
          )}
        </div>
      </div>

      <form onSubmit={handleSend} className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-[#575B70] mb-1">
              Notification Title
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Final 2 Hours to Vote!"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:border-[#2E269E]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#575B70] mb-1">
                Target Path
              </label>
              <input
                type="text"
                maxLength={300}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="/competitions"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm font-mono text-[#11131C] focus:outline-none focus:border-[#2E269E]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#575B70] mb-1">
                Audience
              </label>
              <select
                value={topic}
                onChange={(e) =>
                  setTopic(e.target.value as "all" | "general" | "votes" | "tickets" | "events")
                }
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E0D8] text-sm text-[#11131C] bg-white focus:outline-none focus:border-[#2E269E]"
              >
                <option value="all">All Subscribers</option>
                <option value="events">Events</option>
                <option value="votes">Votes</option>
                <option value="tickets">Tickets</option>
                <option value="general">General</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-[#575B70] mb-1">
            Message Body
          </label>
          <textarea
            required
            rows={2}
            maxLength={220}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Cast your final votes or grab your gate pass before midnight."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E0D8] text-sm text-[#11131C] focus:outline-none focus:border-[#2E269E]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending || !configured || activeSubscribers === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{sending ? "Sending..." : "Send Push Broadcast"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
