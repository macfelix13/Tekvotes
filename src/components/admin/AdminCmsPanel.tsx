"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PlatformCmsSettings, PlatformMarqueeItemRow } from "@/lib/cms";
import {
  inspectImageFile,
  type ImageAssetKind,
  type ImageInspectionResult,
} from "@/lib/image-specs";
import { ImageSpecHint } from "@/components/admin/ImageSpecHint";
import {
  Save,
  Upload,
  Plus,
  Trash2,
  Loader2,
  Megaphone,
  LayoutTemplate,
  Sparkles,
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
} from "lucide-react";

interface AdminCmsPanelProps {
  initialSettings: PlatformCmsSettings;
  initialMarqueeItems: PlatformMarqueeItemRow[];
  onNotice: (notice: { kind: "ok" | "err"; text: string }) => void;
}

export function AdminCmsPanel({
  initialSettings,
  initialMarqueeItems,
  onNotice,
}: AdminCmsPanelProps) {
  const router = useRouter();
  const [form, setForm] = useState<PlatformCmsSettings>(initialSettings);
  const [wordsInput, setWordsInput] = useState<string>(
    (initialSettings.heroHighlightWords?.length
      ? initialSettings.heroHighlightWords
      : [initialSettings.heroHighlight || "Champions"]
    ).join(", ")
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingAuthLogin, setUploadingAuthLogin] = useState(false);
  const [uploadingAuthSignup, setUploadingAuthSignup] = useState(false);
  const [heroCheck, setHeroCheck] = useState<ImageInspectionResult | null>(null);
  const [logoCheck, setLogoCheck] = useState<ImageInspectionResult | null>(null);

  const AUTH_ASSET_PRESETS = [
    { label: "Awards Gala", url: "/images/hero-awards.jpg" },
    { label: "Pageant Crown", url: "/images/hero-pageant.jpg" },
    { label: "Voter App", url: "/images/hero-voter.jpg" },
    { label: "Live Tickets", url: "/images/hero-tickets.jpg" },
    { label: "B2B Organiser Pitch", url: "/images/brand/10_TekVotes_B2B_Organizer_Pitch_Flyer.jpg" },
    { label: "Default Cover", url: "/images/brand/07_TekVotes_Default_Event_Cover_Banner.jpg" },
    { label: "Tickets Flyer", url: "/images/brand/19_TekVotes_Event_Tickets_Promo_Flyer.jpg" },
    { label: "Master Promo", url: "/images/brand/TekVotes_Master_B2C_Promo_Flyer.jpg" },
  ];

  // Marquee new/edit state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemSubtitle, setItemSubtitle] = useState("");
  const [itemBadge, setItemBadge] = useState<"Event" | "Sponsor" | "Partner">("Partner");
  const [itemLogoUrl, setItemLogoUrl] = useState("");
  const [itemWebsiteUrl, setItemWebsiteUrl] = useState("");
  const [itemSortOrder, setItemSortOrder] = useState("50");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [busyMarqueeId, setBusyMarqueeId] = useState<string | null>(null);

  const updateField = <K extends keyof PlatformCmsSettings>(
    key: K,
    value: PlatformCmsSettings[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleUploadImage = async (
    file: File,
    kind: ImageAssetKind,
    setCheck: (res: ImageInspectionResult) => void,
    onDone: (publicUrl: string) => void,
    setBusy: (b: boolean) => void
  ) => {
    const check = await inspectImageFile(file, kind);
    setCheck(check);
    if (check.blockedReason) {
      onNotice({ kind: "err", text: check.blockedReason });
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("bucket", "event-media");
      fd.append("organizationId", "platform");

      const res = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.publicUrl) {
        onNotice({ kind: "err", text: data?.message || "Image upload failed." });
        return;
      }
      onDone(data.publicUrl as string);
      onNotice({
        kind: "ok",
        text:
          check.warnings.length > 0
            ? "Image uploaded (check dimension/size warning below)."
            : "Image uploaded cleanly.",
      });
    } catch {
      onNotice({ kind: "err", text: "Network error uploading image." });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const parsedWords = wordsInput
        .split(",")
        .map((w) => w.trim())
        .filter(Boolean);
      const nextWords = parsedWords.length > 0 ? parsedWords : ["Champions"];
      const payload: PlatformCmsSettings = {
        ...form,
        heroHighlight: nextWords[0]!,
        heroHighlightWords: nextWords,
        heroImageUrl: form.heroSlideUrls[0] || form.heroImageUrl,
      };
      const res = await fetch("/api/v1/admin/cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        onNotice({ kind: "err", text: data?.message || "Failed to save CMS settings." });
        return;
      }
      onNotice({
        kind: "ok",
        text: "Platform CMS settings saved! Homepage, Pricing, and Contact pages updated live.",
      });
      router.refresh();
    } catch {
      onNotice({ kind: "err", text: "Network error saving CMS settings." });
    } finally {
      setSavingSettings(false);
    }
  };

  const resetMarqueeForm = () => {
    setEditingItemId(null);
    setItemName("");
    setItemSubtitle("");
    setItemBadge("Partner");
    setItemLogoUrl("");
    setItemWebsiteUrl("");
    setItemSortOrder("50");
  };

  const startEditItem = (item: PlatformMarqueeItemRow) => {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemSubtitle(item.subtitle);
    setItemBadge(item.badge);
    setItemLogoUrl(item.logoUrl);
    setItemWebsiteUrl(item.websiteUrl);
    setItemSortOrder(String(item.sortOrder));
  };

  const handleSaveMarqueeItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    setBusyMarqueeId("save-item");
    try {
      const payload = {
        name: itemName.trim(),
        subtitle: itemSubtitle.trim(),
        badge: itemBadge,
        logoUrl: itemLogoUrl.trim(),
        websiteUrl: itemWebsiteUrl.trim(),
        sortOrder: Number(itemSortOrder) || 50,
      };
      const url = editingItemId
        ? `/api/v1/admin/cms/marquee/${editingItemId}`
        : "/api/v1/admin/cms/marquee";
      const method = editingItemId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        onNotice({ kind: "err", text: data?.message || "Could not save marquee logo." });
        return;
      }
      onNotice({
        kind: "ok",
        text: editingItemId
          ? `Updated marquee item "${itemName.trim()}".`
          : `Added "${itemName.trim()}" to homepage marquee.`,
      });
      resetMarqueeForm();
      router.refresh();
    } catch {
      onNotice({ kind: "err", text: "Network error saving marquee item." });
    } finally {
      setBusyMarqueeId(null);
    }
  };

  const handleToggleMarqueeActive = async (item: PlatformMarqueeItemRow) => {
    setBusyMarqueeId(item.id);
    try {
      const res = await fetch(`/api/v1/admin/cms/marquee/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !item.active }),
      });
      if (!res.ok) {
        onNotice({ kind: "err", text: "Could not toggle item status." });
        return;
      }
      onNotice({
        kind: "ok",
        text: `${item.name} is now ${!item.active ? "visible" : "hidden"} on the homepage marquee.`,
      });
      router.refresh();
    } catch {
      onNotice({ kind: "err", text: "Network error toggling item." });
    } finally {
      setBusyMarqueeId(null);
    }
  };

  const handleDeleteMarqueeItem = async (item: PlatformMarqueeItemRow) => {
    setBusyMarqueeId(item.id);
    try {
      const res = await fetch(`/api/v1/admin/cms/marquee/${item.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        onNotice({ kind: "err", text: "Could not delete marquee item." });
        return;
      }
      onNotice({ kind: "ok", text: `Removed "${item.name}" from marquee.` });
      if (editingItemId === item.id) resetMarqueeForm();
      router.refresh();
    } catch {
      onNotice({ kind: "err", text: "Network error deleting item." });
    } finally {
      setBusyMarqueeId(null);
    }
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Global Announcement Banner */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5" /> Top Announcement Bar
              </span>
              <h2 className="font-heading font-bold text-lg text-[#11131C]">
                Site-Wide Flash Announcement Banner
              </h2>
            </div>
            <button
              type="button"
              onClick={() => updateField("announcementEnabled", !form.announcementEnabled)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                form.announcementEnabled
                  ? "bg-[#E6F6EF] text-[#0D8A5B] border-[#0D8A5B]/40"
                  : "bg-[#F7F6F2] text-[#575B70] border-[#E2E0D8]"
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {form.announcementEnabled ? "Banner Active" : "Banner Disabled"}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Announcement Text</label>
              <input
                type="text"
                value={form.announcementText}
                onChange={(e) => updateField("announcementText", e.target.value)}
                placeholder="e.g. Grand Finale voting for Face of Super Proud Queens closes Sunday at 11:59 PM!"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Optional Action Link</label>
              <input
                type="text"
                value={form.announcementLink}
                onChange={(e) => updateField("announcementLink", e.target.value)}
                placeholder="e.g. /competitions"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
          </div>
        </div>

        {/* Hero Section & Visual CMS */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 shadow-xs space-y-5">
          <div className="border-b border-[#E2E0D8] pb-3">
            <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
              <LayoutTemplate className="w-3.5 h-3.5" /> Homepage Hero Section
            </span>
            <h2 className="font-heading font-bold text-lg text-[#11131C]">
              Hero Headline, Call-to-Actions &amp; Featured Visual
            </h2>
          </div>

          <div className="grid sm:grid-cols-12 gap-4 text-xs">
            <div className="sm:col-span-6">
              <label className="block font-bold text-[#575B70] uppercase mb-1">Main Hero Title *</label>
              <input
                type="text"
                required
                value={form.heroTitle}
                onChange={(e) => updateField("heroTitle", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            <div className="sm:col-span-6">
              <label className="block font-bold text-[#575B70] uppercase mb-1">
                Rotating Gold Highlight Words (Comma-Separated) *
              </label>
              <input
                type="text"
                required
                value={wordsInput}
                onChange={(e) => setWordsInput(e.target.value)}
                placeholder="Champions, Winners, Icons, Royalty, Headliners"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm font-bold text-[#A36E0A]"
              />
              <span className="text-[11px] text-[#575B70] mt-1 block">
                Cycles automatically on the homepage hero headline every 2.8 seconds.
              </span>
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-bold text-[#575B70] uppercase mb-1">Hero Subtitle / Description *</label>
            <textarea
              rows={2}
              required
              value={form.heroSubtitle}
              onChange={(e) => updateField("heroSubtitle", e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Primary Button Label *</label>
              <input
                type="text"
                required
                value={form.heroPrimaryCta}
                onChange={(e) => updateField("heroPrimaryCta", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Secondary Button Label *</label>
              <input
                type="text"
                required
                value={form.heroSecondaryCta}
                onChange={(e) => updateField("heroSecondaryCta", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E0D8] space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold uppercase text-[#575B70] block">
                  Hero Slideshow Images ({form.heroSlideUrls.length} slides)
                </span>
                <span className="text-[11px] text-[#575B70]">
                  Slides transition automatically every 4.5 seconds on the homepage hero.
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] cursor-pointer shrink-0">
                {uploadingHero ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{uploadingHero ? "Uploading..." : "Add Hero Slide"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingHero}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void handleUploadImage(
                        f,
                        "heroSlide",
                        setHeroCheck,
                        (url) => {
                          setForm((prev) => ({
                            ...prev,
                            heroSlideUrls: [...prev.heroSlideUrls, url],
                            heroImageUrl: prev.heroSlideUrls[0] || url,
                          }));
                        },
                        setUploadingHero
                      );
                    }
                    e.target.value = "";
                  }}
                  className="sr-only"
                />
              </label>
            </div>
            <ImageSpecHint kind="heroSlide" inspection={heroCheck} />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {form.heroSlideUrls.map((slideUrl, idx) => (
                <div
                  key={`${slideUrl}-${idx}`}
                  className="relative group rounded-xl overflow-hidden border border-[#E2E0D8] bg-[#F7F6F2]"
                >
                  <img
                    src={slideUrl}
                    alt={`Hero slide ${idx + 1}`}
                    className="w-full h-24 object-cover"
                  />
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-bold text-white">
                    Slide {idx + 1}
                  </span>
                  {form.heroSlideUrls.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => {
                          const next = prev.heroSlideUrls.filter((_, i) => i !== idx);
                          return {
                            ...prev,
                            heroSlideUrls: next,
                            heroImageUrl: next[0] || prev.heroImageUrl,
                          };
                        })
                      }
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#C43232] text-white hover:bg-[#B32D2D] cursor-pointer"
                      title="Remove slide"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          {/* Split-Screen Auth Pages (Log In & Sign Up) */}
          <div className="pt-4 border-t border-[#E2E0D8] space-y-4">
            <div>
              <span className="text-xs font-bold uppercase text-[#2E269E]">Split-Screen Auth Visuals</span>
              <h3 className="font-heading font-bold text-base text-[#11131C]">
                Log In (/auth/login) &amp; Organiser Sign Up (/apply) Split-Screen Images
              </h3>
              <p className="text-[11px] text-[#575B70]">
                Pick from built-in TekVotes assets or upload a custom photo for the left visual panel on both Log In and Sign Up pages.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              {/* Log In Image */}
              <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-[#11131C] uppercase">Log In Page Image</span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E269E] text-white font-bold text-[11px] hover:bg-[#221B7A] cursor-pointer">
                    {uploadingAuthLogin ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>{uploadingAuthLogin ? "Uploading..." : "Upload"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingAuthLogin}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          void handleUploadImage(
                            f,
                            "heroSlide",
                            setHeroCheck,
                            (url) => updateField("authLoginImageUrl", url),
                            setUploadingAuthLogin
                          );
                        }
                        e.target.value = "";
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
                <div className="rounded-xl overflow-hidden border border-[#E2E0D8] bg-[#11131C] aspect-[16/10]">
                  <img
                    src={form.authLoginImageUrl}
                    alt="Log in split-screen preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <select
                  value={
                    AUTH_ASSET_PRESETS.some((p) => p.url === form.authLoginImageUrl)
                      ? form.authLoginImageUrl
                      : ""
                  }
                  onChange={(e) => {
                    if (e.target.value) updateField("authLoginImageUrl", e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-xs font-medium text-[#11131C]"
                >
                  <option value="">Custom uploaded image</option>
                  {AUTH_ASSET_PRESETS.map((p) => (
                    <option key={`login-${p.url}`} value={p.url}>
                      Asset: {p.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sign Up Image */}
              <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-[#11131C] uppercase">Sign Up Page Image</span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E269E] text-white font-bold text-[11px] hover:bg-[#221B7A] cursor-pointer">
                    {uploadingAuthSignup ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>{uploadingAuthSignup ? "Uploading..." : "Upload"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingAuthSignup}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          void handleUploadImage(
                            f,
                            "heroSlide",
                            setHeroCheck,
                            (url) => updateField("authSignupImageUrl", url),
                            setUploadingAuthSignup
                          );
                        }
                        e.target.value = "";
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
                <div className="rounded-xl overflow-hidden border border-[#E2E0D8] bg-[#11131C] aspect-[16/10]">
                  <img
                    src={form.authSignupImageUrl}
                    alt="Sign up split-screen preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <select
                  value={
                    AUTH_ASSET_PRESETS.some((p) => p.url === form.authSignupImageUrl)
                      ? form.authSignupImageUrl
                      : ""
                  }
                  onChange={(e) => {
                    if (e.target.value) updateField("authSignupImageUrl", e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-xs font-medium text-[#11131C]"
                >
                  <option value="">Custom uploaded image</option>
                  {AUTH_ASSET_PRESETS.map((p) => (
                    <option key={`signup-${p.url}`} value={p.url}>
                      Asset: {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Marquee Section & About / Pricing / Contact / Footer Settings */}
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
            <div>
              <span className="text-xs font-bold uppercase text-[#2E269E]">Site Copy &amp; Contact Information</span>
              <h2 className="font-heading font-bold text-lg text-[#11131C]">
                Marquee Header, Organiser Section, Pricing &amp; Support Info
              </h2>
            </div>
            <button
              type="button"
              onClick={() => updateField("marqueeEnabled", !form.marqueeEnabled)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                form.marqueeEnabled
                  ? "bg-[#E6F6EF] text-[#0D8A5B] border-[#0D8A5B]/40"
                  : "bg-[#F7F6F2] text-[#575B70] border-[#E2E0D8]"
              }`}
            >
              {form.marqueeEnabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              {form.marqueeEnabled ? "Homepage Marquee Visible" : "Homepage Marquee Hidden"}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Marquee Heading</label>
              <input
                type="text"
                value={form.marqueeHeading}
                onChange={(e) => updateField("marqueeHeading", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Marquee Subheading</label>
              <input
                type="text"
                value={form.marqueeSubheading}
                onChange={(e) => updateField("marqueeSubheading", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">Organiser Callout Heading</label>
                <input
                  type="text"
                  value={form.organiserHeading}
                  onChange={(e) => updateField("organiserHeading", e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">Organiser Callout Description</label>
                <textarea
                  rows={3}
                  value={form.organiserDescription}
                  onChange={(e) => updateField("organiserDescription", e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">About TekVotes Card Heading</label>
                <input
                  type="text"
                  value={form.aboutHeading}
                  onChange={(e) => updateField("aboutHeading", e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1">About TekVotes Card Description</label>
                <textarea
                  rows={3}
                  value={form.aboutDescription}
                  onChange={(e) => updateField("aboutDescription", e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
                />
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Pricing Page Commission Headline</label>
              <input
                type="text"
                value={form.pricingCommissionLabel}
                onChange={(e) => updateField("pricingCommissionLabel", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm font-bold text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Public Support Email</label>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => updateField("supportEmail", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Headquarters Address</label>
              <input
                type="text"
                value={form.supportAddress}
                onChange={(e) => updateField("supportAddress", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Footer Brand Tagline</label>
              <input
                type="text"
                value={form.footerTagline}
                onChange={(e) => updateField("footerTagline", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Footer Copyright Text</label>
              <input
                type="text"
                value={form.footerCopyright}
                onChange={(e) => updateField("footerCopyright", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[#E2E0D8]">
            <button
              type="submit"
              disabled={savingSettings || uploadingHero}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2E269E] text-white font-bold text-xs hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer shadow-sm"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{savingSettings ? "Publishing Changes..." : "Save & Publish All Site CMS Changes"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Marquee Sponsors, Partners & Featured Logos Manager */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-6 shadow-xs space-y-6">
        <div className="border-b border-[#E2E0D8] pb-3">
          <span className="text-xs font-bold uppercase text-[#2E269E] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Homepage Logo Marquee Manager
          </span>
          <h2 className="font-heading font-bold text-lg text-[#11131C]">
            Manage Sponsors, Partners &amp; Featured Event Logos ({initialMarqueeItems.length})
          </h2>
          <p className="text-xs text-[#575B70] mt-0.5">
            Active published competitions automatically appear in the marquee alongside the custom Sponsor, Partner, and Event logos you add below.
          </p>
        </div>

        <form onSubmit={handleSaveMarqueeItem} className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <strong className="text-sm text-[#11131C]">
              {editingItemId ? "Edit Marquee Logo / Partner" : "Add New Sponsor, Partner or Event Logo to Marquee"}
            </strong>
            {editingItemId ? (
              <button
                type="button"
                onClick={resetMarqueeForm}
                className="text-xs font-bold text-[#575B70] hover:text-[#11131C] cursor-pointer"
              >
                Cancel Edit
              </button>
            ) : null}
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Name *</label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. MTN Ghana"
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Subtitle / Role</label>
              <input
                type="text"
                value={itemSubtitle}
                onChange={(e) => setItemSubtitle(e.target.value)}
                placeholder="e.g. Gold Sponsor / Payment Partner"
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Badge Type</label>
              <select
                value={itemBadge}
                onChange={(e) => setItemBadge(e.target.value as "Event" | "Sponsor" | "Partner")}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C] font-semibold"
              >
                <option value="Partner">Partner</option>
                <option value="Sponsor">Sponsor</option>
                <option value="Event">Event</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Display Order</label>
              <input
                type="number"
                value={itemSortOrder}
                onChange={(e) => setItemSortOrder(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] font-mono text-[#11131C]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Logo Image URL (or Upload)</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={itemLogoUrl}
                  onChange={(e) => setItemLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C]"
                />
                <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#ECEBFF] text-[#2E269E] font-bold hover:bg-[#DBD5FC] cursor-pointer shrink-0">
                  {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingLogo}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void handleUploadImage(
                          f,
                          "orgLogo",
                          setLogoCheck,
                          (url) => setItemLogoUrl(url),
                          setUploadingLogo
                        );
                      }
                      e.target.value = "";
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              <ImageSpecHint kind="orgLogo" inspection={logoCheck} compact />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Click Link URL (Optional)</label>
              <input
                type="text"
                value={itemWebsiteUrl}
                onChange={(e) => setItemWebsiteUrl(e.target.value)}
                placeholder="https://... or /competitions/..."
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-[#11131C]"
              />
            </div>
            <div>
              <button
                type="submit"
                disabled={busyMarqueeId === "save-item" || uploadingLogo}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{editingItemId ? "Save Item Changes" : "Add to Marquee"}</span>
              </button>
            </div>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E0D8] text-[#575B70] uppercase">
                <th className="py-3 px-3">Logo / Item</th>
                <th className="py-3 px-3">Badge</th>
                <th className="py-3 px-3">Link</th>
                <th className="py-3 px-3">Order</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E0D8]">
              {initialMarqueeItems.map((item) => (
                <tr key={item.id} className="hover:bg-[#F7F6F2]">
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-3">
                      {item.logoUrl ? (
                        <img
                          src={item.logoUrl}
                          alt={item.name}
                          className="w-9 h-9 rounded-lg object-cover border border-[#E2E0D8]"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-[#11131C] text-[#EAB338] font-heading font-bold flex items-center justify-center">
                          {item.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-[#11131C]">{item.name}</div>
                        <div className="text-[11px] text-[#575B70]">{item.subtitle}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-full bg-[#ECEBFF] text-[#2E269E] font-bold">
                      {item.badge}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-[#575B70] max-w-[180px] truncate">
                    {item.websiteUrl || "—"}
                  </td>
                  <td className="py-3 px-3 font-mono">{item.sortOrder}</td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      disabled={busyMarqueeId === item.id}
                      onClick={() => void handleToggleMarqueeActive(item)}
                      className={`px-2.5 py-1 rounded-full font-bold cursor-pointer ${
                        item.active
                          ? "bg-[#E6F6EF] text-[#0D8A5B]"
                          : "bg-[#E2E0D8] text-[#575B70]"
                      }`}
                    >
                      {item.active ? "Visible" : "Hidden"}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={() => startEditItem(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E0D8] bg-white text-[#11131C] font-semibold hover:border-[#2E269E] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyMarqueeId === item.id}
                      onClick={() => void handleDeleteMarqueeItem(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#C43232]/30 bg-white text-[#C43232] font-semibold hover:bg-[#C43232]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
