"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { PageBackButton } from "@/components/navigation/PageBackButton";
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
  ReceiptText,
  History,
  Heart,
  BadgeDollarSign,
  PlusCircle,
  MessageCircle,
  LayoutDashboard,
  Award,
} from "lucide-react";

const PASS_LINKS = [
  {
    href: "/verify",
    label: "Verify Receipt",
    desc: "Check a TV-... vote or TT-... pass",
    Icon: ReceiptText,
  },
  {
    href: "/me",
    label: "My Votes & Tickets",
    desc: "Look up past orders by phone or email",
    Icon: History,
  },
  {
    href: "/me?tab=favourites",
    label: "Saved Favourites",
    desc: "Bookmarked nominees for quick voting",
    Icon: Heart,
  },
  {
    href: "/nominate",
    label: "Nominate",
    desc: "Submit a nominee for open events",
    Icon: Award,
  },
] as const;

const ORGANISER_START_LINKS = [
  {
    href: "/pricing",
    label: "Pricing & Commission",
    desc: "Zero upfront setup fees",
    Icon: BadgeDollarSign,
  },
  {
    href: "/apply",
    label: "Apply to Host",
    desc: "Launch voting & QR ticketing",
    Icon: PlusCircle,
  },
  {
    href: "/contact",
    label: "Contact Desk",
    desc: "Support & event onboarding",
    Icon: MessageCircle,
  },
] as const;

const STAFF_PORTAL_LINKS = [
  {
    href: "/org",
    label: "Organiser Portal",
    desc: "Events, contestants & payouts",
    Icon: Building2,
  },
  {
    href: "/judge",
    label: "Judge Ballot",
    desc: "Panel scoring & certification",
    Icon: Scale,
  },
  {
    href: "/gate",
    label: "Gate Scanner",
    desc: "QR pass verification at entry",
    Icon: QrCode,
  },
] as const;

type OpenDesktopMenu = null | "passes" | "organisers" | "account";

