"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Camera,
  Check,
  Clock,
  Copy,
  FolderPlus,
  Heart,
  Home,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Plus,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

interface ProjectItem {
  id: string;
  brideName: string;
  groomName: string;
  weddingDate: string;
  eventName: string;
  clientId: string;
  gallerySlug: string;
  status: string;
  selectionDeadline: string | null;
  lastClientActivityAt: string | null;
  totalPhotos: number;
  selectedPhotos: number;
  remainingPhotos: number;
  selectionPercent: number;
}

interface ActivityItem {
  id: string;
  actorType: string;
  action: string;
  details: string;
  createdAt: string;
  project?: {
    brideName: string;
    groomName: string;
    clientId: string;
  } | null;
}

interface DashboardData {
  projects: ProjectItem[];
  summary: {
    totalProjects: number;
    totalPhotos: number;
    totalSelected: number;
    pendingSelections: number;
    activeClients: number;
  };
  plan: {
    id: string;
    name: string;
    maxPhotosPerProject: number | null;
  };
  recentActivity: ActivityItem[];
}

interface UserProfile {
  id: string;
  name: string;
  studioName: string | null;
  phone: string | null;
  email: string;
  role: string;
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState<"overview" | "notifications" | "settings">("overview");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [profileForm, setProfileForm] = useState({ name: "", studioName: "", phone: "" });
  const [profileSaved, setProfileSaved] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [form, setForm] = useState({
    brideName: "",
    groomName: "",
    weddingDate: "",
    eventName: "Wedding Ceremony & Reception",
    clientId: "",
    clientPassword: "",
    contactEmail: "",
    contactPhone: "",
    description: "",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
    selectionDeadline: "",
  });

