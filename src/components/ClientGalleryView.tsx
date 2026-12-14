"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Grid,
  Heart,
  Loader2,
  LogOut,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface GalleryPhoto {
  id: string;
  photoNumber: number;
  originalFilename: string;
  width: number;
  height: number;
  isSelected: boolean;
  selectedAt: string | null;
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
  studioName: string;
}

interface GalleryResponse {
  project: GalleryProject;
  counts: {
    totalPhotos: number;
    selectedCount: number;
    remainingCount: number;
  };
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
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [tab, setTab] = useState<"all" | "selected">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const fetchGallery = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const qs = new URLSearchParams({
          tab,
          search,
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
    [tab, search, expectedSlug]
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

  async function toggleSelect(photo: GalleryPhoto) {
    setActionError(null);
    const optimisticNext = !photo.isSelected;

    setPhotos((prev) => {
      const updated = prev.map((p) =>
        p.id === photo.id ? { ...p, isSelected: optimisticNext } : p
      );
      if (tab === "selected" && !optimisticNext) {
        return updated.filter((p) => p.id !== photo.id);
      }
      return updated;
    });

    setCounts((c) => ({
      ...c,
      selectedCount: Math.max(0, c.selectedCount + (optimisticNext ? 1 : -1)),
      remainingCount: Math.max(
        0,
        c.remainingCount + (optimisticNext ? -1 : 1)
      ),
    }));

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
    } catch {
      setActionError("Network error saving selection");
      void fetchGallery(1, false);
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

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] pb-24 sm:pb-10">
      {/* Sticky Dark App Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0C]/90 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-3.5 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-white sm:text-2xl">
                {project?.brideName} &amp; {project?.groomName}
              </h1>
              <p className="truncate text-[11px] text-zinc-400 sm:text-xs">
                {project?.eventName} · {project?.weddingDate} ·{" "}
                {project?.studioName}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => setShowSummary(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/35 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-300"
              >
                <Heart className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
                {counts.selectedCount} / {counts.totalPhotos}
              </button>
              <button
                onClick={handleLogout}
                title="Sign Out"
                className="hidden rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-400 hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Desktop Tabs + Mobile/Desktop Search */}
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
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-5">
        {project?.deadlinePassed && (
          <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
            The selection deadline has passed. You can still view your gallery,
            or contact your photographer to extend selection access.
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
                ? "Tap Select on any photograph in All Photos to add it to your favorites."
                : "Try clearing your search filter."}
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
                    disabled={project?.deadlinePassed}
                    onClick={() => void toggleSelect(photo)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
                      photo.isSelected
                        ? "bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/25"
                        : "border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
                    } disabled:opacity-50`}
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
            onClick={() => setShowSummary(true)}
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <Sparkles className="h-5 w-5" />
            <span>Summary</span>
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
              disabled={project?.deadlinePassed}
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

      {/* Selection Summary Modal */}
      {showSummary && project && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="app-card w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-orange-400">
                <Sparkles className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Selection Summary
                </span>
              </div>
              <button
                onClick={() => setShowSummary(false)}
                className="rounded-xl p-1.5 text-zinc-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 className="mt-2 text-2xl font-bold text-white">
              {project.brideName} &amp; {project.groomName}
            </h2>
            <p className="text-xs text-zinc-400">
              {project.eventName} · {project.weddingDate}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5 rounded-2xl border border-white/10 bg-black/40 p-4 text-center">
              <div>
                <p className="text-[11px] text-zinc-400">Total</p>
                <p className="mt-1 text-xl font-bold text-white">
                  {counts.totalPhotos}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Selected</p>
                <p className="mt-1 text-xl font-bold text-orange-400">
                  {counts.selectedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Remaining</p>
                <p className="mt-1 text-xl font-bold text-white">
                  {counts.remainingCount}
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-zinc-400">
              Your selections are saved automatically in real time and synced
              with {project.studioName}.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => {
                  setTab("selected");
                  setShowSummary(false);
                }}
                className="rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-xs font-semibold text-white"
              >
                Review Selected Photos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
