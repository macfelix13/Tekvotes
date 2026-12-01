export interface SavedFavouriteContestant {
  categoryEntryId: string;
  code: string;
  name: string;
  photoUrl: string | null;
  categoryName: string;
  eventName: string;
  eventSlug: string;
  savedAt: string;
}

const STORAGE_KEY = "tekvotes:favourites:v1";
const CHANGE_EVENT = "tekvotes:favourites-changed";

export function loadFavouriteContestants(): SavedFavouriteContestant[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedFavouriteContestant[]) : [];
  } catch {
    return [];
  }
}

export function saveFavouriteContestants(items: SavedFavouriteContestant[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function toggleFavouriteContestant(
  item: Omit<SavedFavouriteContestant, "savedAt">
): SavedFavouriteContestant[] {
  const existing = loadFavouriteContestants();
  const exists = existing.some((f) => f.categoryEntryId === item.categoryEntryId);
  const next = exists
    ? existing.filter((f) => f.categoryEntryId !== item.categoryEntryId)
    : [{ ...item, savedAt: new Date().toISOString() }, ...existing].slice(0, 60);
  saveFavouriteContestants(next);
  return next;
}

export function removeFavouriteContestant(categoryEntryId: string): SavedFavouriteContestant[] {
  const next = loadFavouriteContestants().filter((f) => f.categoryEntryId !== categoryEntryId);
  saveFavouriteContestants(next);
  return next;
}

export function subscribeFavouritesChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
