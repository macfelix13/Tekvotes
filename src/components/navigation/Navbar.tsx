"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { createClient } from "@/lib/supabase/client";
import {
  ChevronDown,
  Scale,
  Building2,
  ShieldCheck,
  QrCode,
  Menu,
  X,
  LogOut,
  LogIn,
} from "lucide-react";

const PORTAL_LINKS = [
  { href: "/org", label: "Organiser Portal", desc: "Events, contestants & payouts", Icon: Building2 },
  { href: "/judge", label: "Judge Ballot", desc: "Panel scoring & certification", Icon: Scale },
  { href: "/gate", label: "Gate Scanner", desc: "QR pass verification at entry", Icon: QrCode },
  { href: "/admin", label: "Super Admin", desc: "Approvals, audit log & treasury", Icon: ShieldCheck },
] as const;

const PRIMARY_LINKS = [
  { href: "/competitions", label: "Competitions" },
  { href: "/tickets", label: "Tickets" },
  { href: "/verify", label: "Verify Receipt" },
  { href: "/me", label: "My History" },
  { href: "/pricing", label: "Pricing" },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [portalsOpen, setPortalsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    void supabase.auth.getUser().then(({ data }) => {
      if (active) setUserEmail(data.user?.email ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUserEmail(session?.user?.email ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setPortalsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      await fetch("/api/auth/signout", { method: "POST" });
      setUserEmail(null);
      setMobileOpen(false);
      setPortalsOpen(false);
      router.push("/auth/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const isPortalActive =
    pathname.startsWith("/judge") ||
    pathname.startsWith("/org") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/gate");

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E2E0D8] bg-[#F7F6F2]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
        <Logo />

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-1 text-sm font-medium text-[#575B70]">
          {PRIMARY_LINKS.map(({ href, label }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`px-3.5 py-2 rounded-lg transition-colors ${
                  active
                    ? "text-[#11131C] font-semibold bg-[#EFECE4]"
                    : "hover:text-[#11131C] hover:bg-[#EFECE4]/60"
                }`}
              >
                {label}
              </Link>
            );
          })}

          {/* Portals Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setPortalsOpen((prev) => !prev)}
              aria-expanded={portalsOpen}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors cursor-pointer ${
                isPortalActive || portalsOpen
                  ? "bg-[#ECEBFF] text-[#2E269E] font-semibold"
                  : "hover:text-[#11131C] hover:bg-[#EFECE4]/60"
              }`}
            >
              <span>Portals</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${portalsOpen ? "rotate-180" : ""}`}
              />
            </button>

            {portalsOpen && (
              <div className="absolute left-0 mt-2 w-72 rounded-xl bg-white border border-[#E2E0D8] shadow-lg p-1.5 space-y-0.5 z-50">
                {PORTAL_LINKS.map(({ href, label, desc, Icon }) => {
                  const active = pathname.startsWith(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setPortalsOpen(false)}
                      className={`flex items-start gap-3 p-2.5 rounded-lg transition-colors ${
                        active
                          ? "bg-[#ECEBFF] text-[#2E269E]"
                          : "hover:bg-[#F7F6F2] text-[#11131C]"
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4 text-[#2E269E]" />
                      </div>
                      <div>
                        <div className="text-xs font-bold leading-tight">{label}</div>
                        <div className="text-[11px] text-[#575B70] mt-0.5">{desc}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {userEmail ? (
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              title={`Signed in as ${userEmail}`}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-semibold text-xs hover:border-[#C43232]/40 hover:text-[#C43232] transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
            </button>
          ) : (
            <Link
              href="/auth/login"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-semibold text-xs hover:border-[#2E269E]/40 hover:text-[#2E269E] transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </Link>
          )}

          <Link
            href="/apply"
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#2E269E] text-white font-semibold text-xs hover:bg-[#221B7A] transition-colors"
          >
            Host an Event
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="lg:hidden p-2 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] hover:bg-[#EFECE4] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E2E0D8] bg-white px-4 py-4 space-y-4">
          <div className="space-y-1">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2.5 rounded-lg text-sm font-semibold ${
                pathname === "/"
                  ? "bg-[#ECEBFF] text-[#2E269E]"
                  : "text-[#11131C] hover:bg-[#F7F6F2]"
              }`}
            >
              Home
            </Link>
            {PRIMARY_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={`block px-3 py-2.5 rounded-lg text-sm font-semibold ${
                  pathname.startsWith(href)
                    ? "bg-[#ECEBFF] text-[#2E269E]"
                    : "text-[#11131C] hover:bg-[#F7F6F2]"
                }`}
              >
                {label}
              </Link>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E2E0D8] space-y-1">
            <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#575B70] block mb-1">
              Portals
            </span>
            {PORTAL_LINKS.map(({ href, label, desc, Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                    active ? "bg-[#ECEBFF] text-[#2E269E]" : "text-[#11131C] hover:bg-[#F7F6F2]"
                  }`}
                >
                  <Icon className="w-4 h-4 text-[#2E269E] shrink-0" />
                  <div>
                    <div className="text-sm font-semibold leading-tight">{label}</div>
                    <div className="text-[11px] text-[#575B70]">{desc}</div>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#E2E0D8] space-y-2">
            {userEmail ? (
              <>
                <div className="px-3 text-xs text-[#575B70] truncate">
                  Signed in as <strong className="text-[#11131C]">{userEmail}</strong>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={signingOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-[#C43232] text-xs font-bold hover:bg-red-100 cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" />
                  {signingOut ? "Signing out..." : "Sign Out"}
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/auth/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E2E0D8] text-[#11131C] text-xs font-bold hover:bg-[#F7F6F2]"
                >
                  <LogIn className="w-4 h-4" /> Sign In
                </Link>
                <Link
                  href="/apply"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                >
                  Host an Event
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
