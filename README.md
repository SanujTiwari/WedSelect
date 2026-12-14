# WedSelect — Wedding Photography Selection SaaS

> **"Every Moment. One Perfect Selection."**

WedSelect is a multi-tenant, mobile-first wedding photography gallery and photo-selection SaaS platform built with **Next.js 16 (App Router, TypeScript)**, **Prisma 7**, **SQLite / libSQL**, **Sharp**, **Archiver**, and **Framer Motion**.

---

## Core Architecture

1. **Photographer Studio Portal (`/admin`, `/admin/projects/[id]`)**
   - Multi-tenant isolation (`photographerId` enforced on every query and media route).
   - Wedding project creation with auto-generated `Client ID`, `gallerySlug`, and temporary password.
   - Multi-event organization (`Haldi`, `Mehndi`, `Engagement`, `Wedding`, `Reception`, `Pre-Wedding`).
   - Bulk upload (drag-and-drop + folder upload, 4 concurrent streams, SHA-256 duplicate detection, magic-byte validation, automatic 480px WebP thumbnails & 1600px previews while keeping originals untouched).
   - Live selection tracking, selection rules (`maxSelections`, `minSelections`, `allowUnselect`, deadline, lock/reopen), in-app notifications, and exports (CSV, TXT, Printable PDF HTML, Background ZIP archive).

2. **Mobile-First Client Gallery (`/gallery/login`, `/gallery/[slug]`)**
   - Private Client ID + Password authentication.
   - 2-column responsive mobile grid with lazy-loaded WebP thumbnails & infinite scroll.
   - Event filter pills, `#number` / filename search, swipeable full-screen lightbox with zoom.
   - Animated **Selection Cart Drawer** (Framer Motion, `prefers-reduced-motion` aware) with optimistic UI, server reconciliation, clear cart confirmation, and **Submit Final Selection**.

3. **Platform Super Admin (`/super-admin`)**
   - Manage registered studios, upgrade/downgrade plans (`FREE_TRIAL` 500, `PRO` 2000, `STUDIO` 5000, `UNLIMITED`), suspend/activate accounts, view audit logs, and trigger SQLite database backups (`storage/backups/`).

---

## Local Setup

```powershell
npm install
npx prisma db push --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
npm run dev
```

Open `http://localhost:3000`.

### Default Seeded Accounts (Development)
- **Photographer Studio (Anmol Videography):** `studio@wedselect.app` / `Studio@WedSelect2026`
- **Platform Super Admin:** `admin@wedselect.app` / `Admin@WedSelect2026`

---

## Automated Tests

```powershell
node --test tests/wedselect.test.mjs
```

---

## Production Deployment Checklist

1. Set a strong 64-character `AUTH_SECRET` in production environment variables.
2. Configure `RESEND_API_KEY` and `EMAIL_FROM` for transactional email notifications.
3. Mount persistent storage at `/app/storage` (or migrate `src/lib/storage.ts` to S3-compatible object storage + CloudFront/CDN for multi-instance deployments).
4. For multi-region scaling, switch `prisma/schema.prisma` provider to `postgresql` and run `npx prisma migrate deploy`.
5. Verify `/api/health` returns `200 OK` (`{ status: "ok" }`).
6. Enable HTTPS at your reverse proxy / hosting provider (Render, Railway, Fly.io, or Vercel + external worker).
