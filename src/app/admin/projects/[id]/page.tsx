"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Heart,
  Home,
  KeyRound,
  Loader2,
  Package,
  Power,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import BulkUploader from "@/components/BulkUploader";

interface PhotoRow {
  id: string;
  photoNumber: number;
  originalFilename: string;
  fileSize: number;
  width: number;
  height: number;
  isSelected: boolean;
  selectedAt: string | null;
}

interface UploadBatchRow {
  id: string;
  totalFiles: number;
  uploadedCount: number;
  duplicateCount: number;
  failedCount: number;
  status: string;
  createdAt: string;
}

interface ActivityRow {
  id: string;
  actorType: string;
  action: string;
  details: string;
  createdAt: string;
}

interface DownloadJobRow {
  id: string;
  type: string;
  status: string;
  totalFiles: number;
  processedFiles: number;
  zipSize: number | null;
  error: string | null;
  downloadUrl: string | null;
  createdAt: string;
}

interface WeddingEventRow {
  id: string;
  name: string;
  _count: { photos: number };
}

interface ProjectDetailData {
  project: {
    id: string;
    brideName: string;
    groomName: string;
    weddingDate: string;
    eventName: string;
    clientId: string;
    gallerySlug: string;
    contactEmail: string | null;
    contactPhone: string | null;
    description: string | null;
    status: "ACTIVE" | "INACTIVE";
    selectionDeadline: string | null;
    maxSelections: number | null;
    minSelections: number | null;
    allowUnselect: boolean;
    allowClientDownload: boolean;
    isLocked: boolean;
    submittedAt: string | null;
    submittedCount: number | null;
    lastClientActivityAt: string | null;
  };
  stats: {
    totalPhotos: number;
    selectedPhotos: number;
    remainingPhotos: number;
    selectionPercent: number;
    maxPhotosPerProject: number | null;
    planName: string;
    storageUsedBytes?: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  photos: PhotoRow[];
  events: WeddingEventRow[];
  uploadBatches: UploadBatchRow[];
  activities: ActivityRow[];
  downloadJobs: DownloadJobRow[];
}

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params.id;

  const [data, setData] = useState<ProjectDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "selected" | "unselected">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [copied, setCopied] = useState<string | null>(null);
  const [newPasswordBanner, setNewPasswordBanner] = useState<string | null>(
    null
  );
  const [deadlineInput, setDeadlineInput] = useState("");
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [zipLoading, setZipLoading] = useState(false);
  const [downloadJobs, setDownloadJobs] = useState<DownloadJobRow[]>([]);
  const [previewPhoto, setPreviewPhoto] = useState<PhotoRow | null>(null);
  const [newEventName, setNewEventName] = useState("");
  const [maxSelInput, setMaxSelInput] = useState("");
  const [minSelInput, setMinSelInput] = useState("");
  const [allowUnselectInput, setAllowUnselectInput] = useState(true);