  const [createdCreds, setCreatedCreds] = useState<{
    projectId: string;
    brideName: string;
    groomName: string;
    clientId: string;
    clientPassword: string;
    gallerySlug: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [meRes, projRes, notifRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/projects"),
        fetch("/api/notifications"),
      ]);
      if (meRes.status === 401 || projRes.status === 401) {
        router.push("/login");
        return;
      }
      const meJson = await meRes.json();
      const projJson = await projRes.json();
      setUser(meJson.user);
      if (meJson.user) {
        setProfileForm({
          name: meJson.user.name || "",
          studioName: meJson.user.studioName || "",
          phone: meJson.user.phone || "",
        });
      }
      setData(projJson);
      if (notifRes.ok) {
        const nj = await notifRes.json();
        setNotifications(nj.notifications || []);
        setUnreadCount(nj.unreadCount || 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaved(null);
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileForm),
    });
    if (res.ok) {
      setProfileSaved("Studio profile updated.");
      await loadDashboard();
    }
  }

  async function handleMarkAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    await loadDashboard();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          clientId: form.clientId.trim() || undefined,
          clientPassword: form.clientPassword.trim() || undefined,
          selectionDeadline: form.selectionDeadline || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCreateError(json.error || "Failed to create project");
        return;
      }
      setShowCreate(false);
      setCreatedCreds({
        projectId: json.project.id,
        brideName: json.project.brideName,
        groomName: json.project.groomName,
        clientId: json.credentials.clientId,
        clientPassword: json.credentials.clientPassword,
        gallerySlug: json.credentials.gallerySlug,
      });
      setForm({
        brideName: "",
        groomName: "",
        weddingDate: "",
        eventName: "Wedding Ceremony & Reception",
        clientId: "",
        clientPassword: "",
        contactEmail: "",
        contactPhone: "",
        description: "",
        status: "ACTIVE",
        selectionDeadline: "",
      });
      await loadDashboard();
    } catch {
      setCreateError("Network error while creating project");
    } finally {
      setCreating(false);
    }
  }

  function copyText(label: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0A0C]">
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin text-orange-500" />
          Loading studio dashboard...
        </div>
      </div>
    );
  }

  const summary = data?.summary;
  const plan = data?.plan;

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] pb-24 sm:pb-10">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0C]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-700 text-white shadow-md shadow-orange-600/20"
            >
              <Camera className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                  Hi {user?.name?.split(" ")[0] || "Studio"}
                </span>
                {plan && (
                  <span className="hidden rounded-full border border-orange-500/30 bg-orange-500/10 px-2.5 py-0.5 text-[11px] font-medium text-orange-300 sm:inline-block">
                    {plan.name} ·{" "}
                    {plan.maxPhotosPerProject
                      ? `${plan.maxPhotosPerProject} photos/project`
                      : "Unlimited"}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400">
                {user?.studioName || user?.email} ·{" "}
                {summary?.pendingSelections ?? 0} pending selections
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              onClick={() => setActiveNav("notifications")}
              className="relative hidden rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/10 sm:inline-flex"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-orange-600 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveNav(activeNav === "settings" ? "overview" : "settings")}
              className="hidden rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/10 sm:inline-flex"
              title="Studio Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
            {user?.role === "SUPER_ADMIN" && (
              <Link
                href="/super-admin"
                className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 sm:inline-flex"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-orange-400" />
                Super Admin
              </Link>
            )}
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-orange-600/25 hover:from-orange-400 hover:to-orange-500"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Wedding Project</span>
              <span className="sm:hidden">New</span>
            </button>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="hidden rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10 sm:inline-flex items-center gap-1.5"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Desktop Navigation Pills */}
        <div className="mb-6 hidden items-center gap-2 sm:flex">
          <button
            onClick={() => setActiveNav("overview")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              activeNav === "overview"
                ? "bg-orange-600 text-white"
                : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            Overview &amp; Projects
          </button>
          <button
            onClick={() => setActiveNav("notifications")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              activeNav === "notifications"
                ? "bg-orange-600 text-white"
                : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
          </button>
          <button
            onClick={() => setActiveNav("settings")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              activeNav === "settings"
                ? "bg-orange-600 text-white"
                : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            Studio Settings
          </button>
        </div>

        {activeNav === "notifications" && (
          <div className="app-card-plain mb-6 rounded-3xl p-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-bold text-white">Notifications</h2>
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllRead}
                  className="rounded-full bg-orange-600 px-3 py-1 text-xs font-semibold text-white"
                >
                  Mark All Read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                No notifications yet.
              </p>
            ) : (
              <ul className="divide-y divide-white/5">
                {notifications.map((n) => (
                  <li key={n.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-white">
                        {!n.isRead && (
                          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-orange-500" />
                        )}
                        {n.title}
                      </p>
                      <span className="text-[11px] text-zinc-500">
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{n.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeNav === "settings" && (
          <div className="app-card mb-6 max-w-xl rounded-3xl p-6">
            <h2 className="text-lg font-bold text-white">Studio Profile Settings</h2>
            {profileSaved && (
              <div className="mt-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                {profileSaved}
              </div>
            )}
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, name: e.target.value })
                  }
                  className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Studio Name
                </label>
                <input
                  type="text"
                  value={profileForm.studioName}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, studioName: e.target.value })
                  }
                  className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, phone: e.target.value })
                  }
                  className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                />
              </div>
              <button
                type="submit"
                className="rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-xs font-semibold text-white"
              >
                Save Studio Profile
              </button>
            </form>
          </div>
        )}

        {/* Bento KPI Grid (inspired by mobile dark app UI) */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-4">
          <div className="app-card rounded-3xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Projects</span>
              <FolderPlus className="h-4 w-4 text-orange-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              {summary?.totalProjects ?? 0}
            </p>
          </div>
          <div className="app-card rounded-3xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Uploaded</span>
              <ImageIcon className="h-4 w-4 text-orange-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              {summary?.totalPhotos ?? 0}
            </p>
          </div>
          <div className="app-card rounded-3xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Selected</span>
              <Heart className="h-4 w-4 text-orange-500 fill-orange-500/30" />
            </div>
            <p className="mt-2 text-2xl font-bold text-orange-400 sm:text-3xl">
              {summary?.totalSelected ?? 0}
            </p>
          </div>
          <div className="app-card rounded-3xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Pending</span>
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              {summary?.pendingSelections ?? 0}
            </p>
          </div>
          <div className="app-card col-span-2 rounded-3xl p-4 sm:col-span-1 sm:p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Active Clients</span>
              <Users className="h-4 w-4 text-orange-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              {summary?.activeClients ?? 0}
            </p>
          </div>
        </div>

        {/* Projects + Activity */}
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h1 className="text-xl font-bold text-white sm:text-2xl">
                Wedding Projects
              </h1>
              <span className="text-xs text-zinc-400">
                {data?.projects.length ?? 0} total
              </span>
            </div>

            {!data?.projects.length ? (
              <div className="app-card rounded-3xl p-10 text-center">
                <Camera className="mx-auto h-9 w-9 text-orange-500" />
                <h2 className="mt-3 text-lg font-semibold text-white">
                  No wedding projects yet
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-400">
                  Create your first wedding project to upload photos and share a
                  private selection gallery with your couple.
                </p>
                <button
                  onClick={() => setShowCreate(true)}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Create Wedding Project
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {data.projects.map((p) => {
                  const limit = plan?.maxPhotosPerProject;
                  const capPct = limit
                    ? Math.min(100, Math.round((p.totalPhotos / limit) * 100))
                    : 0;
                  return (
                    <Link
                      key={p.id}
                      href={`/admin/projects/${p.id}`}
                      className="app-card group flex flex-col justify-between rounded-3xl p-5 transition hover:border-orange-500/40"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h2 className="text-lg font-bold text-white group-hover:text-orange-400">
                              {p.brideName} &amp; {p.groomName}
                            </h2>
                            <p className="text-xs text-zinc-400">
                              {p.eventName} · {p.weddingDate}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              p.status === "ACTIVE"
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-white/5 text-zinc-400 border border-white/10"
                            }`}
                          >
                            {p.status === "ACTIVE" ? "Active" : "Inactive"}
                          </span>
                        </div>

                        <div className="mt-3 inline-block rounded-xl border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-[11px] text-zinc-300">
                          ID: {p.clientId}
                        </div>

                        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/5 bg-black/35 p-3 text-center">
                          <div>
                            <p className="text-[11px] text-zinc-400">
                              Uploaded
                            </p>
                            <p className="text-sm font-bold text-white">
                              {p.totalPhotos}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-zinc-400">
                              Selected
                            </p>
                            <p className="text-sm font-bold text-orange-400">
                              {p.selectedPhotos}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-zinc-400">
                              Remaining
                            </p>
                            <p className="text-sm font-bold text-white">
                              {p.remainingPhotos}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3">
                          <div className="flex items-center justify-between text-[11px] text-zinc-400">
                            <span>Client Selection</span>
                            <span className="font-semibold text-white">
                              {p.selectionPercent}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all"
                              style={{ width: `${p.selectionPercent}%` }}
                            />
                          </div>
                        </div>

                        {limit && (
                          <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-500">
                            <span>Plan Capacity</span>
                            <span>
                              {p.totalPhotos} / {limit} ({capPct}%)
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs font-semibold text-orange-400">
                        <span>Manage Gallery &amp; Upload</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div>
            <h2 className="mb-4 text-xl font-bold text-white sm:text-2xl">
              Recent Activity
            </h2>
            <div className="app-card-plain rounded-3xl p-4">
              {!data?.recentActivity.length ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No activity recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-white/5">
                  {data.recentActivity.map((act) => (
                    <li key={act.id} className="py-3 first:pt-1 last:pb-1">
                      <p className="text-xs font-medium text-zinc-200">
                        {act.details}
                      </p>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
                        <span>
                          {act.actorType}
                          {act.project
                            ? ` · ${act.project.brideName} & ${act.project.groomName}`
                            : ""}
                        </span>
                        <span>
                          {new Date(act.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Bottom App Navbar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#121215]/95 backdrop-blur-xl sm:hidden">
        <div className="grid grid-cols-4 py-2 text-[11px] font-medium">
          <Link
            href="/admin"
            className="flex flex-col items-center gap-1 py-1 text-orange-500"
          >
            <Home className="h-5 w-5" />
            <span>Studio</span>
          </Link>
          <button
            onClick={() => setShowCreate(true)}
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <Plus className="h-5 w-5" />
            <span>New</span>
          </button>
          <Link
            href="/gallery/login"
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <Heart className="h-5 w-5" />
            <span>Client App</span>
          </Link>
          <button
            onClick={handleLogout}
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <LogOut className="h-5 w-5" />
            <span>Sign Out</span>
          </button>
        </div>
      </nav>

      {/* Create Project Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="app-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-bold text-white">
                Create Wedding Project
              </h2>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-xl p-1.5 text-zinc-400 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createError && (
              <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateProject} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Bride Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.brideName}
                    onChange={(e) =>
                      setForm({ ...form, brideName: e.target.value })
                    }
                    placeholder="Priya"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Groom Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.groomName}
                    onChange={(e) =>
                      setForm({ ...form, groomName: e.target.value })
                    }
                    placeholder="Rahul"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Wedding Date *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.weddingDate}
                    onChange={(e) =>
                      setForm({ ...form, weddingDate: e.target.value })
                    }
                    placeholder="12/12/2026"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Event Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.eventName}
                    onChange={(e) =>
                      setForm({ ...form, eventName: e.target.value })
                    }
                    placeholder="Wedding & Reception"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Client ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.clientId}
                    onChange={(e) =>
                      setForm({ ...form, clientId: e.target.value })
                    }
                    placeholder="Auto-generated"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm uppercase text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Client Password (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.clientPassword}
                    onChange={(e) =>
                      setForm({ ...form, clientPassword: e.target.value })
                    }
                    placeholder="Auto-generated"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Gallery Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as "ACTIVE" | "INACTIVE",
                      })
                    }
                    className="w-full rounded-2xl border border-white/10 bg-[#141417] px-3.5 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                  >
                    <option value="ACTIVE">Active (Visible)</option>
                    <option value="INACTIVE">Inactive (Hidden)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Selection Deadline
                  </label>
                  <input
                    type="date"
                    value={form.selectionDeadline}
                    onChange={(e) =>
                      setForm({ ...form, selectionDeadline: e.target.value })
                    }
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Contact Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) =>
                      setForm({ ...form, contactEmail: e.target.value })
                    }
                    placeholder="couple@example.com"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Contact Phone (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.contactPhone}
                    onChange={(e) =>
                      setForm({ ...form, contactPhone: e.target.value })
                    }
                    placeholder="+91 98765 43210"
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Description / Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Select your favorite photos for the wedding album."
                  className="w-full rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create &amp; Generate Credentials
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Credentials Modal */}
      {createdCreds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="app-card w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-white">
              Gallery Ready for {createdCreds.brideName} &amp;{" "}
              {createdCreds.groomName}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Share these private credentials with your client.
            </p>

            <div className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-black/40 p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-400">Private Link</p>
                  <p className="truncate font-mono text-xs text-zinc-200">
                    {typeof window !== "undefined"
                      ? `${window.location.origin}/gallery/${createdCreds.gallerySlug}`
                      : `/gallery/${createdCreds.gallerySlug}`}
                  </p>
                </div>
                <button
                  onClick={() =>
                    copyText(
                      "link",
                      `${window.location.origin}/gallery/${createdCreds.gallerySlug}`
                    )
                  }
                  className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                >
                  {copiedField === "link" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-zinc-400">Client ID</p>
                  <p className="font-mono text-sm font-bold text-orange-400">
                    {createdCreds.clientId}
                  </p>
                </div>
                <button
                  onClick={() => copyText("cid", createdCreds.clientId)}
                  className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                >
                  {copiedField === "cid" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-zinc-400">Password</p>
                  <p className="font-mono text-sm font-bold text-white">
                    {createdCreds.clientPassword}
                  </p>
                </div>
                <button
                  onClick={() => copyText("pw", createdCreds.clientPassword)}
                  className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                >
                  {copiedField === "pw" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setCreatedCreds(null)}
                className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-zinc-300"
              >
                Close
              </button>
              <Link
                href={`/admin/projects/${createdCreds.projectId}`}
                className="rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2 text-xs font-semibold text-white"
              >
                Open Project &amp; Upload
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