function emailInitials(email: string): string {
  const local = email.split("@")[0] ?? "U";
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const navRef = useRef<HTMLDivElement>(null);

  const [openMenu, setOpenMenu] = useState<OpenDesktopMenu>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobilePassesOpen, setMobilePassesOpen] = useState(false);
  const [mobileOrgOpen, setMobileOrgOpen] = useState(false);

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [workspaceHref, setWorkspaceHref] = useState<string>("/org");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const loadRole = async (email: string | null) => {
      if (!email) {
        if (active) {
          setIsSuperAdmin(false);
          setWorkspaceHref("/org");
        }
        return;
      }
      try {
        const res = await fetch(
          `/api/auth/landing?portalPath=${encodeURIComponent(pathname)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        setIsSuperAdmin(Boolean(data?.isSuperAdmin));
        setWorkspaceHref(typeof data?.redirectTo === "string" ? data.redirectTo : "/org");
      } catch {
        // Ignore transient network errors
      }
    };

    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const email = data.user?.email ?? null;
      setUserEmail(email);
      void loadRole(email);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const email = session?.user?.email ?? null;
      setUserEmail(email);
      void loadRole(email);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [pathname]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut({ scope: "local" });
      await fetch("/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "local", portalPath: pathname }),
      });
      setUserEmail(null);
      setIsSuperAdmin(false);
      setWorkspaceHref("/org");
      setMobileOpen(false);
      setOpenMenu(null);
      router.push(`/auth/login?redirectTo=${encodeURIComponent(pathname)}`);
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const isPassesActive =
    pathname.startsWith("/verify") ||
    pathname.startsWith("/me") ||
    pathname.startsWith("/nominate");
  const isOrganisersActive =
    pathname.startsWith("/pricing") ||
    pathname.startsWith("/apply") ||
    pathname.startsWith("/contact") ||
    pathname === "/org" ||
    pathname.startsWith("/org/") ||
    pathname.startsWith("/judge") ||
    pathname.startsWith("/gate") ||
    pathname.startsWith("/admin");

  const closeAll = () => {
    setOpenMenu(null);
    setMobileOpen(false);
  };

  return (
    <>
    <header
      ref={navRef}
      className="sticky top-0 z-40 w-full border-b border-[#E2E0D8] bg-[#F7F6F2]/95 backdrop-blur-md"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
        <Logo />

        {/* Desktop Navigation */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1 text-sm font-medium text-[#575B70]">
          <Link
            href="/"
            onClick={() => setOpenMenu(null)}
            className={`px-3.5 py-2 rounded-lg transition-colors ${
              pathname === "/"
                ? "text-[#11131C] font-semibold bg-[#EFECE4]"
                : "hover:text-[#11131C] hover:bg-[#EFECE4]/60"
            }`}
          >
            Home
          </Link>

          <Link
            href="/competitions"
            onClick={() => setOpenMenu(null)}
            className={`px-3.5 py-2 rounded-lg transition-colors ${
              pathname.startsWith("/competitions")
                ? "text-[#11131C] font-semibold bg-[#EFECE4]"
                : "hover:text-[#11131C] hover:bg-[#EFECE4]/60"
            }`}
          >
            Competitions
          </Link>

          <Link
            href="/tickets"
            onClick={() => setOpenMenu(null)}
            className={`px-3.5 py-2 rounded-lg transition-colors ${
              pathname.startsWith("/tickets")
                ? "text-[#11131C] font-semibold bg-[#EFECE4]"
                : "hover:text-[#11131C] hover:bg-[#EFECE4]/60"
            }`}
          >
            Tickets
          </Link>

          {/* My Passes Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === "passes" ? null : "passes"))}
              aria-expanded={openMenu === "passes"}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors cursor-pointer ${
                isPassesActive || openMenu === "passes"
                  ? "bg-[#ECEBFF] text-[#2E269E] font-semibold"
                  : "hover:text-[#11131C] hover:bg-[#EFECE4]/60"
              }`}
            >
              <span>My Passes</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${openMenu === "passes" ? "rotate-180" : ""}`}
              />
            </button>

            {openMenu === "passes" && (
              <div className="absolute left-0 mt-2 w-72 rounded-xl bg-white border border-[#E2E0D8] shadow-[0_12px_32px_rgba(17,19,28,0.10)] p-1.5 space-y-0.5 z-50">
                {PASS_LINKS.map(({ href, label, desc, Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={closeAll}
                    className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-[#F7F6F2] text-[#11131C] transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#F7F6F2] border border-[#E2E0D8] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-[#2E269E]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight">{label}</div>
                      <div className="text-[11px] text-[#575B70] mt-0.5">{desc}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* For Organisers Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === "organisers" ? null : "organisers"))}
              aria-expanded={openMenu === "organisers"}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors cursor-pointer ${
                isOrganisersActive || openMenu === "organisers"
                  ? "bg-[#ECEBFF] text-[#2E269E] font-semibold"
                  : "hover:text-[#11131C] hover:bg-[#EFECE4]/60"
              }`}
            >
              <span>For Organisers</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${openMenu === "organisers" ? "rotate-180" : ""}`}
              />
            </button>

            {openMenu === "organisers" && (
              <div className="absolute left-0 mt-2 w-[320px] rounded-xl bg-white border border-[#E2E0D8] shadow-[0_12px_32px_rgba(17,19,28,0.10)] p-2 space-y-2 z-50">
                <div>
                  <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#575B70]">
                    Get Started
                  </div>
                  <div className="space-y-0.5">
                    {ORGANISER_START_LINKS.map(({ href, label, desc, Icon }) => {
                      const active = pathname.startsWith(href);
                      return (
                        <Link
                          key={href}
                          href={href}
                          onClick={closeAll}
                          className={`flex items-start gap-3 p-2 rounded-lg transition-colors ${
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
                </div>

                <div className="pt-2 border-t border-[#E2E0D8]">
                  <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#575B70]">
                    Staff Portals
                  </div>
                  <div className="space-y-0.5">
                    {STAFF_PORTAL_LINKS.map(({ href, label, desc, Icon }) => {
                      const active = pathname === href || pathname.startsWith(`${href}/`);
                      return (
                        <Link
                          key={href}
                          href={href}
                          onClick={closeAll}
                          className={`flex items-start gap-3 p-2 rounded-lg transition-colors ${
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

                    {isSuperAdmin ? (
                      <Link
                        href="/admin"
                        onClick={closeAll}
                        className={`flex items-start gap-3 p-2 rounded-lg transition-colors ${
                          pathname.startsWith("/admin")
                            ? "bg-[#FDF5E2] text-[#A36E0A]"
                            : "hover:bg-[#F7F6F2] text-[#11131C]"
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-[#FDF5E2] border border-[#EAB338]/40 flex items-center justify-center shrink-0 mt-0.5">
                          <ShieldCheck className="w-4 h-4 text-[#A36E0A]" />
                        </div>
                        <div>
                          <div className="text-xs font-bold leading-tight">Super Admin</div>
                          <div className="text-[11px] text-[#575B70] mt-0.5">
                            Approvals, audit log &amp; treasury
                          </div>
                        </div>
                      </Link>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {userEmail ? (
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === "account" ? null : "account"))}
                aria-expanded={openMenu === "account"}
                className={`inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  openMenu === "account"
                    ? "border-[#2E269E] bg-[#ECEBFF] text-[#2E269E]"
                    : "border-[#E2E0D8] bg-white text-[#11131C] hover:border-[#2E269E]/40"
                }`}
              >
                <span className="w-6 h-6 rounded-md bg-[#11131C] text-[#EAB338] font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                  {emailInitials(userEmail)}
                </span>
                <span className="max-w-[120px] truncate">{userEmail.split("@")[0]}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${openMenu === "account" ? "rotate-180" : ""}`}
                />
              </button>

              {openMenu === "account" && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white border border-[#E2E0D8] shadow-[0_12px_32px_rgba(17,19,28,0.10)] p-1.5 space-y-1 z-50">
                  <div className="px-2.5 py-2 border-b border-[#E2E0D8]">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#575B70]">
                      Signed In
                    </div>
                    <div className="text-xs font-semibold text-[#11131C] truncate mt-0.5">
                      {userEmail}
                    </div>
                  </div>

                  <Link
                    href={workspaceHref}
                    onClick={closeAll}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#11131C] hover:bg-[#F7F6F2]"
                  >
                    <LayoutDashboard className="w-4 h-4 text-[#2E269E]" />
                    <span>{isSuperAdmin ? "Super Admin Console" : "Open Workspace"}</span>
                  </Link>

                  <Link
                    href="/me"
                    onClick={closeAll}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#11131C] hover:bg-[#F7F6F2]"
                  >
                    <History className="w-4 h-4 text-[#575B70]" />
                    <span>My History</span>
                  </Link>

                  <div className="pt-1 border-t border-[#E2E0D8]">
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={signingOut}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#C43232] hover:bg-red-50 cursor-pointer disabled:opacity-50"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/auth/login"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-semibold text-xs hover:border-[#2E269E]/40 hover:text-[#2E269E] transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </Link>
          )}

          <Link
            href="/apply"
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#2E269E] text-white font-semibold text-xs hover:bg-[#221B7A] transition-colors whitespace-nowrap"
          >
            Host an Event
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="lg:hidden p-2 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] hover:bg-[#EFECE4] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer with Collapsible Accordions */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E2E0D8] bg-white px-4 py-4 space-y-3 max-h-[calc(100vh-4rem)] overflow-y-auto">
          <div className="space-y-1">
            <Link
              href="/"
              onClick={closeAll}
              className={`block px-3 py-2.5 rounded-lg text-sm font-semibold ${
                pathname === "/"
                  ? "bg-[#ECEBFF] text-[#2E269E]"
                  : "text-[#11131C] hover:bg-[#F7F6F2]"
              }`}
            >
              Home
            </Link>
            <Link
              href="/competitions"
              onClick={closeAll}
              className={`block px-3 py-2.5 rounded-lg text-sm font-semibold ${
                pathname.startsWith("/competitions")
                  ? "bg-[#ECEBFF] text-[#2E269E]"
                  : "text-[#11131C] hover:bg-[#F7F6F2]"
              }`}
            >
              Competitions
            </Link>
            <Link
              href="/tickets"
              onClick={closeAll}
              className={`block px-3 py-2.5 rounded-lg text-sm font-semibold ${
                pathname.startsWith("/tickets")
                  ? "bg-[#ECEBFF] text-[#2E269E]"
                  : "text-[#11131C] hover:bg-[#F7F6F2]"
              }`}
            >
              Tickets
            </Link>
          </div>

          {/* Mobile Accordion: My Passes */}
          <div className="pt-2 border-t border-[#E2E0D8]">
            <button
              type="button"
              onClick={() => setMobilePassesOpen((prev) => !prev)}
              aria-expanded={mobilePassesOpen}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
                isPassesActive ? "text-[#2E269E]" : "text-[#11131C]"
              }`}
            >
              <span>My Passes</span>
              <ChevronDown
                className={`w-4 h-4 text-[#575B70] transition-transform ${
                  mobilePassesOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {mobilePassesOpen && (
              <div className="mt-1 pl-2 space-y-1">
                {PASS_LINKS.map(({ href, label, desc, Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={closeAll}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#11131C] hover:bg-[#F7F6F2]"
                  >
                    <Icon className="w-4 h-4 text-[#2E269E] shrink-0" />
                    <div>
                      <div className="text-xs font-semibold leading-tight">{label}</div>
                      <div className="text-[11px] text-[#575B70]">{desc}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Accordion: For Organisers */}
          <div className="pt-2 border-t border-[#E2E0D8]">
            <button
              type="button"
              onClick={() => setMobileOrgOpen((prev) => !prev)}
              aria-expanded={mobileOrgOpen}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
                isOrganisersActive ? "text-[#2E269E]" : "text-[#11131C]"
              }`}
            >
              <span>For Organisers</span>
              <ChevronDown
                className={`w-4 h-4 text-[#575B70] transition-transform ${
                  mobileOrgOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {mobileOrgOpen && (
              <div className="mt-1 pl-2 space-y-3">
                <div className="space-y-1">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#575B70]">
                    Get Started
                  </div>
                  {ORGANISER_START_LINKS.map(({ href, label, desc, Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={closeAll}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#11131C] hover:bg-[#F7F6F2]"
                    >
                      <Icon className="w-4 h-4 text-[#2E269E] shrink-0" />
                      <div>
                        <div className="text-xs font-semibold leading-tight">{label}</div>
                        <div className="text-[11px] text-[#575B70]">{desc}</div>
                      </div>
                    </Link>
                  ))}
                </div>

                <div className="space-y-1 pt-2 border-t border-[#EFECE4]">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#575B70]">
                    Staff Portals
                  </div>
                  {STAFF_PORTAL_LINKS.map(({ href, label, desc, Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={closeAll}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#11131C] hover:bg-[#F7F6F2]"
                    >
                      <Icon className="w-4 h-4 text-[#2E269E] shrink-0" />
                      <div>
                        <div className="text-xs font-semibold leading-tight">{label}</div>
                        <div className="text-[11px] text-[#575B70]">{desc}</div>
                      </div>
                    </Link>
                  ))}

                  {isSuperAdmin ? (
                    <Link
                      href="/admin"
                      onClick={closeAll}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg text-[#11131C] hover:bg-[#FDF5E2]"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#A36E0A] shrink-0" />
                      <div>
                        <div className="text-xs font-semibold leading-tight">Super Admin</div>
                        <div className="text-[11px] text-[#575B70]">
                          Approvals, audit log &amp; treasury
                        </div>
                      </div>
                    </Link>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Account / CTA Bar */}
          <div className="pt-3 border-t border-[#E2E0D8] space-y-2">
            {userEmail ? (
              <>
                <div className="px-3 text-xs text-[#575B70] truncate">
                  Signed in as <strong className="text-[#11131C]">{userEmail}</strong>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={workspaceHref}
                    onClick={closeAll}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A]"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    <span>{isSuperAdmin ? "Admin" : "Workspace"}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={signingOut}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 text-[#C43232] text-xs font-bold hover:bg-red-100 cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/auth/login"
                  onClick={closeAll}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E2E0D8] text-[#11131C] text-xs font-bold hover:bg-[#F7F6F2]"
                >
                  <LogIn className="w-4 h-4" /> Sign In
                </Link>
                <Link
                  href="/apply"
                  onClick={closeAll}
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
    {pathname !== "/" ? (
      <div className="w-full bg-[#F7F6F2] border-b border-[#E2E0D8]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
          <PageBackButton />
        </div>
      </div>
    ) : null}
    </>
  );
}