  const loadProject = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        filter,
        search,
        page: String(page),
        limit: "60",
      });
      const [projRes, jobsRes] = await Promise.all([
        fetch(`/api/projects/${projectId}?${qs.toString()}`),
        fetch(`/api/projects/${projectId}/download-jobs`),
      ]);
      if (projRes.status === 401) {
        router.push("/login");
        return;
      }
      if (projRes.status === 404) {
        router.push("/admin");
        return;
      }
      const projJson = (await projRes.json()) as ProjectDetailData;
      setData(projJson);
      if (projJson.project.selectionDeadline) {
        setDeadlineInput(projJson.project.selectionDeadline.slice(0, 10));
      } else {
        setDeadlineInput("");
      }
      setMaxSelInput(
        projJson.project.maxSelections !== null
          ? String(projJson.project.maxSelections)
          : ""
      );
      setMinSelInput(
        projJson.project.minSelections !== null
          ? String(projJson.project.minSelections)
          : ""
      );
      setAllowUnselectInput(projJson.project.allowUnselect);

      if (jobsRes.ok) {
        const jobsJson = await jobsRes.json();
        setDownloadJobs(jobsJson.jobs || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [projectId, filter, search, page, router]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  // Live selection tracking poll (every 8s)
  useEffect(() => {
    const t = setInterval(() => {
      void loadProject();
    }, 8000);
    return () => clearInterval(t);
  }, [loadProject]);

  useEffect(() => {
    const hasActive = downloadJobs.some(
      (j) => j.status === "PENDING" || j.status === "PROCESSING"
    );
    if (!hasActive) return;

    const timer = setInterval(async () => {
      const res = await fetch(`/api/projects/${projectId}/download-jobs`);
      if (res.ok) {
        const json = await res.json();
        setDownloadJobs(json.jobs || []);
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [downloadJobs, projectId]);

  function copyValue(key: string, value: string) {
    navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1800);
  }

  async function toggleStatus() {
    if (!data) return;
    const nextStatus =
      data.project.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadProject();
  }

  async function saveDeadline() {
    await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        selectionDeadline: deadlineInput || null,
        maxSelections: maxSelInput ? Number(maxSelInput) : null,
        minSelections: minSelInput ? Number(minSelInput) : null,
        allowUnselect: allowUnselectInput,
      }),
    });
    await loadProject();
  }

  async function handleReopenSelection() {
    await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reopenSelection: true }),
    });
    await loadProject();
  }

  async function handleAddEvent(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    await fetch(`/api/projects/${projectId}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    setNewEventName("");
    await loadProject();
  }

  async function handleResetClientPassword() {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetClientPassword: true }),
    });
    const json = await res.json();
    if (res.ok && json.newClientPassword) {
      setNewPasswordBanner(json.newClientPassword);
    }
    await loadProject();
  }

  async function handleResetSelections() {
    setResetting(true);
    try {
      await fetch(`/api/projects/${projectId}/reset-selections`, {
        method: "POST",
      });
      setShowResetModal(false);
      await loadProject();
    } finally {
      setResetting(false);
    }
  }

  async function handleStartZip(type: "SELECTED_ZIP" | "ALL_ZIP") {
    setZipLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/download-jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      if (res.ok) {
        const jobsRes = await fetch(`/api/projects/${projectId}/download-jobs`);
        if (jobsRes.ok) {
          const j = await jobsRes.json();
          setDownloadJobs(j.jobs || []);
        }
      }
    } finally {
      setZipLoading(false);
    }
  }

  async function handleDownloadOriginal(photoId: string) {
    const res = await fetch(`/api/projects/${projectId}/photos/${photoId}`, {
      method: "POST",
    });
    if (res.ok) {
      const json = await res.json();
      if (json.downloadUrl) {
        window.open(json.downloadUrl, "_blank");
      }
    }
  }

  async function handleDeletePhoto(photoId: string) {
    await fetch(`/api/projects/${projectId}/photos/${photoId}`, {
      method: "DELETE",
    });
    if (previewPhoto?.id === photoId) setPreviewPhoto(null);
    await loadProject();
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0A0C]">
        <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
      </div>
    );
  }

  const { project, stats } = data;
  const galleryUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/gallery/${project.gallerySlug}`
      : `/gallery/${project.gallerySlug}`;

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] pb-24 sm:pb-10">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0C]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white sm:text-xl">
                  {project.brideName} &amp; {project.groomName}
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    project.status === "ACTIVE"
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      : "bg-white/5 text-zinc-400 border border-white/10"
                  }`}
                >
                  {project.status === "ACTIVE" ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                {project.eventName} · {project.weddingDate} ·{" "}
                <span className="font-mono text-orange-400">
                  {project.clientId}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => copyValue("gallery", galleryUrl)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              {copied === "gallery" ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy Link
            </button>
            <Link
              href={`/gallery/${project.gallerySlug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Gallery
            </Link>
            <button
              onClick={handleResetClientPassword}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Reset Password
            </button>
            <button
              onClick={toggleStatus}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ${
                project.status === "ACTIVE"
                  ? "border border-amber-500/30 bg-amber-500/15 text-amber-300"
                  : "bg-emerald-600 text-white"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {project.status === "ACTIVE" ? "Deactivate" : "Activate"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {newPasswordBanner && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            <div>
              <span className="font-semibold">New Client Password: </span>
              <code className="rounded-lg bg-black/50 px-2.5 py-0.5 font-mono font-bold text-white">
                {newPasswordBanner}
              </code>
              <span className="ml-2 text-xs text-emerald-300">
                (Client ID: {project.clientId})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => copyValue("newpw", newPasswordBanner)}
                className="rounded-xl border border-emerald-500/30 bg-black/40 px-3 py-1 text-xs font-medium text-white"
              >
                {copied === "newpw" ? "Copied" : "Copy"}
              </button>
              <button
                onClick={() => setNewPasswordBanner(null)}
                className="text-emerald-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Stats + Export Actions */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="app-card rounded-3xl p-5 lg:col-span-2">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-zinc-400">Total Uploaded</p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {stats.totalPhotos}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">Selected</p>
                <p className="mt-1 text-2xl font-bold text-orange-400">
                  {stats.selectedPhotos}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">Unselected</p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {stats.remainingPhotos}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">Selection Rate</p>
                <p className="mt-1 text-2xl font-bold text-amber-400">
                  {stats.selectionPercent}%
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-zinc-400">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-orange-400" />
                <span>Deadline:</span>
                <input
                  type="date"
                  value={deadlineInput}
                  onChange={(e) => setDeadlineInput(e.target.value)}
                  className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-1 text-xs text-white"
                />
                <span>Max:</span>
                <input
                  type="number"
                  min={1}
                  placeholder="∞"
                  value={maxSelInput}
                  onChange={(e) => setMaxSelInput(e.target.value)}
                  className="w-16 rounded-xl border border-white/10 bg-black/40 px-2 py-1 text-xs text-white"
                />
                <span>Min:</span>
                <input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={minSelInput}
                  onChange={(e) => setMinSelInput(e.target.value)}
                  className="w-16 rounded-xl border border-white/10 bg-black/40 px-2 py-1 text-xs text-white"
                />
                <label className="inline-flex items-center gap-1 text-zinc-300">
                  <input
                    type="checkbox"
                    checked={allowUnselectInput}
                    onChange={(e) => setAllowUnselectInput(e.target.checked)}
                  />
                  Allow unselect
                </label>
                <button
                  onClick={saveDeadline}
                  className="rounded-xl bg-orange-600 px-3 py-1 text-xs font-semibold text-white hover:bg-orange-500"
                >
                  Save Rules
                </button>
              </div>
              <div className="flex items-center gap-2">
                {project.isLocked && (
                  <button
                    onClick={handleReopenSelection}
                    className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300"
                  >
                    Submitted ({project.submittedCount ?? stats.selectedPhotos}) · Reopen
                  </button>
                )}
                <span>
                  Last Activity:{" "}
                  <span className="font-medium text-zinc-200">
                    {project.lastClientActivityAt
                      ? new Date(project.lastClientActivityAt).toLocaleString()
                      : "Not opened yet"}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Export & Actions */}
          <div className="app-card rounded-3xl p-5 flex flex-col justify-between gap-2.5">
            <h2 className="text-base font-bold text-white">
              Export &amp; Delivery
            </h2>
            <button
              onClick={() => handleStartZip("SELECTED_ZIP")}
              disabled={zipLoading || stats.selectedPhotos === 0}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-orange-600/20 disabled:opacity-45"
            >
              {zipLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Package className="h-4 w-4" />
              )}
              Download Selected ZIP ({stats.selectedPhotos})
            </button>

            <div className="grid grid-cols-3 gap-2">
              <a
                href={`/api/projects/${projectId}/export?type=report`}
                className="flex items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/5 px-2 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                CSV
              </a>
              <a
                href={`/api/projects/${projectId}/export?type=print`}
                target="_blank"
                className="flex items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/5 px-2 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
              >
                <FileText className="h-3.5 w-3.5" />
                PDF
              </a>
              <a
                href={`/api/projects/${projectId}/export?type=filenames`}
                className="flex items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/5 px-2 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
              >
                <FileText className="h-3.5 w-3.5" />
                TXT
              </a>
            </div>

            <button
              onClick={() => setShowResetModal(true)}
              disabled={stats.selectedPhotos === 0}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset All Selections
            </button>
          </div>
        </div>

        {/* ZIP Jobs */}
        {downloadJobs.length > 0 && (
          <div className="app-card-plain rounded-3xl p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              ZIP Archive Downloads
            </h3>
            <div className="mt-2.5 space-y-2">
              {downloadJobs.slice(0, 4).map((job) => (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/5 bg-black/40 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-medium text-white">
                      {job.type === "SELECTED_ZIP"
                        ? "Selected Photos Archive"
                        : "All Photos Archive"}
                    </span>
                    <span className="ml-2 text-zinc-400">
                      ({job.totalFiles} files)
                    </span>
                    {job.zipSize && (
                      <span className="ml-2 text-zinc-500">
                        · {(job.zipSize / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    )}
                  </div>
                  <div>
                    {(job.status === "PENDING" ||
                      job.status === "PROCESSING") && (
                      <span className="inline-flex items-center gap-1.5 text-orange-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Packaging ZIP...
                      </span>
                    )}
                    {job.status === "COMPLETED" && job.downloadUrl && (
                      <a
                        href={job.downloadUrl}
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download ZIP
                      </a>
                    )}
                    {job.status === "FAILED" && (
                      <span className="text-red-400">Failed: {job.error}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Wedding Events Manager */}
        <div className="app-card-plain rounded-3xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Wedding Events</h3>
              <p className="text-[11px] text-zinc-400">
                Organize uploads by ceremony (Haldi, Mehndi, Wedding, Reception)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {["Haldi", "Mehndi", "Engagement", "Wedding", "Reception", "Pre-Wedding"].map(
                (preset) => (
                  <button
                    key={preset}
                    onClick={() => void handleAddEvent(preset)}
                    className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-orange-600 hover:text-white"
                  >
                    + {preset}
                  </button>
                )
              )}
              <input
                type="text"
                value={newEventName}
                onChange={(e) => setNewEventName(e.target.value)}
                placeholder="Custom event..."
                className="w-28 rounded-xl border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-white outline-none"
              />
              <button
                onClick={() => void handleAddEvent(newEventName)}
                className="rounded-xl bg-orange-600 px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                Add
              </button>
            </div>
          </div>
          {data.events && data.events.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {data.events.map((ev) => (
                <span
                  key={ev.id}
                  className="rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-xs text-orange-300"
                >
                  {ev.name} ({ev._count.photos})
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Bulk Uploader */}
        <BulkUploader
          projectId={projectId}
          currentCount={stats.totalPhotos}
          maxLimit={stats.maxPhotosPerProject}
          planName={stats.planName}
          events={data.events}
          onUploadComplete={() => void loadProject()}
        />

        {/* Photos Grid */}
        <div className="app-card-plain rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-black/40 p-1 text-xs font-medium">
              <button
                onClick={() => {
                  setFilter("all");
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filter === "all"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                All ({stats.totalPhotos})
              </button>
              <button
                onClick={() => {
                  setFilter("selected");
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filter === "selected"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Selected ({stats.selectedPhotos})
              </button>
              <button
                onClick={() => {
                  setFilter("unselected");
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 transition ${
                  filter === "unselected"
                    ? "bg-orange-600 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Unselected ({stats.remainingPhotos})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search filename or #number..."
                className="w-full rounded-2xl border border-white/10 bg-black/40 py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-orange-500"
              />
            </div>
          </div>

          {data.photos.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              No photographs in this view yet.
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {data.photos.map((photo) => (
                  <div
                    key={photo.id}
                    className={`group relative overflow-hidden rounded-2xl border bg-[#0A0A0C] transition ${
                      photo.isSelected
                        ? "border-orange-500 ring-2 ring-orange-500/25"
                        : "border-white/10"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto(photo)}
                      className="block aspect-square w-full overflow-hidden bg-zinc-900"
                    >
                      <img
                        src={`/api/media/${photo.id}?variant=thumb`}
                        alt={photo.originalFilename}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </button>

                    <div className="absolute left-2 top-2 rounded-lg bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                      #{String(photo.photoNumber).padStart(3, "0")}
                    </div>

                    {photo.isSelected && (
                      <div className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-white shadow-md">
                        <Heart className="h-3.5 w-3.5 fill-current" />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-1 bg-[#141417] px-2.5 py-2 text-[11px]">
                      <span
                        className="truncate text-zinc-300"
                        title={photo.originalFilename}
                      >
                        {photo.originalFilename}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          onClick={() => handleDownloadOriginal(photo.id)}
                          title="Download Original"
                          className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeletePhoto(photo.id)}
                          title="Delete Photo"
                          className="rounded-lg p-1 text-zinc-500 hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {data.pagination.totalPages > 1 && (
                <div className="mt-5 flex items-center justify-center gap-2 text-xs">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-white/10 px-3 py-1.5 text-zinc-300 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-zinc-400">
                    Page {data.pagination.page} of {data.pagination.totalPages}
                  </span>
                  <button
                    disabled={page >= data.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-xl border border-white/10 px-3 py-1.5 text-zinc-300 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Upload History & Activity */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="app-card-plain rounded-3xl p-5">
            <h3 className="text-base font-bold text-white">Upload History</h3>
            {data.uploadBatches.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">No uploads yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/5 text-xs">
                {data.uploadBatches.map((b) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <span className="font-medium text-zinc-200">
                        {b.uploadedCount} uploaded
                      </span>
                      {b.duplicateCount > 0 && (
                        <span className="ml-2 text-amber-400">
                          · {b.duplicateCount} duplicates
                        </span>
                      )}
                      {b.failedCount > 0 && (
                        <span className="ml-2 text-red-400">
                          · {b.failedCount} failed
                        </span>
                      )}
                    </div>
                    <span className="text-zinc-500">
                      {new Date(b.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="app-card-plain rounded-3xl p-5">
            <h3 className="text-base font-bold text-white">
              Client &amp; Studio Activity
            </h3>
            {data.activities.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">No activity yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/5 text-xs">
                {data.activities.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <p className="font-medium text-zinc-200">{a.details}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {a.actorType} · {new Date(a.createdAt).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navbar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#121215]/95 backdrop-blur-xl sm:hidden">
        <div className="grid grid-cols-3 py-2 text-[11px] font-medium">
          <Link
            href="/admin"
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <Home className="h-5 w-5" />
            <span>Studio</span>
          </Link>
          <button
            onClick={() => setFilter("selected")}
            className={`flex flex-col items-center gap-1 py-1 ${
              filter === "selected" ? "text-orange-500" : "text-zinc-400"
            }`}
          >
            <Heart className="h-5 w-5" />
            <span>Selected ({stats.selectedPhotos})</span>
          </button>
          <Link
            href={`/gallery/${project.gallerySlug}`}
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <ExternalLink className="h-5 w-5" />
            <span>Client View</span>
          </Link>
        </div>
      </nav>

      {/* Lightbox Preview */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="relative max-h-[92vh] max-w-5xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setPreviewPhoto(null)}
              className="absolute -top-10 right-0 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={`/api/media/${previewPhoto.id}?variant=preview`}
              alt={previewPhoto.originalFilename}
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
            <div className="mt-3 flex items-center justify-between text-xs text-zinc-300">
              <span>
                #{String(previewPhoto.photoNumber).padStart(3, "0")} ·{" "}
                {previewPhoto.originalFilename}
              </span>
              <button
                onClick={() => handleDownloadOriginal(previewPhoto.id)}
                className="inline-flex items-center gap-1.5 rounded-full bg-orange-600 px-4 py-1.5 font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Download Original
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="app-card w-full max-w-sm rounded-3xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">
              Reset All Selections?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              This will unselect all {stats.selectedPhotos} selected photographs
              for {project.brideName} &amp; {project.groomName}. Original
              photographs will not be deleted.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowResetModal(false)}
                className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-zinc-300"
              >
                Cancel
              </button>
              <button
                onClick={handleResetSelections}
                disabled={resetting}
                className="rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {resetting ? "Resetting..." : "Confirm Reset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
