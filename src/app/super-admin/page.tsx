"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  DatabaseBackup,
  Loader2,
  LogOut,
  ShieldCheck,
} from "lucide-react";

interface PhotographerRow {
  id: string;
  email: string;
  name: string;
  studioName: string | null;
  plan: "FREE_TRIAL" | "PRO" | "STUDIO" | "UNLIMITED";
  planName: string;
  customPhotoLimit: number | null;
  effectivePhotoLimit: number | null;
  isActive: boolean;
  projectCount: number;
  photoCount: number;
}

interface OverviewData {
  metrics: {
    totalPhotographers: number;
    activePhotographers: number;
    totalProjects: number;
    totalPhotos: number;
    totalSelected: number;
  };
  photographers: PhotographerRow[];
}

export default function SuperAdminPage() {
  const router = useRouter();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/super-admin/overview");
      if (res.status === 401 || res.status === 403) {
        router.push("/login");
        return;
      }
      const json = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function updatePlan(
    userId: string,
    plan: "FREE_TRIAL" | "PRO" | "STUDIO" | "UNLIMITED"
  ) {
    await fetch(`/api/super-admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    await loadOverview();
  }

  async function toggleActive(userId: string, current: boolean) {
    await fetch(`/api/super-admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !current }),
    });
    await loadOverview();
  }

  async function triggerBackup() {
    setBackingUp(true);
    setBackupMsg(null);
    try {
      const res = await fetch("/api/super-admin/backup", { method: "POST" });
      const json = await res.json();
      if (res.ok && json.backup) {
        setBackupMsg(
          `Database backup created: ${json.backup.filename} (${Math.round(
            json.backup.size / 1024
          )} KB)`
        );
      }
    } finally {
      setBackingUp(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0A0C]">
        <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7]">
      <header className="border-b border-white/10 bg-[#0A0A0C]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-700 text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">
                WedSelect Super Admin
              </h1>
              <p className="text-xs text-zinc-400">
                Multi-Studio SaaS Management &amp; Plan Controls
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={triggerBackup}
              disabled={backingUp}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              {backingUp ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <DatabaseBackup className="h-3.5 w-3.5 text-orange-400" />
              )}
              <span className="hidden sm:inline">Backup DB</span>
            </button>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Studio
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
        {backupMsg && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
            {backupMsg}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-4">
          <div className="app-card rounded-3xl p-4">
            <p className="text-xs text-zinc-400">Studios</p>
            <p className="mt-1 text-2xl font-bold text-white">
              {data?.metrics.totalPhotographers ?? 0}
            </p>
          </div>
          <div className="app-card rounded-3xl p-4">
            <p className="text-xs text-zinc-400">Active Studios</p>
            <p className="mt-1 text-2xl font-bold text-white">
              {data?.metrics.activePhotographers ?? 0}
            </p>
          </div>
          <div className="app-card rounded-3xl p-4">
            <p className="text-xs text-zinc-400">Total Projects</p>
            <p className="mt-1 text-2xl font-bold text-white">
              {data?.metrics.totalProjects ?? 0}
            </p>
          </div>
          <div className="app-card rounded-3xl p-4">
            <p className="text-xs text-zinc-400">Total Photos</p>
            <p className="mt-1 text-2xl font-bold text-white">
              {data?.metrics.totalPhotos ?? 0}
            </p>
          </div>
          <div className="app-card col-span-2 rounded-3xl p-4 sm:col-span-1">
            <p className="text-xs text-zinc-400">Total Selected</p>
            <p className="mt-1 text-2xl font-bold text-orange-400">
              {data?.metrics.totalSelected ?? 0}
            </p>
          </div>
        </div>

        <div className="app-card-plain overflow-hidden rounded-3xl">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="text-lg font-bold text-white">
              Registered Photographer Studios
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/40 text-zinc-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Studio / Name</th>
                  <th className="px-5 py-3 font-medium">Email</th>
                  <th className="px-5 py-3 font-medium">Projects</th>
                  <th className="px-5 py-3 font-medium">Photos</th>
                  <th className="px-5 py-3 font-medium">Plan &amp; Limit</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data?.photographers.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-white">
                        {p.studioName || p.name}
                      </p>
                      <p className="text-[11px] text-zinc-500">{p.name}</p>
                    </td>
                    <td className="px-5 py-3.5 text-zinc-300">{p.email}</td>
                    <td className="px-5 py-3.5">{p.projectCount}</td>
                    <td className="px-5 py-3.5">{p.photoCount}</td>
                    <td className="px-5 py-3.5">
                      <select
                        value={p.plan}
                        onChange={(e) =>
                          void updatePlan(
                            p.id,
                            e.target.value as PhotographerRow["plan"]
                          )
                        }
                        className="rounded-xl border border-white/15 bg-[#141417] px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="FREE_TRIAL">
                          Free Trial (500/proj)
                        </option>
                        <option value="PRO">Pro (2,000/proj)</option>
                        <option value="STUDIO">Studio (5,000/proj)</option>
                        <option value="UNLIMITED">Unlimited</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => void toggleActive(p.id, p.isActive)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          p.isActive
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-red-500/15 text-red-300 border border-red-500/30"
                        }`}
                      >
                        {p.isActive ? "Active" : "Suspended"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
