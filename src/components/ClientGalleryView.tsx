"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Grid,
  Heart,
  Loader2,
  Lock,
  LogOut,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import InstallAppButton from "@/components/InstallAppButton";

interface GalleryPhoto {
  id: string;
  photoNumber: number;
  originalFilename: string;
  width: number;
  height: number;
  isSelected: boolean;
  selectedAt: string | null;
  eventId?: string | null;
}

interface CartItem {
  id: string;
  photoNumber: number;
  originalFilename: string;
  selectedAt: string | null;
}

interface WeddingEventItem {
  id: string;
  name: string;
  _count: { photos: number };
}

interface GalleryProject {
  id: string;
  brideName: string;
  groomName: string;
  weddingDate: string;
  eventName: string;
  clientId: string;
  gallerySlug: string;
  description: string | null;
  selectionDeadline: string | null;
  deadlinePassed: boolean;
  maxSelections: number | null;
  minSelections: number | null;
  allowUnselect: boolean;
  allowClientDownload: boolean;
  isLocked: boolean;
  submittedAt: string | null;
  submittedCount: number | null;
  studioName: string;
}

interface GalleryResponse {
  project: GalleryProject;
  counts: {
    totalPhotos: number;
    selectedCount: number;
    remainingCount: number;
  };
  events: WeddingEventItem[];
  cartItems: CartItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
  photos: GalleryPhoto[];
}

