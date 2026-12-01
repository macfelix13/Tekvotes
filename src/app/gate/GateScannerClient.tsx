"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import jsQR from "jsqr";
import {
  QrCode,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CameraOff,
  LogOut,
  Loader2,
  Search,
  Lock,
  Calendar,
  MapPin,
} from "lucide-react";

interface GateInfo {
  scannerLabel: string;
  scannerScansCount: number;
  eventName: string;
  eventCode: string;
  venue: string | null;
  eventDate: string | null;
  stats: {
    totalIssued: number;
    checkedIn: number;
    remaining: number;
  };
}

interface ScanOutcome {
  status: "admitted" | "already_used" | "invalid";
  headline: string;
  detail: string;
  holderName?: string;
  tierName?: string;
  ticketCode?: string;
  timestamp: string;
}

function extractPassCode(raw: string): string {
  const upper = raw.trim().toUpperCase();
  const match = upper.match(/TT-[0-9A-Z]+-[0-9A-Z]+-[0-9]{2,4}/);
  if (match) return match[0];
  try {
    const url = new URL(raw.trim());
    const ref = url.searchParams.get("ref") || url.searchParams.get("code");
    if (ref) return ref.trim().toUpperCase();
  } catch {
    // Direct pass code string
  }
  return upper;
}

