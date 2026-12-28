"use client";

import { useEffect, useState } from "react";
import { X, Upload, Loader2, Trash2, Images, Calendar } from "lucide-react";
import { inspectImageFile, type ImageInspectionResult } from "@/lib/image-specs";
import { ImageSpecHint } from "@/components/admin/ImageSpecHint";

export interface EditableEventProfile {
  eventId: string;
  organizationId: string;
  name: string;
  code: string;
  eventType: string;
  description: string;
  venue: string;
  venueMapUrl?: string;
  bannerUrl: string;
  ticketFlyerUrl?: string;
  eventDate?: string | null;
  votingOpensAt?: string | null;
  votingClosesAt?: string | null;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface GalleryItem {
  id: string;
  image_url: string;
  caption: string;
}

interface EventProfileModalProps {
  event: EditableEventProfile;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function EventProfileModal({ event, onClose, onSaved }: EventProfileModalProps) {
  const [name, setName] = useState(event.name);
  const [publicCode, setPublicCode] = useState(event.code);
  const [eventType, setEventType] = useState(event.eventType || "beauty_pageant");
  const [venue, setVenue] = useState(event.venue || "");
  const [venueMapUrl, setVenueMapUrl] = useState(event.venueMapUrl || "");
  const [bannerCheck, setBannerCheck] = useState<ImageInspectionResult | null>(null);
  const [ticketFlyerCheck, setTicketFlyerCheck] = useState<ImageInspectionResult | null>(null);
  const [galleryCheck, setGalleryCheck] = useState<ImageInspectionResult | null>(null);
  const [description, setDescription] = useState(event.description || "");
  const [bannerUrl, setBannerUrl] = useState(event.bannerUrl || "");
  const [ticketFlyerUrl, setTicketFlyerUrl] = useState(event.ticketFlyerUrl || "");
  const [eventDateLocal, setEventDateLocal] = useState(() => toDatetimeLocalValue(event.eventDate));
  const [durationMode, setDurationMode] = useState<"tba" | "scheduled">(
    event.votingOpensAt || event.votingClosesAt ? "scheduled" : "tba"
  );
  const [opensLocal, setOpensLocal] = useState(() => toDatetimeLocalValue(event.votingOpensAt));
  const [closesLocal, setClosesLocal] = useState(() => toDatetimeLocalValue(event.votingClosesAt));

  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [newGalleryCaption, setNewGalleryCaption] = useState("");
  const [uploadingGallery, setUploadingGallery] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadingTicketFlyer, setUploadingTicketFlyer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    fetch(`/api/v1/org/events/${event.eventId}/gallery`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setGalleryItems(d.items as GalleryItem[]);
      })
      .catch(() => {});
  }, [event.eventId]);

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    const check = await inspectImageFile(file, "eventFlyer");
    setBannerCheck(check);
    if (check.blockedReason) {
      e.target.value = "";
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("bucket", "event-media");
      form.append("organizationId", event.organizationId);

      const res = await fetch("/api/v1/media/upload", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.publicUrl) {
        setErrorMsg(data?.message || "Banner upload failed.");
        return;
      }
      setBannerUrl(data.publicUrl as string);
    } catch {
      setErrorMsg("Network error uploading banner.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleTicketFlyerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    const check = await inspectImageFile(file, "ticketFlyer");
    setTicketFlyerCheck(check);
    if (check.blockedReason) {
      e.target.value = "";
      return;
    }
    setUploadingTicketFlyer(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("bucket", "event-media");
      form.append("organizationId", event.organizationId);

      const res = await fetch("/api/v1/media/upload", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.publicUrl) {
        setErrorMsg(data?.message || "Ticket flyer upload failed.");
        return;
      }
      setTicketFlyerUrl(data.publicUrl as string);
    } catch {
      setErrorMsg("Network error uploading ticket flyer.");
    } finally {
      setUploadingTicketFlyer(false);
      e.target.value = "";
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    const check = await inspectImageFile(file, "galleryPhoto");
    setGalleryCheck(check);
    if (check.blockedReason) {
      e.target.value = "";
      return;
    }
    setUploadingGallery(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("bucket", "event-media");
      form.append("organizationId", event.organizationId);

      const uploadRes = await fetch("/api/v1/media/upload", { method: "POST", body: form });
      const uploadData = await uploadRes.json().catch(() => null);
      if (!uploadRes.ok || !uploadData?.publicUrl) {
        setErrorMsg(uploadData?.message || "Gallery photo upload failed.");
        return;
      }

      const saveRes = await fetch(`/api/v1/org/events/${event.eventId}/gallery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: event.organizationId,
          imageUrl: uploadData.publicUrl,
          caption: newGalleryCaption.trim() || event.name,
        }),
      });
      const saveData = await saveRes.json().catch(() => null);
      if (!saveRes.ok || !saveData?.item) {
        setErrorMsg(saveData?.message || "Could not save gallery photo.");
        return;
      }

      setGalleryItems((prev) => [saveData.item as GalleryItem, ...prev]);
      setNewGalleryCaption("");
    } catch {
      setErrorMsg("Network error uploading gallery photo.");
    } finally {
      setUploadingGallery(false);
      e.target.value = "";
    }
  };

  const handleDeleteGalleryPhoto = async (mediaId: string) => {
    try {
      const res = await fetch(`/api/v1/org/events/${event.eventId}/gallery?mediaId=${mediaId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setGalleryItems((prev) => prev.filter((item) => item.id !== mediaId));
      }
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (durationMode === "scheduled") {
      if (opensLocal && closesLocal && new Date(closesLocal).getTime() <= new Date(opensLocal).getTime()) {
        setErrorMsg("Voting closing date/time must be after the opening date/time.");
        return;
      }
    }
    setSaving(true);
    try {
      const opensIso = durationMode === "scheduled" && opensLocal ? new Date(opensLocal).toISOString() : null;
      const closesIso = durationMode === "scheduled" && closesLocal ? new Date(closesLocal).toISOString() : null;
      const eventDateIso = eventDateLocal ? new Date(eventDateLocal).toISOString() : null;

      const res = await fetch(`/api/v1/org/events/${event.eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          publicCode: publicCode.trim(),
          eventType,
          venue: venue.trim(),
          venueMapUrl: venueMapUrl.trim(),
          description: description.trim(),
          eventDate: eventDateIso,
          votingOpensAt: opensIso,
          votingClosesAt: closesIso,
          bannerUrl: bannerUrl.trim(),
          ticketFlyerUrl: ticketFlyerUrl.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.message || "Failed to update event profile.");
        return;
      }
      onSaved(`Updated event profile & gallery for "${name.trim()}".`);
    } catch {
      setErrorMsg("Network error saving event profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 border border-[#E2E0D8] shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2E269E]">
              Edit Event Profile &amp; Gallery · {event.code}
            </span>
            <h3 className="font-heading font-extrabold text-xl text-[#11131C]">{event.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full hover:bg-[#F7F6F2] cursor-pointer"
          >
            <X className="w-5 h-5 text-[#575B70]" />
          </button>
        </div>

        {errorMsg ? (
          <div className="p-3 rounded-xl bg-[#C43232]/10 border border-[#C43232]/30 text-xs font-semibold text-[#C43232]">
            {errorMsg}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid sm:grid-cols-2 gap-4">
            {eventType !== "ticketed_event" ? (
              <div>
                <label className="block font-bold text-[#575B70] uppercase mb-1.5">
                  Voting Event Flyer (Events Page)
                </label>
                <div className="space-y-2">
                  {bannerUrl ? (
                    <div className="relative rounded-2xl overflow-hidden border border-[#E2E0D8] aspect-[4/5] max-w-[180px] bg-[#11131C]">
                      <img src={bannerUrl} alt={name} className="w-full h-full object-cover object-top" />
                      <button
                        type="button"
                        onClick={() => {
                          setBannerUrl("");
                          setBannerCheck(null);
                        }}
                        className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/70 text-white text-[10px] font-bold hover:bg-[#C43232] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  ) : null}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECEBFF] text-[#2E269E] font-bold hover:bg-[#DBD5FC] cursor-pointer">
                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploading ? "Uploading..." : bannerUrl ? "Replace Voting Flyer" : "Upload Voting Flyer"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onChange={handleBannerUpload}
                      className="sr-only"
                    />
                  </label>
                  <ImageSpecHint kind="eventFlyer" inspection={bannerCheck} />
                </div>
              </div>
            ) : null}

            <div className={eventType === "ticketed_event" ? "sm:col-span-2" : ""}>
              <label className="block font-bold text-[#575B70] uppercase mb-1.5">
                Ticket Event Flyer (Shown on /tickets Only)
              </label>
              <div className="space-y-2">
                {ticketFlyerUrl ? (
                  <div className="relative rounded-2xl overflow-hidden border border-[#E2E0D8] aspect-[4/5] max-w-[180px] bg-[#11131C]">
                    <img src={ticketFlyerUrl} alt={`${name} ticket flyer`} className="w-full h-full object-cover object-top" />
                    <button
                      type="button"
                      onClick={() => {
                        setTicketFlyerUrl("");
                        setTicketFlyerCheck(null);
                      }}
                      className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/70 text-white text-[10px] font-bold hover:bg-[#C43232] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                ) : null}
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FDF5E2] text-[#A36E0A] font-bold hover:bg-[#FCE8B2] cursor-pointer">
                  {uploadingTicketFlyer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>
                    {uploadingTicketFlyer
                      ? "Uploading..."
                      : ticketFlyerUrl
                      ? "Replace Ticket Flyer"
                      : "Upload Ticket Flyer"}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingTicketFlyer}
                    onChange={handleTicketFlyerUpload}
                    className="sr-only"
                  />
                </label>
                <ImageSpecHint kind="ticketFlyer" inspection={ticketFlyerCheck} />
              </div>
            </div>
          </div>

          {/* Event Gallery Photos Section */}
          <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#11131C] inline-flex items-center gap-1.5">
                <Images className="w-4 h-4 text-[#2E269E]" /> Event Photo Gallery ({galleryItems.length})
              </span>
              <span className="text-[11px] text-[#575B70]">Shown in the Event &quot;Gallery&quot; tab</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newGalleryCaption}
                onChange={(e) => setNewGalleryCaption(e.target.value)}
                placeholder="Optional photo caption before uploading..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-xs text-[#11131C]"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2E269E] text-white font-bold hover:bg-[#221B7A] cursor-pointer shrink-0">
                {uploadingGallery ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{uploadingGallery ? "Uploading..." : "Add Gallery Photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingGallery}
                  onChange={handleGalleryUpload}
                  className="sr-only"
                />
              </label>
            </div>
            <ImageSpecHint kind="galleryPhoto" inspection={galleryCheck} compact />

            {galleryItems.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                {galleryItems.map((g) => (
                  <div
                    key={g.id}
                    className="relative group rounded-xl overflow-hidden border border-[#E2E0D8] aspect-square bg-[#11131C]"
                  >
                    <img src={g.image_url} alt={g.caption} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => void handleDeleteGalleryPhoto(g.id)}
                      title="Remove gallery photo"
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/75 text-white hover:bg-[#C43232] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#575B70]">
                No custom event gallery photos added yet. Contestant portraits and the event cover banner are automatically included in the public Gallery tab.
              </p>
            )}
          </div>

          <div>
            <label className="block font-bold text-[#575B70] uppercase mb-1">Event Title *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Short Code *</label>
              <input
                type="text"
                required
                maxLength={16}
                value={publicCode}
                onChange={(e) => setPublicCode(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] font-mono text-sm text-[#11131C]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Competition Type</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              >
                <option value="ticketed_event">Ticket-Only Event (Movie Premiere / Show / Concert)</option>
                <option value="beauty_pageant">Beauty Pageant</option>
                <option value="award_show">Award Show</option>
                <option value="talent_show">Talent Show</option>
                <option value="campus_contest">Campus Contest</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">Venue / Location</label>
              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g. National Theatre, Accra"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#575B70] uppercase mb-1">
                Specific Event Date &amp; Time {eventType === "ticketed_event" ? "*" : "(For Show / Finale)"}
              </label>
              <input
                type="datetime-local"
                required={eventType === "ticketed_event"}
                value={eventDateLocal}
                onChange={(e) => setEventDateLocal(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#575B70] uppercase mb-1">
              Google Maps Pin Link or Coordinates (Optional — Exact Venue Map)
            </label>
            <input
              type="text"
              value={venueMapUrl}
              onChange={(e) => setVenueMapUrl(e.target.value)}
              placeholder="e.g. https://maps.google.com/?q=5.5543,-0.1974 or 5.5543, -0.1974"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
            <p className="text-[11px] text-[#575B70] mt-1">
              Paste a Google Maps share link or coordinates for an exact map pin. If left blank, TekVotes automatically maps the Venue / Location above.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-[#E2E0D8] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-bold text-[#11131C] inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#2E269E]" /> Voting Duration &amp; Schedule
              </span>
              <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-[#E2E0D8]">
                {(
                  [
                    { id: "tba", label: "TBA / Open-Ended" },
                    { id: "scheduled", label: "Scheduled Dates" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setDurationMode(mode.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      durationMode === mode.id
                        ? "bg-[#2E269E] text-white"
                        : "text-[#575B70] hover:text-[#11131C]"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {durationMode === "scheduled" ? (
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-[#575B70] uppercase mb-1">Voting Opens At</label>
                  <input
                    type="datetime-local"
                    value={opensLocal}
                    onChange={(e) => setOpensLocal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-xs text-[#11131C]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#575B70] uppercase mb-1">Voting Closes At</label>
                  <input
                    type="datetime-local"
                    value={closesLocal}
                    onChange={(e) => setClosesLocal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E0D8] text-xs text-[#11131C]"
                  />
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#575B70]">
                No fixed closing date (shown as <strong>Open / TBA</strong>). Voting remains open whenever activated until manually paused or ended.
              </p>
            )}
          </div>

          <div>
            <label className="block font-bold text-[#575B70] uppercase mb-1">Event Description / Overview</label>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the competition, rules, or schedule..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] border border-[#E2E0D8] text-sm text-[#11131C]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E0D8]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E2E0D8] text-xs font-bold text-[#575B70] hover:text-[#11131C] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading || uploadingTicketFlyer || uploadingGallery}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2E269E] text-white text-xs font-bold hover:bg-[#221B7A] disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>{saving ? "Saving..." : "Save Event Profile"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
