import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  FolderUp,
  Heart,
  ShieldCheck,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="relative min-h-screen flex flex-col overflow-x-hidden bg-[#0A0A0C] text-[#F5F5F7] pb-20 sm:pb-0">
      {/* Ambient copper-orange radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-orange-600/20 blur-[120px]"
      />

      {/* Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0C]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-700 text-white shadow-lg shadow-orange-600/25">
              <Camera className="h-4 w-4" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-white">
              WedSelect
            </span>
          </Link>

          <nav className="hidden items-center gap-2.5 sm:flex">
            <Link
              href="/gallery/login"
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
            >
              Client Gallery
            </Link>
            <Link
              href="/login"
              className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-orange-600/25 transition hover:bg-orange-500"
            >
              Studio Login
            </Link>
          </nav>

          <Link
            href="/gallery/login"
            className="rounded-full bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white sm:hidden"
          >
            Open Gallery
          </Link>
        </div>
      </header>

      {/* Hero / Mobile Onboarding Aesthetic */}
      <main className="relative z-10 flex-1">
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 sm:pt-16">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              Curate your wedding album effortlessly on any phone.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              Photographers upload thousands of originals in bulk. Couples browse
              fast previews on mobile, tap to select favorites, and sync in
              real time.
            </p>

            {/* Primary App CTAs */}
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/gallery/login"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-600/30 transition hover:from-orange-400 hover:to-orange-500 sm:w-auto"
              >
                Get Started — Client Gallery
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-7 py-3.5 text-sm font-medium text-zinc-100 transition hover:bg-white/10 sm:w-auto"
              >
                Photographer Studio
              </Link>
            </div>
          </div>

          {/* Dark App Feature Cards */}
          <div className="mt-12 grid gap-4 sm:grid-cols-3">
            <div className="app-card rounded-3xl p-6">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400 border border-orange-500/20">
                <FolderUp className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-semibold text-white">
                1. Bulk Studio Upload
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Upload 500–2,000+ originals via drag &amp; drop or folder.
                Duplicate detection &amp; WebP previews happen automatically.
              </p>
            </div>

            <div className="app-card rounded-3xl p-6">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400 border border-orange-500/20">
                <Heart className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-semibold text-white">
                2. Built for Mobile Couples
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Thumb-friendly bottom navbar, swipeable full-screen lightbox,
                zoom, and instant selection sync across devices.
              </p>
            </div>

            <div className="app-card rounded-3xl p-6">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400 border border-orange-500/20">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-semibold text-white">
                3. One-Tap ZIP &amp; Reports
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Export selected filenames, CSV reports, or package all selected
                originals into a ZIP archive in the background.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Desktop Footer */}
      <footer className="hidden border-t border-white/10 bg-[#0A0A0C] py-5 sm:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 text-xs text-zinc-500">
          <span>
            WedSelect &copy; {new Date().getFullYear()} — Your Wedding. Your
            Moments. Your Selection.
          </span>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-zinc-200">
              Studio Portal
            </Link>
            <Link href="/gallery/login" className="hover:text-zinc-200">
              Client Gallery
            </Link>
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1 hover:text-zinc-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Platform Admin
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile App Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#121215]/95 backdrop-blur-xl sm:hidden">
        <div className="grid grid-cols-3 py-2 text-[11px] font-medium">
          <Link
            href="/"
            className="flex flex-col items-center gap-1 py-1 text-orange-500"
          >
            <Camera className="h-5 w-5" />
            <span>Home</span>
          </Link>
          <Link
            href="/gallery/login"
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <Heart className="h-5 w-5" />
            <span>Client App</span>
          </Link>
          <Link
            href="/login"
            className="flex flex-col items-center gap-1 py-1 text-zinc-400 hover:text-white"
          >
            <ShieldCheck className="h-5 w-5" />
            <span>Studio</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
