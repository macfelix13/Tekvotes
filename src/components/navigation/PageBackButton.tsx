"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

const PREV_PATH_KEY = "tv_prev_pathname";
const CURR_PATH_KEY = "tv_curr_pathname";
const HISTORY_EVENT = "tv-nav-history-change";

function labelForPath(path: string): string {
  if (!path || path === "/") return "Back to Home";
  if (path === "/competitions") return "Back to Competitions";
  if (path.startsWith("/competitions/") && path.includes("/contestants/")) {
    return "Back to Contestant";
  }
  if (path.startsWith("/competitions/")) return "Back to Event";
  if (path === "/tickets") return "Back to Tickets";
  if (path.startsWith("/tickets/")) return "Back to Ticket Event";
  if (path === "/nominate") return "Back to Nominations";
  if (path.startsWith("/nominate/")) return "Back to Event Nominations";
  if (path.startsWith("/organisers/")) return "Back to Organiser";
  if (path === "/org" || path.startsWith("/org/")) return "Back to Organiser Portal";
  if (path === "/admin" || path.startsWith("/admin/")) return "Back to Super Admin";
  if (path === "/judge" || path.startsWith("/judge/")) return "Back to Judging";
  if (path === "/gate" || path.startsWith("/gate/")) return "Back to Gate Scanner";
  if (path === "/me") return "Back to My Passes";
  if (path === "/verify") return "Back to Verify Receipt";
  if (path === "/apply") return "Back to Apply";
  if (path === "/pricing") return "Back to Pricing";
  if (path === "/contact") return "Back to Contact";
  if (path === "/auth/login") return "Back to Sign In";
  if (path === "/privacy") return "Back to Privacy";
  if (path === "/terms") return "Back to Terms";
  return "Back";
}

function getFallbackTarget(pathname: string): { label: string; href: string } {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "competitions" && parts.length >= 4 && parts[2] === "contestants") {
    return { label: "Back to Event", href: `/competitions/${parts[1]}` };
  }
  if (parts[0] === "competitions" && parts.length >= 2) {
    return { label: "Back to Competitions", href: "/competitions" };
  }
  if (parts[0] === "tickets" && parts.length >= 2) {
    return { label: "Back to Tickets", href: "/tickets" };
  }
  if (parts[0] === "nominate" && parts.length >= 2) {
    return { label: "Back to Nominations", href: "/nominate" };
  }
  if (parts[0] === "organisers" && parts.length >= 2) {
    return { label: "Back to Competitions", href: "/competitions" };
  }
  if (parts[0] === "auth" && parts[1] === "reset-password") {
    return { label: "Back to Sign In", href: "/auth/login" };
  }
  return { label: "Back to Home", href: "/" };
}

function subscribe(callback: () => void) {
  window.addEventListener(HISTORY_EVENT, callback);
  return () => window.removeEventListener(HISTORY_EVENT, callback);
}

function getPrevSnapshot(): string | null {
  try {
    return window.sessionStorage.getItem(PREV_PATH_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

export function PageBackButton({
  variant = "light",
  className = "",
}: {
  variant?: "light" | "dark";
  className?: string;
}) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const storedPrev = useSyncExternalStore(subscribe, getPrevSnapshot, getServerSnapshot);

  useEffect(() => {
    try {
      const storedCurr = window.sessionStorage.getItem(CURR_PATH_KEY);
      if (storedCurr && storedCurr !== pathname) {
        window.sessionStorage.setItem(PREV_PATH_KEY, storedCurr);
        window.sessionStorage.setItem(CURR_PATH_KEY, pathname);
        window.dispatchEvent(new Event(HISTORY_EVENT));
      } else if (!storedCurr) {
        window.sessionStorage.setItem(CURR_PATH_KEY, pathname);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [pathname]);

  if (pathname === "/") return null;

  const prevPath = storedPrev && storedPrev !== pathname ? storedPrev : null;
  const fallback = getFallbackTarget(pathname);
  const label = prevPath ? labelForPath(prevPath) : fallback.label;

  const handleBack = () => {
    if (prevPath && typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(fallback.href);
  };

  const btnClasses =
    variant === "dark"
      ? "text-white/80 hover:text-white bg-white/10 hover:bg-white/15 border-white/15"
      : "text-[#575B70] hover:text-[#11131C] bg-white hover:bg-[#EFECE4] border-[#E2E0D8]";

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={label}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${btnClasses} ${className}`}
    >
      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