export function GateScannerClient() {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token") ?? "";
  const urlEvent = searchParams.get("event") ?? "";

  const [initializing, setInitializing] = useState(true);
  const [gate, setGate] = useState<GateInfo | null>(null);

  const [eventCode, setEventCode] = useState(urlEvent.toUpperCase());
  const [pin, setPin] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [manualCode, setManualCode] = useState("");
  const [checkingIn, setCheckingIn] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [latestScan, setLatestScan] = useState<ScanOutcome | null>(null);
  const [recentScans, setRecentScans] = useState<ScanOutcome[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const checkingRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const stopCameraResources = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraResources();
    };
  }, [stopCameraResources]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        if (urlToken) {
          const res = await fetch("/api/v1/gate/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: urlToken }),
          });
          const data = await res.json().catch(() => null);
          if (!active) return;
          if (res.ok && data?.authenticated && data?.gate) {
            setGate(data.gate as GateInfo);
            setInitializing(false);
            return;
          }
          if (data?.message) {
            setAuthError(String(data.message));
          }
        }

        const res = await fetch("/api/v1/gate/session", { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (res.ok && data?.authenticated && data?.gate) {
          setGate(data.gate as GateInfo);
        }
      } catch {
        // Ignore network bootstrap error; user can sign in manually
      } finally {
        if (active) setInitializing(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [urlToken]);

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventCode.trim() || pin.trim().length !== 6) return;
    setAuthLoading(true);
    setAuthError("");
    try {
      const res = await fetch("/api/v1/gate/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventCode: eventCode.trim().toUpperCase(),
          pin: pin.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.gate) {
        setAuthError(data?.message || "Invalid Event Code or Gate PIN.");
        return;
      }
      setGate(data.gate as GateInfo);
      setPin("");
    } catch {
      setAuthError("Network error connecting to Gate Control.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    stopCameraResources();
    setScannerOpen(false);
    await fetch("/api/v1/gate/session", { method: "DELETE" }).catch(() => null);
    setGate(null);
    setLatestScan(null);
    setRecentScans([]);
  };

  const verifyAndCheckIn = async (rawInput: string) => {
    const code = extractPassCode(rawInput);
    if (!code || checkingRef.current) return;
    checkingRef.current = true;
    setCheckingIn(true);
    const timeLabel = new Date().toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    try {
      const res = await fetch("/api/v1/gate/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketCode: code }),
      });
      const data = await res.json().catch(() => null);

      if (res.status === 401 || data?.error === "REVOKED") {
        stopCameraResources();
        setScannerOpen(false);
        setGate(null);
        setAuthError(data?.message || "Gate PIN session ended or was revoked by the organiser.");
        return;
      }

      if (res.ok && data?.ok && data?.pass) {
        const outcome: ScanOutcome = {
          status: "admitted",
          headline: "VALID PASS — ADMIT GUEST",
          detail: `${data.pass.holderName} · ${data.pass.tierName}`,
          holderName: String(data.pass.holderName),
          tierName: String(data.pass.tierName),
          ticketCode: String(data.pass.ticketCode),
          timestamp: timeLabel,
        };
        setLatestScan(outcome);
        setRecentScans((prev) => [outcome, ...prev].slice(0, 15));
        setManualCode("");
        if (data.stats) {
          setGate((prev) =>
            prev
              ? {
                  ...prev,
                  scannerScansCount: prev.scannerScansCount + 1,
                  stats: data.stats,
                }
              : prev
          );
        }
        return;
      }

      if (data?.error === "ALREADY_CHECKED_IN") {
        const outcome: ScanOutcome = {
          status: "already_used",
          headline: "DO NOT ADMIT — ALREADY CHECKED IN",
          detail: String(data.message || `Pass ${code} was already scanned.`),
          holderName: data.pass?.holderName ? String(data.pass.holderName) : undefined,
          tierName: data.pass?.tierName ? String(data.pass.tierName) : undefined,
          ticketCode: code,
          timestamp: timeLabel,
        };
        setLatestScan(outcome);
        setRecentScans((prev) => [outcome, ...prev].slice(0, 15));
        return;
      }

      const invalidOutcome: ScanOutcome = {
        status: "invalid",
        headline: "INVALID PASS — DO NOT ADMIT",
        detail: String(data?.message || `No valid pass found for "${code}".`),
        ticketCode: code,
        timestamp: timeLabel,
      };
      setLatestScan(invalidOutcome);
      setRecentScans((prev) => [invalidOutcome, ...prev].slice(0, 15));
    } catch {
      setLatestScan({
        status: "invalid",
        headline: "NETWORK ERROR",
        detail: "Could not reach server. Check mobile data/Wi-Fi and scan again.",
        ticketCode: code,
        timestamp: timeLabel,
      });
    } finally {
      checkingRef.current = false;
      setCheckingIn(false);
    }
  };

  const startScanner = async () => {
    setCameraError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access requires HTTPS or a supported mobile browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setScannerOpen(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => null);
      }

      const scanTick = () => {
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        if (vid && canvas && vid.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
          const w = vid.videoWidth;
          const h = vid.videoHeight;
          if (w > 0 && h > 0) {
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(vid, 0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const qr = jsQR(imgData.data, w, h, { inversionAttempts: "dontInvert" });
              if (qr?.data) {
                const code = extractPassCode(qr.data);
                const now = Date.now();
                const isRecentSame =
                  lastScanRef.current.code === code && now - lastScanRef.current.at < 3500;
                if (code.length >= 4 && !checkingRef.current && !isRecentSame) {
                  lastScanRef.current = { code, at: now };
                  void verifyAndCheckIn(code);
                }
              }
            }
          }
        }
        if (streamRef.current) {
          rafRef.current = requestAnimationFrame(scanTick);
        }
      };

      rafRef.current = requestAnimationFrame(scanTick);
    } catch {
      stopCameraResources();
      setScannerOpen(false);
      setCameraError("Camera permission denied. Allow camera access in browser settings or enter pass codes below.");
    }
  };

  const stopScanner = () => {
    stopCameraResources();
    setScannerOpen(false);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await verifyAndCheckIn(manualCode);
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#0E1030] text-white flex items-center justify-center gap-2 text-sm font-bold">
        <Loader2 className="w-5 h-5 animate-spin text-[#F2A900]" />
        <span>Connecting to Gate Control...</span>
      </div>
    );
  }

  if (!gate) {
    return (
      <div className="min-h-screen bg-[#0E1030] text-white flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white text-[#0E1030] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="space-y-1.5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#4B35E0]/10 text-[#4B35E0] flex items-center justify-center mx-auto">
              <QrCode className="w-6 h-6" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4B35E0] block">
              TekVotes Entrance Control
            </span>
            <h1 className="font-heading font-extrabold text-2xl text-[#0E1030]">
              Usher &amp; Gate Scanner
            </h1>
            <p className="text-xs text-[#5B5F85]">
              Enter the Event Short Code and 6-digit Gate PIN given by your event organiser. Restricted to ticket scanning only.
            </p>
          </div>

          {authError ? (
            <div className="p-3 rounded-xl bg-[#FDECEC] border border-[#D13A3A]/30 text-xs font-bold text-[#D13A3A]">
              {authError}
            </div>
          ) : null}

          <form onSubmit={handlePinLogin} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold uppercase text-[#5B5F85] mb-1">
                Event Short Code *
              </label>
              <input
                type="text"
                required
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value.toUpperCase())}
                placeholder="e.g. TCA26"
                className="w-full px-4 py-3 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] font-mono font-bold text-base text-[#0E1030] uppercase"
              />
            </div>

            <div>
              <label className="block font-bold uppercase text-[#5B5F85] mb-1">
                6-Digit Gate PIN *
              </label>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                className="w-full px-4 py-3 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] font-mono font-extrabold text-xl tracking-[0.35em] text-center text-[#0E1030]"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading || !eventCode.trim() || pin.length !== 6}
              className="w-full py-3.5 rounded-xl bg-[#4B35E0] text-white font-bold text-sm hover:bg-[#3B28B8] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              <span>{authLoading ? "Unlocking Scanner..." : "Unlock Gate Scanner"}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-[#D9DBEA] text-center">
            <Link href="/tickets" className="text-xs font-bold text-[#5B5F85] hover:text-[#4B35E0]">
              Back to Public Box Office
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0E1030] text-white pb-12">
      {/* Top Gate Bar */}
      <header className="border-b border-white/10 bg-[#151842] px-4 py-3.5">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F2A900]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{gate.scannerLabel} · Restricted Usher Mode</span>
            </div>
            <h1 className="font-heading font-extrabold text-base sm:text-lg text-white truncate">
              {gate.eventName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/70">
              {gate.eventDate ? (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-[#F2A900]" />
                  {new Date(gate.eventDate).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              ) : null}
              {gate.venue ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#F2A900]" />
                  {gate.venue}
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-5 space-y-4">
        {/* Attendance Only Stats (No Financial Data) */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-white/8 border border-white/10 p-3">
            <span className="text-[10px] uppercase text-white/60 font-bold block">Checked In</span>
            <span className="font-mono font-extrabold text-xl text-[#3AD99A]">
              {gate.stats.checkedIn}
            </span>
          </div>
          <div className="rounded-2xl bg-white/8 border border-white/10 p-3">
            <span className="text-[10px] uppercase text-white/60 font-bold block">Remaining</span>
            <span className="font-mono font-extrabold text-xl text-[#F2A900]">
              {gate.stats.remaining}
            </span>
          </div>
          <div className="rounded-2xl bg-white/8 border border-white/10 p-3">
            <span className="text-[10px] uppercase text-white/60 font-bold block">Total Passes</span>
            <span className="font-mono font-extrabold text-xl text-white">
              {gate.stats.totalIssued}
            </span>
          </div>
        </div>

        {/* Instant Result Banner */}
        {latestScan ? (
          <div
            className={`rounded-2xl p-4 border-2 shadow-lg ${
              latestScan.status === "admitted"
                ? "bg-[#0F9D6B] border-[#5BF0B6] text-white"
                : latestScan.status === "already_used"
                ? "bg-[#C77700] border-[#FFD17A] text-white"
                : "bg-[#D13A3A] border-[#FF8F8F] text-white"
            }`}
          >
            <div className="flex items-start gap-3">
              {latestScan.status === "admitted" ? (
                <CheckCircle2 className="w-7 h-7 shrink-0 mt-0.5" />
              ) : latestScan.status === "already_used" ? (
                <AlertTriangle className="w-7 h-7 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-7 h-7 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-heading font-extrabold text-base tracking-wide">
                  {latestScan.headline}
                </div>
                <div className="text-sm font-bold mt-0.5">{latestScan.detail}</div>
                {latestScan.ticketCode ? (
                  <div className="font-mono text-xs opacity-90 mt-1">
                    Pass: {latestScan.ticketCode} · {latestScan.timestamp}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Camera QR Scanner Card */}
        <div className="bg-white text-[#0E1030] rounded-3xl p-5 space-y-4 shadow-xl">
          {!scannerOpen ? (
            <button
              type="button"
              onClick={() => void startScanner()}
              className="w-full py-4 px-4 rounded-2xl bg-[#4B35E0] text-white font-heading font-extrabold text-sm hover:bg-[#3B28B8] inline-flex items-center justify-center gap-2.5 shadow-md cursor-pointer"
            >
              <QrCode className="w-5 h-5 text-[#F2A900]" />
              <span>Open Camera to Scan QR Ticket</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopScanner}
              className="w-full py-3 px-4 rounded-2xl bg-[#D13A3A]/10 border border-[#D13A3A]/30 text-[#D13A3A] font-bold text-xs hover:bg-[#D13A3A]/15 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CameraOff className="w-4 h-4" />
              <span>Pause Camera</span>
            </button>
          )}

          <div className={scannerOpen ? "space-y-2" : "hidden"}>
            <div className="relative rounded-2xl overflow-hidden bg-[#0E1030] border-2 border-[#4B35E0] aspect-[4/3]">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-6 border-2 border-[#F2A900]/90 rounded-2xl pointer-events-none" />
              <div className="absolute bottom-2.5 inset-x-2 text-center">
                <span className="inline-block px-3 py-1 rounded-full bg-black/75 text-[11px] font-bold text-white uppercase tracking-wider">
                  {checkingIn ? "Checking Pass..." : "Align E-Ticket QR inside gold frame"}
                </span>
              </div>
            </div>
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {cameraError ? (
            <div className="p-3 rounded-xl bg-[#FDF3D6] border border-[#C77700]/30 text-xs font-semibold text-[#C77700]">
              {cameraError}
            </div>
          ) : null}

          <form onSubmit={handleManualSubmit} className="pt-2 border-t border-[#D9DBEA] space-y-2.5">
            <label className="block text-[11px] font-bold uppercase text-[#5B5F85]">
              Or Type / USB-Scan Pass Code
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                  placeholder="TT-261201-XXXX-01"
                  className="w-full pl-9 pr-3 py-3 rounded-xl bg-[#F6F7FC] border border-[#D9DBEA] font-mono text-sm font-bold text-[#0E1030]"
                />
                <Search className="w-4 h-4 text-[#5B5F85] absolute left-3 top-3.5 pointer-events-none" />
              </div>
              <button
                type="submit"
                disabled={checkingIn || !manualCode.trim()}
                className="px-4 py-3 rounded-xl bg-[#0F9D6B] text-white font-bold text-xs hover:bg-[#0C8258] disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {checkingIn ? "..." : "Check In"}
              </button>
            </div>
          </form>
        </div>

        {/* Recent Scans Log on This Device */}
        {recentScans.length > 0 ? (
          <div className="bg-white/8 border border-white/12 rounded-2xl p-4 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/75">
              Recent Scans ({recentScans.length})
            </h2>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {recentScans.map((s, idx) => (
                <div
                  key={`${s.ticketCode ?? "scan"}-${idx}`}
                  className="p-2.5 rounded-xl bg-white/6 border border-white/10 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{s.detail}</div>
                    <div className="font-mono text-[11px] text-white/60">
                      {s.ticketCode} · {s.timestamp}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                      s.status === "admitted"
                        ? "bg-[#0F9D6B] text-white"
                        : s.status === "already_used"
                        ? "bg-[#C77700] text-white"
                        : "bg-[#D13A3A] text-white"
                    }`}
                  >
                    {s.status === "admitted" ? "OK" : s.status === "already_used" ? "USED" : "REJECTED"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
