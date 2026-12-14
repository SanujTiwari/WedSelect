"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FolderUp,
  ImagePlus,
  RefreshCw,
  UploadCloud,
  XCircle,
} from "lucide-react";

interface QueueItem {
  id: string;
  file: File;
  filename: string;
  size: number;
  status: "queued" | "uploading" | "uploaded" | "duplicate" | "failed" | "cancelled";
  progress: number;
  message?: string;
}

interface BulkUploaderProps {
  projectId: string;
  currentCount: number;
  maxLimit: number | null;
  planName: string;
  events?: Array<{ id: string; name: string }>;
  onUploadComplete: () => void;
}

const VALID_EXT = /\.(jpe?g|png|webp)$/i;
const CONCURRENCY = 4;

export default function BulkUploader({
  projectId,
  currentCount,
  maxLimit,
  planName,
  events = [],
  onUploadComplete,
}: BulkUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const cancelFlagRef = useRef(false);
  const activeControllersRef = useRef<Set<XMLHttpRequest>>(new Set());

  const [isDragging, setIsDragging] = useState(false);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [showFileList, setShowFileList] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState("");

  const remainingCapacity =
    maxLimit !== null ? Math.max(0, maxLimit - currentCount) : null;
  const isAtLimit = remainingCapacity !== null && remainingCapacity <= 0;

  function enqueueFiles(fileList: FileList | File[]) {
    setLimitError(null);
    const validFiles = Array.from(fileList).filter((f) =>
      VALID_EXT.test(f.name)
    );
    if (validFiles.length === 0) {
      setLimitError(
        "No supported image files found. Supported formats: JPG, JPEG, PNG, WebP."
      );
      return;
    }

    const newItems: QueueItem[] = validFiles.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      file,
      filename: file.name,
      size: file.size,
      status: "queued",
      progress: 0,
    }));

    setItems((prev) => [...prev, ...newItems]);
    void processQueue(newItems);
  }

  async function processQueue(targetItems: QueueItem[]) {
    if (targetItems.length === 0) return;
    cancelFlagRef.current = false;
    setIsUploading(true);

    let batchId: string | null = null;
    try {
      const batchRes = await fetch(
        `/api/projects/${projectId}/upload-batches`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ totalFiles: targetItems.length }),
        }
      );
      if (batchRes.ok) {
        const batchJson = await batchRes.json();
        batchId = batchJson.batch?.id || null;
      }
    } catch {
      // Non-fatal
    }

    let signInfo: {
      mode: "cloudinary" | "local";
      cloudName?: string;
      apiKey?: string;
      folder?: string;
      timestamp?: number;
      signature?: string;
    } = { mode: "local" };

    try {
      const signRes = await fetch(`/api/projects/${projectId}/upload-sign`, {
        method: "POST",
      });
      if (signRes.ok) {
        signInfo = await signRes.json();
      } else if (signRes.status === 403) {
        const errJson = await signRes.json().catch(() => ({}));
        setLimitError(errJson.error || "Upload limit reached");
        setIsUploading(false);
        return;
      }
    } catch {
      // fallback to local
    }

    let cursor = 0;
    let limitHit = false;

    const updateItem = (id: string, patch: Partial<QueueItem>) => {
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
      );
    };

    const computeBrowserSha256 = async (file: File): Promise<string> => {
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    };

    const uploadOne = (item: QueueItem) =>
      new Promise<void>(async (resolve) => {
        if (cancelFlagRef.current || limitHit) {
          updateItem(item.id, { status: "cancelled" });
          resolve();
          return;
        }

        updateItem(item.id, { status: "uploading", progress: 5 });

        if (signInfo.mode === "cloudinary" && signInfo.cloudName) {
          try {
            const sha256 = await computeBrowserSha256(item.file);
            const cloudFd = new FormData();
            cloudFd.append("file", item.file);
            cloudFd.append("api_key", signInfo.apiKey || "");
            cloudFd.append("timestamp", String(signInfo.timestamp || 0));
            cloudFd.append("folder", signInfo.folder || "");
            cloudFd.append("signature", signInfo.signature || "");

            const cloudData = await new Promise<{
              secure_url?: string;
              width?: number;
              height?: number;
              error?: { message?: string };
            }>((resCloud, rejCloud) => {
              const xhr = new XMLHttpRequest();
              activeControllersRef.current.add(xhr);
              xhr.upload.onprogress = (ev) => {
                if (ev.lengthComputable) {
                  const pct = Math.min(
                    90,
                    Math.round((ev.loaded / ev.total) * 90)
                  );
                  updateItem(item.id, { progress: pct });
                }
              };
              xhr.onload = () => {
                activeControllersRef.current.delete(xhr);
                try {
                  resCloud(JSON.parse(xhr.responseText || "{}"));
                } catch {
                  rejCloud(new Error("Invalid Cloudinary response"));
                }
              };
              xhr.onerror = () => {
                activeControllersRef.current.delete(xhr);
                rejCloud(new Error("Network error uploading to Cloudinary"));
              };
              xhr.onabort = () => {
                activeControllersRef.current.delete(xhr);
                rejCloud(new Error("Cancelled"));
              };
              xhr.open(
                "POST",
                `https://api.cloudinary.com/v1_1/${signInfo.cloudName}/image/upload`
              );
              xhr.send(cloudFd);
            });

            if (!cloudData.secure_url) {
              updateItem(item.id, {
                status: "failed",
                progress: 0,
                message:
                  cloudData.error?.message || "Cloudinary upload rejected",
              });
              resolve();
              return;
            }

            const regRes = await fetch(
              `/api/projects/${projectId}/photos/register`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  secureUrl: cloudData.secure_url,
                  originalFilename: item.filename,
                  mimeType: item.file.type || "image/jpeg",
                  fileSize: item.size,
                  sha256,
                  width: cloudData.width ?? 0,
                  height: cloudData.height ?? 0,
                  batchId,
                  eventId: selectedEventId || null,
                }),
              }
            );
            const regJson = await regRes.json();
            if (regRes.ok) {
              updateItem(item.id, {
                status:
                  regJson.status === "duplicate" ? "duplicate" : "uploaded",
                progress: 100,
                message: regJson.message,
              });
            } else {
              if (regJson.code === "LIMIT_REACHED") {
                limitHit = true;
                setLimitError(regJson.error);
              }
              updateItem(item.id, {
                status: "failed",
                progress: 0,
                message: regJson.error || "Failed to save photo",
              });
            }
          } catch (err) {
            updateItem(item.id, {
              status:
                err instanceof Error && err.message === "Cancelled"
                  ? "cancelled"
                  : "failed",
              progress: 0,
              message: err instanceof Error ? err.message : "Upload failed",
            });
          }
          resolve();
          return;
        }

        const xhr = new XMLHttpRequest();
        activeControllersRef.current.add(xhr);

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const pct = Math.min(95, Math.round((ev.loaded / ev.total) * 100));
            updateItem(item.id, { progress: pct });
          }
        };

        xhr.onload = () => {
          activeControllersRef.current.delete(xhr);
          try {
            const res = JSON.parse(xhr.responseText || "{}");
            if (xhr.status >= 200 && xhr.status < 300) {
              if (res.status === "duplicate") {
                updateItem(item.id, {
                  status: "duplicate",
                  progress: 100,
                  message: res.message || "Duplicate skipped",
                });
              } else {
                updateItem(item.id, {
                  status: "uploaded",
                  progress: 100,
                });
              }
            } else {
              if (res.code === "LIMIT_REACHED") {
                limitHit = true;
                setLimitError(res.error);
              }
              updateItem(item.id, {
                status: "failed",
                progress: 0,
                message: res.error || `Error ${xhr.status}`,
              });
            }
          } catch {
            updateItem(item.id, {
              status: "failed",
              progress: 0,
              message: "Invalid server response",
            });
          }
          resolve();
        };

        xhr.onerror = () => {
          activeControllersRef.current.delete(xhr);
          updateItem(item.id, {
            status: "failed",
            progress: 0,
            message: "Network error",
          });
          resolve();
        };

        xhr.onabort = () => {
          activeControllersRef.current.delete(xhr);
          updateItem(item.id, {
            status: "cancelled",
            progress: 0,
            message: "Cancelled",
          });
          resolve();
        };

        const formData = new FormData();
        formData.append("file", item.file);
        if (batchId) formData.append("batchId", batchId);
        if (selectedEventId) formData.append("eventId", selectedEventId);

        xhr.open("POST", `/api/projects/${projectId}/photos`);
        xhr.send(formData);
      });

    const worker = async () => {
      while (cursor < targetItems.length && !cancelFlagRef.current && !limitHit) {
        const idx = cursor++;
        const item = targetItems[idx];
        if (item) {
          await uploadOne(item);
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, targetItems.length) }, () =>
        worker()
      )
    );

    if (batchId) {
      await fetch(`/api/projects/${projectId}/upload-batches`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId,
          status: cancelFlagRef.current ? "CANCELLED" : "COMPLETED",
        }),
      }).catch(() => {});
    }

    setIsUploading(false);
    onUploadComplete();
  }

  function handleCancel() {
    cancelFlagRef.current = true;
    for (const xhr of activeControllersRef.current) {
      xhr.abort();
    }
    activeControllersRef.current.clear();
    setItems((prev) =>
      prev.map((it) =>
        it.status === "queued" || it.status === "uploading"
          ? { ...it, status: "cancelled", progress: 0 }
          : it
      )
    );
    setIsUploading(false);
  }

  function handleRetryFailed() {
    const failed = items.filter(
      (it) => it.status === "failed" || it.status === "cancelled"
    );
    if (failed.length === 0) return;
    setLimitError(null);
    const resetIds = new Set(failed.map((f) => f.id));
    setItems((prev) =>
      prev.map((it) =>
        resetIds.has(it.id)
          ? { ...it, status: "queued", progress: 0, message: undefined }
          : it
      )
    );
    void processQueue(failed);
  }

  const total = items.length;
  const uploadedCount = items.filter((i) => i.status === "uploaded").length;
  const duplicateCount = items.filter((i) => i.status === "duplicate").length;
  const failedCount = items.filter((i) => i.status === "failed").length;
  const doneCount = uploadedCount + duplicateCount + failedCount;
  const overallPct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="app-card rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Bulk Photo Upload</h2>
          <p className="text-xs text-zinc-400">
            Supports JPG, PNG &amp; WebP · Original photos stay safe and unchanged
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {events.length > 0 && (
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="rounded-xl border border-white/15 bg-black/50 px-3 py-1.5 text-xs text-white outline-none focus:border-orange-500"
            >
              <option value="">All / Unassigned Event</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  Event: {ev.name}
                </option>
              ))}
            </select>
          )}
          {maxLimit !== null && (
            <div className="rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-xs">
              <span className="text-zinc-400">{planName}: </span>
              <span
                className={`font-semibold ${
                  isAtLimit ? "text-red-400" : "text-orange-400"
                }`}
              >
                {currentCount} / {maxLimit}
              </span>
              <span className="text-zinc-500"> ({remainingCapacity} left)</span>
            </div>
          )}
        </div>
      </div>

      {limitError && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{limitError}</span>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isAtLimit) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!isAtLimit && e.dataTransfer.files?.length) {
            enqueueFiles(e.dataTransfer.files);
          }
        }}
        className={`mt-4 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition ${
          isAtLimit
            ? "border-white/10 bg-black/20 opacity-60"
            : isDragging
            ? "border-orange-500 bg-orange-500/10"
            : "border-white/15 bg-black/30 hover:border-orange-500/40"
        }`}
      >
        <UploadCloud className="h-9 w-9 text-orange-500" />
        <p className="mt-2 text-sm font-semibold text-white">
          {isAtLimit
            ? "Project upload limit reached"
            : "Drag & drop 500–2,000+ wedding photos here"}
        </p>
        <p className="mt-0.5 text-xs text-zinc-400">
          Upload hundreds of photos together — no need to resize them first
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={isAtLimit}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-orange-600/25 disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" />
            Select Photos
          </button>

          <button
            type="button"
            disabled={isAtLimit}
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50"
          >
            <FolderUp className="h-4 w-4" />
            Select Folder
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) enqueueFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) enqueueFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {total > 0 && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-white">
                Progress: {doneCount} / {total} ({overallPct}%)
              </span>
              <span className="text-emerald-400">
                {uploadedCount} uploaded
              </span>
              {duplicateCount > 0 && (
                <span className="text-amber-400">
                  {duplicateCount} duplicates skipped
                </span>
              )}
              {failedCount > 0 && (
                <span className="text-red-400">{failedCount} failed</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isUploading && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-300"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel
                </button>
              )}
              {!isUploading && failedCount > 0 && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Failed
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFileList((s) => !s)}
                className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-300"
              >
                {showFileList ? "Hide Files" : "Show Files"}
              </button>
              {!isUploading && (
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="rounded-xl px-2 py-1 text-xs text-zinc-400 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-300"
              style={{ width: `${overallPct}%` }}
            />
          </div>

          {showFileList && (
            <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {items.slice(0, 200).map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#141417] px-3 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-zinc-200">
                    {it.filename}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    {it.status === "uploading" && (
                      <span className="text-orange-400">{it.progress}%</span>
                    )}
                    {it.status === "uploaded" && (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Done
                      </span>
                    )}
                    {it.status === "duplicate" && (
                      <span className="text-amber-400">Duplicate</span>
                    )}
                    {it.status === "failed" && (
                      <span className="text-red-400" title={it.message}>
                        Failed
                      </span>
                    )}
                    {it.status === "queued" && (
                      <span className="text-zinc-500">Queued</span>
                    )}
                    {it.status === "cancelled" && (
                      <span className="text-zinc-500">Cancelled</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