export default function ClientGalleryView({
  expectedSlug,
}: {
  expectedSlug: string;
}) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [authRequired, setAuthRequired] = useState(false);
  const [clientIdInput, setClientIdInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [project, setProject] = useState<GalleryProject | null>(null);
  const [counts, setCounts] = useState({
    totalPhotos: 0,
    selectedCount: 0,
    remainingCount: 0,
  });
  const [events, setEvents] = useState<WeddingEventItem[]>([]);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [tab, setTab] = useState<"all" | "selected">("all");
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cartBounceKey, setCartBounceKey] = useState(0);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  function showToastMessage(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }

  const fetchGallery = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const qs = new URLSearchParams({
          tab,
          search,
          eventId: selectedEventId,
          page: String(targetPage),
          limit: "60",
        });
        const res = await fetch(`/api/gallery?${qs.toString()}`);
        if (res.status === 401 || res.status === 403) {
          setAuthRequired(true);
          return;
        }
        const json = (await res.json()) as GalleryResponse;
        if (json.project.gallerySlug !== expectedSlug) {
          setAuthRequired(true);
          return;
        }
        setAuthRequired(false);
        setProject(json.project);
        setCounts(json.counts);
        setEvents(json.events || []);
        setCartItems(json.cartItems || []);
        setHasMore(json.pagination.hasMore);
        setPage(targetPage);
        setPhotos((prev) => (append ? [...prev, ...json.photos] : json.photos));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [tab, search, selectedEventId, expectedSlug]
  );

  useEffect(() => {
    void fetchGallery(1, false);
  }, [fetchGallery]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loadingMore || authRequired) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchGallery(page + 1, true);
        }
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, page, authRequired, fetchGallery]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIdx(null);
        setZoomed(false);
      } else if (e.key === "ArrowRight") {
        setZoomed(false);
        setLightboxIdx((i) =>
          i !== null && i < photos.length - 1 ? i + 1 : i
        );
      } else if (e.key === "ArrowLeft") {
        setZoomed(false);
        setLightboxIdx((i) => (i !== null && i > 0 ? i - 1 : i));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIdx, photos.length]);

  async function handleClientLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/client/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: clientIdInput,
          password: passwordInput,
          gallerySlug: expectedSlug,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLoginError(json.error || "Invalid credentials");
        return;
      }
      setAuthRequired(false);
      await fetchGallery(1, false);
    } catch {
      setLoginError("Network error. Please try again.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/client/logout", { method: "POST" });
    setAuthRequired(true);
    setProject(null);
    setPhotos([]);
    router.refresh();
  }

  async function toggleSelect(photo: {
    id: string;
    photoNumber: number;
    originalFilename: string;
    isSelected?: boolean;
  }) {
    setActionError(null);
    const currentlySelected = photo.isSelected ?? true;
    const optimisticNext = !currentlySelected;

    // Optimistic update
    setPhotos((prev) => {
      const updated = prev.map((p) =>
        p.id === photo.id ? { ...p, isSelected: optimisticNext } : p
      );
      if (tab === "selected" && !optimisticNext) {
        return updated.filter((p) => p.id !== photo.id);
      }
      return updated;
    });

    setCartItems((prev) => {
      if (optimisticNext) {
        if (prev.some((c) => c.id === photo.id)) return prev;
        return [
          ...prev,
          {
            id: photo.id,
            photoNumber: photo.photoNumber,
            originalFilename: photo.originalFilename,
            selectedAt: new Date().toISOString(),
          },
        ].sort((a, b) => a.photoNumber - b.photoNumber);
      }
      return prev.filter((c) => c.id !== photo.id);
    });

    setCounts((c) => ({
      ...c,
      selectedCount: Math.max(0, c.selectedCount + (optimisticNext ? 1 : -1)),
      remainingCount: Math.max(
        0,
        c.remainingCount + (optimisticNext ? -1 : 1)
      ),
    }));
    setCartBounceKey((k) => k + 1);

    try {
      const res = await fetch("/api/gallery/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photoId: photo.id,
          isSelected: optimisticNext,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Could not save selection");
        void fetchGallery(1, false);
        return;
      }
      setCounts({
        totalPhotos: json.totalPhotos,
        selectedCount: json.selectedCount,
        remainingCount: Math.max(0, json.totalPhotos - json.selectedCount),
      });
      showToastMessage(
        optimisticNext
          ? `Added #${String(photo.photoNumber).padStart(3, "0")} to your favourites`
          : `Removed #${String(photo.photoNumber).padStart(3, "0")} from your favourites`
      );
    } catch {
      setActionError("Network error saving selection");
      void fetchGallery(1, false);
    }
  }

  async function handleClearCart() {
    setActionError(null);
    try {
      const res = await fetch("/api/gallery/select", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Failed to clear cart");
        return;
      }
      setConfirmClear(false);
      showToastMessage("All selections cleared");
      await fetchGallery(1, false);
    } catch {
      setActionError("Network error clearing cart");
    }
  }

  async function handleSubmitFinalSelection() {
    setActionError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/gallery/submit", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Submission failed");
        return;
      }
      showToastMessage("Final selection submitted!");
      await fetchGallery(1, false);
    } catch {
      setActionError("Network error submitting selection");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !authRequired && !project) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0A0C]">
        <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
      </div>
    );
  }

  if (authRequired) {
    return (
      <div className="relative min-h-screen flex items-center justify-center overflow-x-hidden bg-[#0A0A0C] px-4 py-10 text-[#F5F5F7]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-orange-600/20 blur-[110px]"
        />
        <div className="app-card relative z-10 w-full max-w-md rounded-3xl p-7 shadow-2xl">
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-500 border border-orange-500/25">
              <Heart className="h-6 w-6 fill-orange-500/20" />
            </div>
            <h1 className="text-2xl font-bold text-white">
              Private Wedding Gallery
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Sign in with your Client ID &amp; Password to view and select your
              photographs
            </p>
          </div>

          {loginError && (
            <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {loginError}
            </div>
          )}

          <form onSubmit={handleClientLogin} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Client ID
              </label>
              <input
                type="text"
                required
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
                placeholder="e.g. PRIYA-RAHUL-2026"
                className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-sm uppercase text-white placeholder-zinc-500 outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Gallery Password
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
              />
            </div>
            <button
              type="submit"
              disabled={loggingIn}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-600/25 disabled:opacity-60"
            >
              {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
              Enter Private Gallery
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeLightboxPhoto =
    lightboxIdx !== null ? photos[lightboxIdx] ?? null : null;
  const maxAllowed = project?.maxSelections ?? null;
  const maxReached =
    maxAllowed !== null && counts.selectedCount >= maxAllowed;
  const remainingAllowed =
    maxAllowed !== null ? Math.max(0, maxAllowed - counts.selectedCount) : null;
  const selectionDisabled = Boolean(
    project?.deadlinePassed || project?.isLocked
  );

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] pb-24 sm:pb-10">
      {/* Slide-in Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -16 }}
            className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full border border-orange-500/40 bg-[#18181B]/95 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-orange-400" />
              {toast}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sticky Dark App Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0C]/90 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-3.5 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-bold tracking-tight text-white sm:text-2xl">
                  {project?.brideName} &amp; {project?.groomName}
                </h1>
                {project?.isLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-500/30">
                    <Lock className="h-3 w-3" />
                    Submitted
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-zinc-400 sm:text-xs">
                {project?.eventName} · {project?.weddingDate} ·{" "}
                {project?.studioName}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden sm:block">
                <InstallAppButton variant="header" />
              </div>
              <motion.button
                key={cartBounceKey}
                initial={prefersReducedMotion ? false : { scale: 0.92 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 450, damping: 20 }}
                onClick={() => setShowCart(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-orange-500/15 px-3.5 py-1.5 text-xs font-semibold text-orange-300 hover:bg-orange-500/25"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-orange-400" />
                <span>Selected</span>
                <span className="rounded-full bg-orange-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {counts.selectedCount}
                </span>
              </motion.button>
              <button
                onClick={handleLogout}
                title="Sign Out"
                className="hidden rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-400 hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Desktop Tabs + Search */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="hidden rounded-2xl border border-white/10 bg-[#141417] p-1 text-xs font-medium sm:inline-grid sm:grid-cols-2">
              <button
                onClick={() => setTab("all")}
                className={`rounded-xl px-4 py-1.5 transition ${
                  tab === "all"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                All Photos ({counts.totalPhotos})
              </button>
              <button
                onClick={() => setTab("selected")}
                className={`rounded-xl px-4 py-1.5 transition ${
                  tab === "selected"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Selected Photos ({counts.selectedCount})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search #number or filename..."
                className="w-full rounded-2xl border border-white/10 bg-[#141417] py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-orange-500"
              />
            </div>
          </div>

          {/* Event Filter Pills */}
          {events.length > 0 && (
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedEventId("")}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  selectedEventId === ""
                    ? "bg-orange-600 text-white"
                    : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                }`}
              >
                All Events
              </button>
              {events.map((ev) => (
                <button
                  key={ev.id}
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                    selectedEventId === ev.id
                      ? "bg-orange-600 text-white"
                      : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  {ev.name} ({ev._count.photos})
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-5">
        {project?.isLocked && (
          <div className="mb-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <strong>Your photo list has been sent</strong>
            {project.submittedAt &&
              ` on ${new Date(project.submittedAt).toLocaleString()}`}
            . ({project.submittedCount ?? counts.selectedCount} photos shared with{" "}
            {project.studioName}).
          </div>
        )}

        {project?.deadlinePassed && !project.isLocked && (
          <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
            Photo selection is now closed. Please message your photographer if
            you need more time.
          </div>
        )}

        {maxAllowed !== null && !project?.isLocked && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#141417] px-4 py-2.5 text-xs">
            <span>
              Selected:{" "}
              <strong className="text-orange-400">{counts.selectedCount}</strong>{" "}
              · Remaining:{" "}
              <strong className="text-white">{remainingAllowed}</strong> ·
              Allowed Maximum: <strong>{maxAllowed}</strong>
            </span>
            <div className="h-1.5 w-36 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-orange-500 transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((counts.selectedCount / maxAllowed) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {actionError && (
          <div className="mb-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
            {actionError}
          </div>
        )}

        {photos.length === 0 ? (
          <div className="app-card rounded-3xl py-16 text-center">
            <Heart className="mx-auto h-9 w-9 text-zinc-600" />
            <p className="mt-3 text-lg font-semibold text-white">
              {tab === "selected"
                ? "No photographs selected yet"
                : "No photographs found"}
            </p>
            <p className="mt-1 px-6 text-xs text-zinc-400">
              {tab === "selected"
                ? "Tap Select on any photograph in All Photos to add it to your Selection Cart."
                : "Try clearing your search or event filter."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {photos.map((photo, idx) => (
              <div
                key={photo.id}
                className={`group relative overflow-hidden rounded-2xl border bg-[#141417] transition ${
                  photo.isSelected
                    ? "border-orange-500 ring-2 ring-orange-500/25 shadow-lg shadow-orange-600/10"
                    : "border-white/10"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setLightboxIdx(idx);
                  }}
                  className="block aspect-[4/5] w-full overflow-hidden bg-zinc-900"
                >
                  <img
                    src={`/api/media/${photo.id}?variant=thumb`}
                    alt={`Photo #${photo.photoNumber}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                </button>

                <span className="absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur-xs">
                  #{String(photo.photoNumber).padStart(3, "0")}
                </span>

                <div className="p-2">
                  <button
                    type="button"
                    disabled={
                      selectionDisabled ||
                      (!photo.isSelected && maxReached) ||
                      (photo.isSelected && !project?.allowUnselect)
                    }
                    onClick={() => void toggleSelect(photo)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
                      photo.isSelected
                        ? "bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/25"
                        : "border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
                    } disabled:opacity-45`}
                  >
                    {photo.isSelected ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Selected
                      </>
                    ) : (
                      <>
                        <Heart className="h-3.5 w-3.5" />
                        Select
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div ref={sentinelRef} className="py-6 text-center">
          {loadingMore && (
            <span className="inline-flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
              Loading more photographs...
            </span>
          )}
        </div>
      </main>

      {/* Mobile Bottom App Navbar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#121215]/95 backdrop-blur-xl sm:hidden">
        <div className="grid grid-cols-4 py-2 text-[11px] font-medium">
          <button
            onClick={() => setTab("all")}
            className={`flex flex-col items-center gap-1 py-1 ${
              tab === "all" ? "text-orange-500" : "text-zinc-400"
            }`}
          >
            <Grid className="h-5 w-5" />
            <span>All ({counts.totalPhotos})</span>
          </button>
          <button
            onClick={() => setTab("selected")}
            className={`flex flex-col items-center gap-1 py-1 ${
              tab === "selected" ? "text-orange-500" : "text-zinc-400"
            }`}
          >
            <Heart
              className={`h-5 w-5 ${tab === "selected" ? "fill-orange-500" : ""}`}
            />
            <span>Selected ({counts.selectedCount})</span>
          </button>
          <button
            onClick={() => setShowCart(true)}
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <ShoppingBag className="h-5 w-5 text-orange-400" />
            <span>Cart</span>
          </button>
          <button
            onClick={handleLogout}
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <LogOut className="h-5 w-5" />
            <span>Sign Out</span>
          </button>
        </div>
      </nav>

      {/* Full-Screen Swipeable Dark Lightbox */}
      {activeLightboxPhoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const diff = touchStartX.current - endX;
            if (diff > 50 && lightboxIdx < photos.length - 1) {
              setZoomed(false);
              setLightboxIdx(lightboxIdx + 1);
            } else if (diff < -50 && lightboxIdx > 0) {
              setZoomed(false);
              setLightboxIdx(lightboxIdx - 1);
            }
            touchStartX.current = null;
          }}
        >
          <div className="flex items-center justify-between px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-white/10 px-2 py-1 font-mono font-semibold">
                #{String(activeLightboxPhoto.photoNumber).padStart(3, "0")}
              </span>
              <span className="hidden text-zinc-400 sm:inline">
                {activeLightboxPhoto.originalFilename}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setZoomed((z) => !z)}
                className="rounded-xl bg-white/10 p-2.5 hover:bg-white/20"
              >
                {zoomed ? (
                  <ZoomOut className="h-4 w-4" />
                ) : (
                  <ZoomIn className="h-4 w-4" />
                )}
              </button>
              <button
                onClick={() => {
                  setLightboxIdx(null);
                  setZoomed(false);
                }}
                className="rounded-xl bg-white/10 p-2.5 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="relative flex flex-1 items-center justify-center overflow-auto p-2 sm:p-6">
            {lightboxIdx > 0 && (
              <button
                onClick={() => {
                  setZoomed(false);
                  setLightboxIdx(lightboxIdx - 1);
                }}
                className="fixed left-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/70 p-2.5 text-white border border-white/15"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <img
              src={`/api/media/${activeLightboxPhoto.id}?variant=preview`}
              alt={activeLightboxPhoto.originalFilename}
              onClick={() => setZoomed((z) => !z)}
              className={`max-h-full max-w-full cursor-zoom-in rounded-xl object-contain transition-transform duration-200 ${
                zoomed ? "scale-150 cursor-zoom-out" : "scale-100"
              }`}
            />

            {lightboxIdx < photos.length - 1 && (
              <button
                onClick={() => {
                  setZoomed(false);
                  setLightboxIdx(lightboxIdx + 1);
                }}
                className="fixed right-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/70 p-2.5 text-white border border-white/15"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-center border-t border-white/10 bg-[#0A0A0C]/90 px-4 py-4">
            <button
              disabled={
                selectionDisabled ||
                (!activeLightboxPhoto.isSelected && maxReached) ||
                (activeLightboxPhoto.isSelected && !project?.allowUnselect)
              }
              onClick={() => void toggleSelect(activeLightboxPhoto)}
              className={`inline-flex items-center gap-2 rounded-full px-8 py-3 text-sm font-semibold transition ${
                activeLightboxPhoto.isSelected
                  ? "bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-600/30"
                  : "border border-white/20 bg-white/10 text-white hover:bg-white/20"
              } disabled:opacity-50`}
            >
              {activeLightboxPhoto.isSelected ? (
                <>
                  <Check className="h-4 w-4" />
                  Selected
                </>
              ) : (
                <>
                  <Heart className="h-4 w-4" />
                  Select Photograph
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Animated Selection Cart Drawer */}
      <AnimatePresence>
        {showCart && project && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
            onClick={() => setShowCart(false)}
          >
            <motion.aside
              initial={prefersReducedMotion ? false : { x: "100%" }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? undefined : { x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#121215] text-white shadow-2xl"
            >
              {/* Cart Header */}
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
                    <ShoppingBag className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">
                      My Favourites ({counts.selectedCount})
                    </h2>
                    <p className="text-[11px] text-zinc-400">
                      {project.brideName} &amp; {project.groomName}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCart(false)}
                  className="rounded-xl p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Cart Items */}
              <div className="flex-1 overflow-y-auto p-4">
                {cartItems.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <Heart className="h-10 w-10 text-zinc-600" />
                    <p className="mt-3 text-sm font-semibold text-zinc-300">
                      No photos selected yet
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Tap Select on the photos you love to add them here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {cartItems.map((item) => (
                        <motion.div
                          key={item.id}
                          layout={!prefersReducedMotion}
                          initial={
                            prefersReducedMotion
                              ? false
                              : { opacity: 0, y: 8 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            prefersReducedMotion
                              ? undefined
                              : { opacity: 0, x: 40 }
                          }
                          className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#18181B] p-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <img
                              src={`/api/media/${item.id}?variant=thumb`}
                              alt={item.originalFilename}
                              className="h-14 w-14 shrink-0 rounded-xl object-cover bg-zinc-900"
                            />
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-bold text-orange-400">
                                #{String(item.photoNumber).padStart(3, "0")}
                              </p>
                              <p className="truncate text-xs text-zinc-300">
                                {item.originalFilename}
                              </p>
                            </div>
                          </div>

                          {!selectionDisabled && project.allowUnselect && (
                            <button
                              onClick={() =>
                                void toggleSelect({
                                  ...item,
                                  isSelected: true,
                                })
                              }
                              title="Remove from cart"
                              className="rounded-xl p-2 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              {/* Cart Footer / Final Submission */}
              <div className="border-t border-white/10 bg-[#0A0A0C] p-4 space-y-3">
                {project.minSelections !== null &&
                  project.minSelections > 0 &&
                  !project.isLocked && (
                    <p className="text-[11px] text-zinc-400">
                      Minimum required: {project.minSelections} photos
                    </p>
                  )}

                {project.isLocked ? (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center text-xs text-emerald-300">
                    <Sparkles className="mx-auto mb-1 h-4 w-4" />
                    Final selection submitted ({counts.selectedCount} photos)
                  </div>
                ) : (
                  <>
                    <button
                      onClick={handleSubmitFinalSelection}
                      disabled={submitting || counts.selectedCount === 0}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-600/25 disabled:opacity-45"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Send My Selection ({counts.selectedCount})
                    </button>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => setShowCart(false)}
                        className="flex-1 rounded-full border border-white/15 py-2 text-xs font-medium text-zinc-300 hover:bg-white/5"
                      >
                        Back to Photos
                      </button>
                      {counts.selectedCount > 0 && project.allowUnselect && (
                        confirmClear ? (
                          <button
                            onClick={handleClearCart}
                            className="flex-1 rounded-full bg-red-600 py-2 text-xs font-semibold text-white"
                          >
                            Confirm Clear
                          </button>
                        ) : (
                          <button
                            onClick={() => setConfirmClear(true)}
                            className="flex-1 rounded-full border border-red-500/30 py-2 text-xs font-medium text-red-300 hover:bg-red-500/10"
                          >
                            Clear All
                          </button>
                        )
                      )}
                    </div>
                  </>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
