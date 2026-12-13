# YUGCREST — Development Progress Checklist

> **Brand / Project:** YUGCREST (PRD Reference: `Digital_Dominarx_PRD_v1.pdf` v1.0)  
> **Project Path:** `C:\Users\bhumi\YUGCREST`  
> **Stack:** Next.js 16.5.0 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui · PostgreSQL (Neon) · Prisma · Vercel

---

## Roadmap Overview

| Stage | Scope | Status |
| --- | --- | --- |
| Stage 0 | Engineering Foundation | Completed |
| Stage 1 | Public Website | Completed |
| Stage 2 | Admin Foundation | Completed |
| Stage 3 | CRM and Clients | Completed |
| Stage 4 | Commercial Management | Completed |
| Stage 5 | Project and Team Management | Completed |
| Stage 6 | Finance and Billing | Completed |
| Stage 7 | Marketing Operations | Completed |
| Stage 8 | Analytics, Automation and Deployment | Completed |

---

## Stage 0: Engineering Foundation

### Task 0.1 — Inspect Windows Development Environment
- **Status:** Completed
- **Description:** Verify Node.js, npm, Git, and available project directory without modifying files or installing packages.
- **Files created or modified:** None (read-only inspection).
- **Tests performed:**
  - `node -v` → `v26.13.1`
  - `npm.cmd -v` → `11.20.0` (`npx.cmd -v` → `11.20.0`)
  - `git --version` → `git version 2.56.1.windows.1`
  - `Get-ExecutionPolicy` → `Restricted`
- **Known issues:** PowerShell execution policy `Restricted` blocks `npm.ps1`; use `npm.cmd` and `npx.cmd` in PowerShell.

### Task 0.2 — Initialize Next.js Project (`yugcrest`)
- **Status:** Completed
- **Description:** Scaffold clean Next.js App Router application with TypeScript, ESLint, Tailwind CSS, `src/` directory, and `@/*` import alias using `create-next-app`.
- **Files created or modified:**
  - `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `next-env.d.ts`, `.gitignore`, `README.md`, `AGENTS.md`
  - `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/favicon.ico`
  - `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg`
- **Tests performed:**
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Failed at the time with `connect EACCES 127.0.0.1:51130` (resolved in Task 0.3).
- **Known issues:** Node.js `v26.13.1` is active (Node 24 LTS is not installed). Resolved build failure tracked in Task 0.3.

### Task 0.3 — Resolve Production Build & Initialize Progress Tracking
- **Status:** Completed
- **Description:** Configure Turbopack plugin runtime strategy in `next.config.ts` to resolve the Windows loopback socket `EACCES` build failure and establish `docs/PROGRESS.md`.
- **Files created or modified:**
  - `next.config.ts` (added `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"`)
  - `docs/PROGRESS.md` (created progress tracking checklist)
- **Tests performed:**
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed
  - `npm.cmd run build` → Passed (compiled in 5.7s; TypeScript check passed; static routes `/` and `/_not-found` generated)
- **Known issues:**
  - `next build` emits a warning that `forceWorkerThreads` bypasses Next.js's fallback protection for a Node.js `>=24.13.1` worker-thread teardown issue with native addons (e.g. `fsevents`). Revisit if switching to an unaffected Node.js LTS version or when Next.js updates the default.

### Task 0.4 — UI Foundation (`shadcn/ui`) & Base Theme Setup
- **Status:** Completed
- **Description:** Initialize `shadcn/ui` (`base-nova` preset with Tailwind CSS v4 CSS variables and Lucide icons), verify `cn` helper and base `Button` primitive, wire `--font-geist-sans` in `globals.css`, and set root metadata for YUGCREST.
- **Files created or modified:**
  - `components.json` (created)
  - `src/lib/utils.ts` (created)
  - `src/components/ui/button.tsx` (created)
  - `src/app/globals.css` (updated with shadcn/ui theme tokens + `--font-sans` / `--font-heading` mapped to `--font-geist-sans`)
  - `src/app/layout.tsx` (updated root `metadata` title & description to YUGCREST)
  - `package.json`, `package-lock.json` (added `@base-ui/react`, `class-variance-authority`, `cn`, `lucide-react`, `shadcn`, `tw-animate-css`)
- **Tests performed:**
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `2.8s`, TypeScript finished in `5.3s`, static pages generated)
- **Known issues:** None new (carries forward the `forceWorkerThreads` experimental warning in `next.config.ts`).

### Task 0.5 — Environment Configuration & Prisma / PostgreSQL (Neon) Connection Setup
- **Status:** Completed
- **Description:** Install Prisma CLI & Client (`7.10.1`) with PostgreSQL adapter (`@prisma/adapter-pg`, `pg`, `dotenv`), initialize `prisma/schema.prisma` and `prisma7.config.ts`, add `.env.example` (while keeping `.env` gitignored), add `"postinstall": "prisma generate"`, and create the singleton client in `src/lib/db.ts`.
- **Files created or modified:**
  - `.env.example` (created with Neon PostgreSQL placeholder)
  - `.gitignore` (added `!.env.example` and `/src/generated/prisma`)
  - `prisma/schema.prisma`, `prisma7.config.ts` (created via Prisma init)
  - `src/lib/db.ts` (created singleton `PrismaClient` using `PrismaPg`)
  - `eslint.config.mjs` (added `src/generated/**` to `globalIgnores`)
  - `package.json`, `package-lock.json` (installed `prisma@7.10.1`, `@prisma/client@7.10.1`, `@prisma/adapter-pg@7.10.1`, `pg`, `@types/pg`, `dotenv`; added `postinstall` script)
- **Tests performed:**
  - `.\node_modules\.bin\prisma.cmd validate` → Passed
  - `.\node_modules\.bin\prisma.cmd generate` → Passed (generated client in `src/generated/prisma` in `39ms`)
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `3.2s`, TypeScript finished in `4.6s`, static pages generated)
  - `git status -s` → Verified `.env` and `src/generated/prisma` are ignored while `.env.example` is tracked
- **Known issues:** Resolved by Neon CLI provisioning in Task 0.5b below.

### Task 0.5b — Neon Platform Setup (`postgres`, `auth`, `ai-gateway`)
- **Status:** Completed
- **Description:** Provision Neon Postgres, Managed Better Auth (`@neon/auth`), and AI Gateway (`@neon/ai-sdk-provider` + `ai`) via `neon init` + `neon deploy`, and wire typed env validation (`@neon/env`), pooled/unpooled Prisma config, auth proxy/middleware, and AI Gateway routes.
- **Files created or modified:**
  - `neon.ts`, `.neon` (created via `neon init`)
  - `.env` (populated by `neon deploy` + `NEON_AUTH_COOKIE_SECRET`; gitignored), `.env.example` (updated with Neon env keys)
  - `prisma7.config.ts` (prefers `DATABASE_URL_UNPOOLED` for migrations/CLI)
  - `src/lib/env.ts`, `src/lib/db.ts` (updated to `pg.Pool` + `PrismaPg` + `parseEnv`)
  - `src/lib/auth/server.ts`, `src/lib/auth/client.ts`, `src/app/api/auth/[...path]/route.ts`, `src/proxy.ts`
  - `src/lib/ai.ts`, `src/app/api/health/route.ts`, `src/app/api/ai/models/route.ts`, `src/app/api/ai/chat/route.ts`
  - `package.json`, `package-lock.json` (added `@neon/config`, `@neon/env`, `@neon/auth`, `@neon/ai-sdk-provider`, `ai`)
- **Tests performed:**
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `3.7s`, TypeScript in `9.8s`; routes `/`, `/api/health`, `/api/auth/[...path]`, `/api/ai/models`, `/api/ai/chat`, and `Proxy` built cleanly)
  - `next start` live E2E probes on `http://127.0.0.1:3099`:
    - `GET /` → `200`
    - `GET /api/health` → `200 {"ok":true,"database":"connected","result":1,"branch":"production"}`
    - `GET /api/auth/get-session` → `200 null`
    - `GET /admin` (unauthenticated) → `307` redirect to `/auth/sign-in` (`src/proxy.ts`)
    - `POST /api/ai/chat` (unauthenticated) → `401 {"error":"Unauthorized"}`
    - `GET /api/ai/models` → `200` (`totalModels: 70`, `enabledCount: 0`, `unavailable_reason: "paid_plan_required"`)
- **Known issues:** AI Gateway model inference requires adding a payment card and prepaid AI Gateway credits on the Neon Billing page (`enabledCount: 0`, `unavailable_reason: "paid_plan_required"`). Postgres, Neon Auth, and AI Gateway catalog connectivity all work end-to-end.

### Task 0.6 — Core Schema Part 1: Auth, Team & RBAC
- **Status:** Completed
- **Description:** Model `Role`, `Permission`, `RolePermission`, `User`, `Department`, `Employee`, `Notification`, and `AuditLog` in `prisma/schema.prisma` per PRD §3, §5.8, and §7.2–7.6, apply initial migration to Neon, and regenerate Prisma Client.
- **Files created or modified:**
  - `prisma/schema.prisma` (added enums `EmploymentStatus`, `NotificationType`, and 8 relational models)
  - `prisma/migrations/20261204110603_init_auth_team_rbac/migration.sql` (created and applied to Neon `public` schema)
- **Tests performed:**
  - `.\node_modules\.bin\prisma.cmd validate` → Passed
  - `.\node_modules\.bin\prisma.cmd migrate dev --name init_auth_team_rbac` → Applied cleanly to Neon (`neondb`, `public` schema)
  - `.\node_modules\.bin\prisma.cmd generate` → Generated Prisma Client `7.10.1` in `134ms`
  - `.\node_modules\.bin\prisma.cmd migrate status` → `1 migration found`, `Database schema is up to date!`
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `2.9s`, TypeScript in `9.6s`)
- **Known issues:** None.

### Task 0.7 — Core Schema Part 2: CRM & Commercial
- **Status:** Completed
- **Description:** Model `Lead`, `LeadActivity`, `Client`, `Service`, `Package`, `ClientService`, `Proposal`, `ProposalItem`, and `Contract` (with historical price/scope snapshots and separate `ClientService` pricing per PRD §5.3 & §7.5), apply migration to Neon, and regenerate Prisma Client.
- **Files created or modified:**
  - `prisma/schema.prisma` (added 10 CRM/commercial enums and 9 relational models; linked `User` and `Employee` back-relations)
  - `prisma/migrations/20261204140244_add_crm_and_commercial/migration.sql` (created and applied to Neon `public` schema)
- **Tests performed:**
  - `.\node_modules\.bin\prisma.cmd validate` → Passed
  - `.\node_modules\.bin\prisma.cmd migrate dev --name add_crm_and_commercial` → Applied cleanly to Neon
  - `.\node_modules\.bin\prisma.cmd generate` → Generated Prisma Client `7.10.1` in `333ms`
  - `.\node_modules\.bin\prisma.cmd migrate status` → `2 migrations found`, `Database schema is up to date!`
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `2.9s`, TypeScript in `10.3s`)
- **Known issues:** None.

### Task 0.8 — Core Schema Part 3: Delivery, Finance & Marketing
- **Status:** Completed
- **Description:** Model `Project`, `ProjectMilestone`, `ProjectMember`, `Task`, `TaskComment`, `TimeEntry`, `Invoice`, `InvoiceItem`, `Payment`, `ExpenseCategory`, `Expense`, `SalaryRecord`, `Campaign`, `CampaignMetric`, `Creative`, and `Document` (preserving invoice snapshots, partial payments, restricted salary records, and separating client ad spend from agency revenue per PRD §5.8, §5.9, and §7.5), apply migration to Neon, and regenerate Prisma Client.
- **Files created or modified:**
  - `prisma/schema.prisma` (added 12 delivery/finance/marketing enums and 16 relational models; linked inverse relations on `User`, `Employee`, `Client`, `Service`, `ClientService`, and `Contract`)
  - `prisma/migrations/20261204140842_add_delivery_finance_marketing/migration.sql` (created and applied to Neon `public` schema)
- **Tests performed:**
  - `.\node_modules\.bin\prisma.cmd validate` → Passed
  - `.\node_modules\.bin\prisma.cmd migrate dev --name add_delivery_finance_marketing` → Applied cleanly to Neon
  - `.\node_modules\.bin\prisma.cmd generate` → Generated Prisma Client `7.10.1` in `1.67s`
  - `.\node_modules\.bin\prisma.cmd migrate status` → `3 migrations found`, `Database schema is up to date!`
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `4.4s`, TypeScript in `14.6s`)
- **Known issues:** None.

### Task 0.9 — Validation (`zod`) & Baseline Seed Script
- **Status:** Completed
- **Description:** Install `zod` and `tsx`, create shared input validation helpers (`src/lib/validation.ts`), write an idempotent baseline seed script (`prisma/seed.ts`) for PRD roles, module permissions, role-permission mappings, departments, and expense categories, configure `prisma db seed` / `db:seed`, and verify seeded records in Neon.
- **Files created or modified:**
  - `src/lib/validation.ts` (created shared Zod schemas and `parseInput` helper)
  - `prisma/seed.ts` (created idempotent baseline seed script)
  - `prisma7.config.ts` (configured `migrations.seed: "tsx prisma/seed.ts"`)
  - `package.json`, `package-lock.json` (added `zod@^4.6.7`, `tsx@^4.23.15`, and `"db:seed": "prisma db seed"`)
- **Tests performed:**
  - `npm.cmd run db:seed` (run twice) → Both passed; idempotent (`Seeded 7 roles, 58 permissions, 7 departments, and 7 expense categories.`)
  - Neon row-count check → Verified `roles: 7`, `permissions: 58`, `rolePermissions: 171`, `departments: 7`, `expenseCategories: 7`
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `2.3s`, TypeScript in `10.7s`)
- **Known issues:** None.

---

## Stage 1: Public Website

### Task 1.1 — Public Brand Shell, Navigation & Footer
- **Status:** Completed
- **Description:** Build the shared public layout shell, responsive navigation (`Home`, `Digital Marketing`, `Business Management`, `Development`, `Portfolio`, `About Us`, `Contact Us`, and `Book a Consultation` CTA; no client login), and footer for YUGCREST using a `(public)` Next.js route group.
- **Files created or modified:**
  - `src/lib/public-navigation.ts` (created shared nav links, CTA, and brand constants)
  - `src/components/public/public-header.tsx` (created responsive sticky header with active link highlighting and mobile drawer)
  - `src/components/public/public-footer.tsx` (created 4-column footer with Core Pillars, Company links, and CTA)
  - `src/app/(public)/layout.tsx` (created public shell layout)
  - `src/app/(public)/page.tsx` (created minimal YUGCREST landing shell; removed boilerplate `src/app/page.tsx`)
  - `src/app/layout.tsx` (updated metadata title template for `| YUGCREST`)
  - `src/proxy.ts` (added public website routes to `publicRoutes`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `8.5s`, TypeScript in `14.8s`)
  - `next start` live render check (`http://127.0.0.1:3099/`) → `200` with `YUGCREST`, all 7 nav items, and `Book a Consultation` present; `/admin` still redirects `307` to `/auth/sign-in`
- **Known issues:** Subpages (`/services`, `/business-management`, `/development`, `/portfolio`, `/about`, `/contact`) are not created yet and will be implemented in Tasks 1.3–1.6.

### Task 1.2 — YUGCREST Homepage (`/`)
- **Status:** Completed
- **Description:** Implement all Homepage sections per PRD §4.2 (hero & company intro, three business pillars, featured services, technology capabilities, industries served, why choose YUGCREST, featured projects explicitly labelled with no fabricated metrics, engagement commitments / client voices, and contact CTA).
- **Files created or modified:**
  - `src/lib/public-content.ts` (created typed Homepage content data separate from UI)
  - `src/components/public/section-header.tsx` (created reusable section heading component)
  - `src/components/public/cta-banner.tsx` (created reusable consultation CTA banner)
  - `src/app/(public)/page.tsx` (implemented all 9 PRD §4.2 Homepage sections)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `4.0s`, TypeScript in `18.0s`)
  - `next start` live render check (`http://127.0.0.1:3099/`) → `200`, verified all Homepage section headings, `Prototype` label, and `Book a Consultation` CTA rendered
- **Known issues:** None. Subpages (`/services`, `/business-management`, `/development`, `/portfolio`, `/about`, `/contact`) are tracked in Tasks 1.3–1.6.

### Task 1.3 — Digital Marketing Service Page (`/services`)
- **Status:** Completed
- **Description:** Create reusable `ServicePageView` template and typed `ServicePageData` structure, and implement the Digital Marketing service page (`/services`) per PRD §4.3 (introduction, problems addressed, approach, deliverables, benefits, labelled case studies/prototypes, FAQs, and enquiry CTA).
- **Files created or modified:**
  - `src/lib/service-pages-data.ts` (created `ServicePageData` interface and `DIGITAL_MARKETING_PAGE` content)
  - `src/components/public/service-page-view.tsx` (created reusable 8-section service page template)
  - `src/app/(public)/services/page.tsx` (created `/services` route)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.8s`, TypeScript in `19.4s`, static `/services` generated)
  - `next start` live render check (`http://127.0.0.1:3099/services`) → `200` with all 8 PRD §4.3 sections rendered
- **Known issues:** None. `/business-management` and `/development` will reuse `ServicePageView` in Task 1.4.

### Task 1.4 — Business Management & Development Pages (`/business-management`, `/development`)
- **Status:** Completed
- **Description:** Add `BUSINESS_MANAGEMENT_PAGE` and `TECHNOLOGY_DEVELOPMENT_PAGE` content in `src/lib/service-pages-data.ts` and implement `/business-management` and `/development` reusing `ServicePageView` with all 8 PRD §4.3 sections.
- **Files created or modified:**
  - `src/lib/service-pages-data.ts` (added `BUSINESS_MANAGEMENT_PAGE` and `TECHNOLOGY_DEVELOPMENT_PAGE`)
  - `src/app/(public)/business-management/page.tsx` (created `/business-management` route)
  - `src/app/(public)/development/page.tsx` (created `/development` route)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `7.3s`, TypeScript in `18.9s`, static `/business-management` and `/development` generated)
  - `next start` live render check (`http://127.0.0.1:3099/business-management` and `/development`) → Both `200`, verified titles, `Prototype` labels, and `Book a Consultation` CTAs
- **Known issues:** None.

### Task 1.5 — Portfolio & About Us Pages (`/portfolio`, `/about`)
- **Status:** Completed
- **Description:** Implement `/portfolio` (category filter, services, technologies, architecture preview snapshots, explicit `Prototype` / `Internal Platform` badges, and non-fabricated outcomes per PRD §4.3) and `/about` (company overview, motto, three pillars, operating principles, and delivery lifecycle).
- **Files created or modified:**
  - `src/lib/portfolio-data.ts` (created typed Portfolio entries, operating principles, and lifecycle steps)
  - `src/components/public/portfolio-grid.tsx` (created interactive category filter and portfolio cards)
  - `src/app/(public)/portfolio/page.tsx` (created `/portfolio` route)
  - `src/app/(public)/about/page.tsx` (created `/about` route)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `6.8s`, TypeScript in `27.3s`, static `/portfolio` and `/about` generated)
  - `next start` live render check (`http://127.0.0.1:3099/portfolio` and `/about`) → Both `200`, verified `Prototype` / `Verified Status` and `One Platform to Acquire` / `Operating Principles`
- **Known issues:** None. `/contact` is the final public page in Task 1.6.

### Task 1.6 — Contact / Consultation Form & CRM Lead Capture (`/contact` + API)
- **Status:** Completed
- **Description:** Implement `/contact` (`ConsultationForm` with query-param service pre-selection and Zod validation), server-side `POST /api/enquiries` endpoint + `createWebsiteEnquiry` transaction creating `Lead`, initial `LeadActivity`, internal `Notification`s, and `AuditLog` in Neon Postgres, plus cold-start timeout resilience in `src/lib/db.ts`.
- **Files created or modified:**
  - `src/lib/enquiries/schema.ts` (created shared Zod enquiry schema and option constants)
  - `src/lib/enquiries/create-enquiry.ts` (created transactional CRM lead creation service)
  - `src/app/api/enquiries/route.ts` (created `POST /api/enquiries` API route)
  - `src/components/public/consultation-form.tsx` (created client consultation form)
  - `src/app/(public)/contact/page.tsx` (created `/contact` route with `<Suspense>` boundary)
  - `src/proxy.ts` (whitelisted `/api/enquiries` in `publicRoutes`)
  - `src/lib/db.ts` (added `connectionTimeoutMillis: 10000` for Neon cold-start wake resilience)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `3.8s`, TypeScript in `12.5s`, static `/contact` and dynamic `/api/enquiries` built)
  - Live E2E test (`http://127.0.0.1:3099`):
    - `GET /contact` → `200` (`Book a Consultation` rendered)
    - `POST /api/enquiries` (invalid payload) → `400` with Zod `fieldErrors`
    - `POST /api/enquiries` (valid payload) → `201 { ok: true, referenceCode: 'YC-LD-20261204-DEC6D3' }`
    - Neon Postgres verified: `Lead` (`status: 'NEW_ENQUIRY'`, `source: 'Website'`), `1` `LeadActivity`, `1` `AuditLog` created; test records cleaned up (`0` test leads remaining)
- **Known issues:** None.

---

## Stage 2: Admin Foundation

### Task 2.1 — Internal Login Page & Auth Session Sync (`/login`)
- **Status:** Completed
- **Description:** Build the internal-only `/login` page (no public signup or client portal per PRD §1.1 & §8.3) backed by Neon Auth (`authClient.signIn.email`), create `getInternalAuthState` / `getCurrentInternalSession` in `src/lib/auth/session.ts` mapping Neon Auth sessions to active `public.users` + `Role` + `Permissions`, and point `src/proxy.ts` `loginUrl` to `/login`.
- **Files created or modified:**
  - `src/lib/auth/session.ts` (created Neon Auth → `public.users` + RBAC permission sync helper)
  - `src/components/auth/login-form.tsx` (created internal staff sign-in form + restricted-access sign-out view)
  - `src/app/login/page.tsx` (created `/login` route with `connection()` + `<Suspense>` session check)
  - `src/proxy.ts` (updated `loginUrl` to `/login` and added `/login` to `publicRoutes`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.1s`, TypeScript in `8.8s`, `/login` built cleanly with zero cookie prerender warnings)
  - Live `next start` check (`http://127.0.0.1:3099`):
    - `GET /login` → `200` (`Internal Staff Sign In`, `Sign In to Admin`, no public Sign Up UI)
    - `GET /admin/dashboard` (unauthenticated) → `307` redirect to `/login`
    - `POST /api/auth/sign-in/email` (invalid credentials) → `401 {"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}`
- **Known issues:** Full authenticated sign-in to `/admin/dashboard` will be testable once Task 2.2–2.3 (`/admin/*` shell + RBAC guards) and an initial Owner user are created.

### Task 2.2 — Server-Side RBAC Guards, Owner Bootstrap & Audit Helper
- **Status:** Completed
- **Description:** Implement server-side authorization helpers (`hasPermission`, `hasAnyPermission`, `requireAdminSession`, `requirePermission`, `requireApiSession`, `requireApiPermission`) in `src/lib/auth/rbac.ts`, reusable `recordAuditLog` utility in `src/lib/audit.ts`, safe interactive Owner bootstrap CLI (`scripts/create-owner.ts`), `/admin/forbidden` page, and `GET /api/admin/me` verification route.
- **Files created or modified:**
  - `src/lib/auth/rbac.ts` (created server-side page & API RBAC guards)
  - `src/lib/audit.ts` (created reusable transactional `recordAuditLog` helper)
  - `scripts/create-owner.ts` (created interactive Owner provisioning CLI script)
  - `src/app/admin/forbidden/page.tsx` (created role-restricted access page)
  - `src/app/api/admin/me/route.ts` (created authenticated session/RBAC inspection endpoint)
  - `package.json` (added `"create-owner": "tsx scripts/create-owner.ts"`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `4.6s`, TypeScript in `7.9s`, zero cookie prerender warnings)
  - RBAC helper unit check via `tsx` → Passed (`salesLeadsRead: true`, `salesFinanceRead: false`, `salesAny: true`, `ownerAll: true`)
  - Live `next start` check (`http://127.0.0.1:3099`): `GET /api/admin/me` and `GET /admin/forbidden` unauthenticated → `307 /login`
- **Known issues:** None. Ready to build the `/admin/*` shell in Task 2.3 and provision your real Owner account via `npm.cmd run create-owner`.

### Task 2.3 — Admin Shell Layout, Sidebar & Role-Aware Navigation (`/admin/*`)
- **Status:** Completed
- **Description:** Build the private `/admin/(shell)` layout with responsive sidebar navigation filtered server-side by user RBAC permissions (`src/lib/admin-navigation.ts`), top bar with unread notification count, signed-in user/role display, Sign Out action, `/admin` → `/admin/dashboard` redirect, and initial `/admin/dashboard` shell page.
- **Files created or modified:**
  - `src/lib/admin-navigation.ts` (created 15 PRD §8.3 navigation items and `getVisibleAdminNav` RBAC filter)
  - `src/components/admin/admin-shell.tsx` (created responsive desktop/mobile admin sidebar and top header)
  - `src/app/admin/(shell)/layout.tsx` (created authenticated admin shell loader with `<Suspense>` + `connection()`)
  - `src/app/admin/page.tsx` (redirect `/admin` to `/admin/dashboard`)
  - `src/app/admin/(shell)/dashboard/page.tsx` (created initial role-aware dashboard welcome shell)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `10.2s`, TypeScript in `21.6s`)
  - `getVisibleAdminNav` role filter test via `tsx` → `owner`: 15 items; `designer_developer`: 3 items (`/admin/dashboard`, `/admin/projects`, `/admin/tasks`); `finance_manager`: 3 items (`/admin/dashboard`, `/admin/finance`, `/admin/reports`)
  - Live `next start` check (`http://127.0.0.1:3099`): `GET /admin` and `GET /admin/dashboard` unauthenticated → `307 /login`
- **Known issues:** None. Module subpages (`/admin/team`, `/admin/settings`, etc.) will be implemented in Task 2.4+ and Stages 3–8.

### Task 2.4 — Team, Roles & Departments Management (`/admin/team`)
- **Status:** Completed
- **Description:** Build `/admin/team` (`TeamManager` + `/api/admin/team` + `/api/admin/team/[id]`) with Zod validation, search/department/status filters, transactional `User` + `Employee` creation (with optional initial login provisioning), role/department assignment, Owner-escalation protection, soft archive/restore (no destructive deletion), and audit logging—all without exposing restricted salary records.
- **Files created or modified:**
  - `src/lib/team/schema.ts` (created Zod schemas for query, create, and update/archive)
  - `src/lib/team/service.ts` (created transactional team CRUD/archival service + Owner-role guard)
  - `src/app/api/admin/team/route.ts` (created `GET` / `POST` handlers enforcing `team.read` / `team.create`)
  - `src/app/api/admin/team/[id]/route.ts` (created `PATCH` handler enforcing `team.update` / `team.archive`)
  - `src/components/admin/team-manager.tsx` (created interactive team table, filters, create & edit forms)
  - `src/app/admin/(shell)/team/page.tsx` (created `/admin/team` server page wrapped in `<Suspense>`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `9.6s`, TypeScript in `19.9s`, `◐ /admin/team`, `ƒ /api/admin/team`, `ƒ /api/admin/team/[id]` built)
  - Team service & RBAC integration test via `tsx` → Verified `escalationBlocked: true`, `createTeamMember`, `updateTeamMember` (update, archive, restore), `4` audit logs, and clean test cleanup
  - Live `next start` check (`http://127.0.0.1:3099`): `GET /admin/team` and `GET /api/admin/team` unauthenticated → `307 /login`
- **Known issues:** None.

### Task 2.5 — Settings, Notifications & Audit Log Viewer (`/admin/settings`)
- **Status:** Completed
- **Description:** Build `/admin/settings` (`SettingsWorkspace` + `/api/admin/notifications` + `/api/admin/audit-logs`) displaying the signed-in user's Notification Center (with single/all mark-read), live RBAC role–permission matrix (`roles` + `permissions`), and filterable `AuditLog` history (`settings.read`).
- **Files created or modified:**
  - `src/lib/settings/service.ts` (created notification, RBAC matrix, and audit log query/mutation helpers)
  - `src/app/api/admin/notifications/route.ts` (created `GET` and `PATCH` handlers scoped to `session.user.id`)
  - `src/app/api/admin/audit-logs/route.ts` (created `GET` handler enforcing `settings.read`)
  - `src/components/admin/settings-workspace.tsx` (created interactive Notifications, RBAC Matrix, and Audit Logs tabs)
  - `src/app/admin/(shell)/settings/page.tsx` (created `/admin/settings` server page wrapped in `<Suspense>`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `9.3s`, TypeScript in `23.4s`, `◐ /admin/settings` and API routes built cleanly)
  - Integration test via `tsx` → Verified `rolesInMatrix: 7`, `auditTotal`, `unreadBefore: 1` → `updatedCount: 1` → `unreadAfter: 0` (cleaned up)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/settings`, `/api/admin/notifications`, `/api/admin/audit-logs` → `307 /login`
- **Known issues:** None. Ready for Task 2.6 (real database-calculated Admin Dashboard KPIs).

### Task 2.6 — Admin Dashboard Overview (`/admin/dashboard`)
- **Status:** Completed
- **Description:** Implement `/admin/dashboard` calculating real KPIs and operational panels from Neon Postgres records (leads, clients, projects, tasks, revenue, expenses, receivables, recent enquiries, follow-ups, meetings, project progress, overdue tasks, team workload, recent invoices/payments, activity timeline) strictly gated by RBAC permissions per PRD §5.1.
- **Files created or modified:**
  - `src/lib/format.ts` (created `formatINR` and `formatShortDate` formatting helpers)
  - `src/lib/dashboard/service.ts` (created `getDashboardOverview` computing real Postgres KPIs and operational lists gated by `hasPermission`)
  - `src/app/admin/(shell)/dashboard/page.tsx` (replaced placeholder with live `<Suspense>` + `connection()` dashboard rendering RBAC-filtered KPIs and operational panels)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `4.0s`, TypeScript in `14.3s`, `◐ /admin/dashboard` Partial Prerender)
  - RBAC & Neon DB verification via `tsx` → `getDashboardOverview` passed for both `owner` (`visibility.* = true`) and restricted `designer_developer` (`visibility.finance = false`, `visibility.leads = false`, zero leaked finance/lead records)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `GET /admin/dashboard` → `307 /login`
- **Known issues:** None. Stage 2 (Admin Foundation) is complete.

---

## Stage 3: CRM and Clients

### Task 3.1 — Leads List & Pipeline Board (`/admin/leads`)
- **Status:** Completed
- **Description:** Build `/admin/leads` with search/filter controls (status, source, owner, date range, archived toggle), Table & 8-stage Kanban Pipeline views, manual Lead creation modal, inline owner assignment & stage transitions (with mandatory `lostReason` prompt on `LOST`), and RBAC-gated API routes (`leads.read`, `leads.create`, `leads.update`, `leads.archive`).
- **Files created or modified:**
  - `src/lib/leads/schema.ts` (created `leadsQuerySchema`, `createLeadSchema`, `updateLeadSchema`, and 8-stage pipeline metadata)
  - `src/lib/leads/service.ts` (created `listLeads`, `listLeadCatalogs`, `createLead`, and `updateLead` with `LeadActivity`, `Notification`, `AuditLog`, and `lostReason` enforcement)
  - `src/app/api/admin/leads/route.ts` (created RBAC-guarded `GET` and `POST` endpoints)
  - `src/app/api/admin/leads/[id]/route.ts` (created RBAC-guarded `PATCH` endpoint distinguishing `leads.update` and `leads.archive`)
  - `src/components/admin/lead-create-modal.tsx` (created modal form for adding manual CRM leads)
  - `src/components/admin/leads-pipeline-board.tsx` (created 8-column drag-and-drop and accessible stage selector Kanban board)
  - `src/components/admin/leads-workspace.tsx` (created Table/Pipeline switcher, multi-criteria filter bar, inline owner/stage controls, and Lost Reason confirmation dialog)
  - `src/app/admin/(shell)/leads/page.tsx` (created `/admin/leads` server page wrapped in `<Suspense>` + `connection()`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `3.6s`, TypeScript in `23.1s`, `◐ /admin/leads`, `ƒ /api/admin/leads`, and `ƒ /api/admin/leads/[id]` built cleanly)
  - Neon Postgres CRUD & constraint verification via `tsx` → Passed (`LEADS_CRUD_CHECK_PASSED`: tested `listLeadCatalogs`, `createLead`, `listLeads` search & `stageCounts`, stage transitions, `LOST` without `lostReason` rejected with `400`, `LOST` with `lostReason` persisted, `archive`/`restore`, and test cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/leads`, `GET /api/admin/leads`, and `POST /api/admin/leads` → `307 /login`
- **Known issues:** None. Note: `View` links go to `/admin/leads/[id]`, which will be implemented next in Task 3.2.

### Task 3.2 — Lead Detail, Activities, Follow-Ups & Lost Reasons (`/admin/leads/[id]`)
- **Status:** Completed
- **Description:** Implement lead detail view with full `LeadActivity` timeline (notes, calls, emails, scheduled meetings), next follow-up date tracking, stage progression, editable lead profile, and required `lostReason` enforcement on `LOST` transitions.
- **Files created or modified:**
  - `src/lib/leads/schema.ts` (added `LEAD_ACTIVITY_TYPE_VALUES`, `createLeadActivitySchema`, and `updateLeadActivitySchema`)
  - `src/lib/leads/service.ts` (added `getLeadDetail`, `createLeadActivity`, and `toggleLeadActivityCompletion`)
  - `src/app/api/admin/leads/[id]/route.ts` (added RBAC-guarded `GET` handler returning full lead profile, activities, linked client, and proposals)
  - `src/app/api/admin/leads/[id]/activities/route.ts` (created `POST` handler enforcing `leads.update`)
  - `src/app/api/admin/leads/[id]/activities/[activityId]/route.ts` (created `PATCH` handler toggling scheduled activity completion)
  - `src/components/admin/lead-detail-workspace.tsx` (created 2-column detail workspace with editable profile, stage selector, Lost Reason modal, activity/meeting logger, and chronological timeline)
  - `src/app/admin/(shell)/leads/[id]/page.tsx` (created `/admin/leads/[id]` server page wrapped in `<Suspense>` + `connection()`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `1783ms`, TypeScript in `18.4s`, `◐ /admin/leads/[id]` and activity API routes built cleanly)
  - Neon Postgres detail & activity verification via `tsx` → Passed (`LEAD_DETAIL_ACTIVITIES_CHECK_PASSED`: tested `createLeadActivity` meeting scheduling + auto `followUpDate` + `moveToMeetingScheduled`, `toggleLeadActivityCompletion`, `getLeadDetail` timeline, `LOST` + `lostReason`, and test cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/leads/test-id`, `GET /api/admin/leads/test-id`, and `POST /api/admin/leads/test-id/activities` → `307 /login`
- **Known issues:** None. Ready for Task 3.3 (Lead-to-Client conversion & `/admin/clients`).

### Task 3.3 — Lead-to-Client Conversion & Client Directory (`/admin/clients`)
- **Status:** Completed
- **Description:** Build transactional Lead-to-Client conversion (creating `Client`, marking Lead `WON` + `convertedAt`, logging `LeadActivity`, `Notification`, and `AuditLog`) plus `/admin/clients` searchable directory and new Client creation (`clients.read`, `clients.create`, `clients.update`, `clients.archive`).
- **Files created or modified:**
  - `src/lib/clients/schema.ts` (created `clientsQuerySchema`, `createClientSchema`, `convertLeadToClientSchema`, `updateClientSchema`, and status metadata)
  - `src/lib/clients/service.ts` (created `listClients`, `listClientCatalogs`, `createClient`, `convertLeadToClient`, and `updateClient` with uppercase GSTIN normalization, `AuditLog`, and `Notification`)
  - `src/app/api/admin/clients/route.ts` (created RBAC-guarded `GET` and `POST` handlers)
  - `src/app/api/admin/clients/[id]/route.ts` (created RBAC-guarded `PATCH` handler for updates, status changes, and archival/restore)
  - `src/app/api/admin/leads/[id]/convert/route.ts` (created `POST` handler requiring both `leads.update` and `clients.create`)
  - `src/app/admin/(shell)/leads/[id]/page.tsx` & `src/components/admin/lead-detail-workspace.tsx` (added `Convert to Client` action button & prefilled conversion modal)
  - `src/components/admin/client-create-modal.tsx`, `src/components/admin/clients-workspace.tsx`, & `src/app/admin/(shell)/clients/page.tsx` (created `/admin/clients` directory with status filter strip, search, manager filter, inline updates, archival, and creation modal)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `3.7s`, TypeScript in `14.2s`, `◐ /admin/clients` and all 3 new API routes built cleanly)
  - Neon Postgres conversion & CRUD check via `tsx` → Passed (`CLIENTS_AND_CONVERSION_CHECK_PASSED`: tested `createClient`, GST uppercase normalization, `listClients`, `archive`/`restore`, transactional `convertLeadToClient`, Lead `WON` status + `convertedAt`, `409 Conflict` on duplicate conversion, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/clients`, `GET /api/admin/clients`, `POST /api/admin/clients`, and `POST /api/admin/leads/test-id/convert` → `307 /login`
- **Known issues:** None. Note: `View` links go to `/admin/clients/[id]`, which will be implemented next in Task 3.4.

### Task 3.4 — Client Detail Workspace & Service Assignments (`/admin/clients/[id]`)
- **Status:** Completed
- **Description:** Implement `/admin/clients/[id]` displaying business profile, GST/contact details, linked source lead, active delivery projects, proposals/contracts, restricted finance/invoices summary, and Client-Service category assignments (`ClientService`).
- **Files created or modified:**
  - `src/lib/clients/schema.ts` (added `assignClientServiceSchema`, `updateClientServiceSchema`, billing enums, and `SERVICE_CATEGORY_LABELS`)
  - `src/lib/clients/service.ts` (added `getClientDetail`, `listClientServiceCatalogs`, `assignClientService`, and `updateClientService` with RBAC-gated `visibility` and `AuditLog`)
  - `src/app/api/admin/clients/[id]/route.ts` (added RBAC-guarded `GET` handler)
  - `src/app/api/admin/clients/[id]/services/route.ts` (created `POST` handler enforcing `clients.update`)
  - `src/app/api/admin/clients/[id]/services/[assignmentId]/route.ts` (created `PATCH` handler for assignment status/pricing updates)
  - `src/components/admin/client-assign-service-modal.tsx` (created modal to assign catalog services & packages with pricing/billing defaults)
  - `src/components/admin/client-detail-workspace.tsx` & `src/app/admin/(shell)/clients/[id]/page.tsx` (created `/admin/clients/[id]` workspace wrapped in `<Suspense>` + `connection()`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `4.1s`, TypeScript in `25.2s`, `30/30` routes built cleanly)
  - Neon Postgres RBAC & service assignment check via `tsx` → Passed (`CLIENT_DETAIL_AND_SERVICES_CHECK_PASSED`: verified `assignClientService`, `updateClientService`, `getClientDetail` RBAC filtering for `owner` vs `account_manager` without `finance.read`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/clients/test-id`, `GET /api/admin/clients/test-id`, and `POST /api/admin/clients/test-id/services` → `307 /login`
- **Known issues:** None. Stage 3 (CRM and Clients) is complete.

---

## Stage 4: Commercial Management

### Task 4.1 — Services & Packages Catalog (`/admin/services` & `/admin/packages`)
- **Status:** Completed
- **Description:** Build CRUD workspaces and API routes (`services.*`, `packages.*`) to manage `Service` offerings across `DIGITAL_MARKETING`, `BUSINESS_MANAGEMENT`, and `TECHNOLOGY_DEVELOPMENT`, along with tiered `Package` pricing, deliverables, duration, and billing frequencies.
- **Files created or modified:**
  - `src/lib/catalog/schema.ts` (created Services & Packages Zod schemas, deliverables normalizer, category/status metadata)
  - `src/lib/catalog/service.ts` (created `listServices`, `createService`, `updateService`, `listPackages`, `createPackage`, and `updatePackage` with unique slug generation, duplicate protection, and `AuditLog`)
  - `src/app/api/admin/services/route.ts` & `src/app/api/admin/services/[id]/route.ts` (created RBAC-guarded `GET`, `POST`, and `PATCH` handlers enforcing `services.*`)
  - `src/app/api/admin/packages/route.ts` & `src/app/api/admin/packages/[id]/route.ts` (created RBAC-guarded `GET`, `POST`, and `PATCH` handlers enforcing `packages.*`)
  - `src/components/admin/services-workspace.tsx` & `src/app/admin/(shell)/services/page.tsx` (created `/admin/services` catalog UI wrapped in `<Suspense>` + `connection()`)
  - `src/components/admin/packages-workspace.tsx` & `src/app/admin/(shell)/packages/page.tsx` (created `/admin/packages` tiered pricing UI wrapped in `<Suspense>` + `connection()` with `?serviceId` filter support)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `4.4s`, TypeScript in `27.5s`, `34/34` routes including `◐ /admin/services` and `◐ /admin/packages`)
  - Neon Postgres Catalog CRUD verification via `tsx` → Passed (`CATALOG_CRUD_CHECK_PASSED`: tested `createService`, `409 Conflict` duplicate protection, `listServices`, `createPackage`, `listPackages`, `updatePackage`, `updateService` archive, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/services`, `/admin/packages`, `GET /api/admin/services`, and `GET /api/admin/packages` → `307 /login`
- **Known issues:** None. Ready for Task 4.2 (Proposals & Quotes Builder `/admin/proposals`).

### Task 4.2 — Proposals & Quotes Builder (`/admin/proposals`)
- **Status:** Completed
- **Description:** Build `/admin/proposals` list, quote builder modal, and `/admin/proposals/[id]` detail view (`proposals.*`) supporting itemized `ProposalItem` entries linked to catalog services/packages, server-computed discounts & GST totals, client/lead association, validity dates, and status transitions (`DRAFT` → `SENT` → `VIEWED` → `ACCEPTED` / `REJECTED` / `EXPIRED`).
- **Files created or modified:**
  - `src/lib/proposals/schema.ts` (created `proposalItemInputSchema`, `proposalsQuerySchema`, `createProposalSchema`, `updateProposalSchema`, and status badge metadata)
  - `src/lib/proposals/service.ts` (created `computeProposalFinancials`, `listProposalCatalogs`, `listProposals`, `getProposalDetail`, `createProposal`, and `updateProposal` with server-side totals, deliverable snapshots, `LeadActivity`, and `AuditLog`)
  - `src/app/api/admin/proposals/route.ts` & `src/app/api/admin/proposals/[id]/route.ts` (created RBAC-guarded `GET`, `POST`, and `PATCH` handlers enforcing `proposals.read`, `proposals.create`, `proposals.update`, and `proposals.archive`)
  - `src/components/admin/proposal-builder-modal.tsx` (created interactive line-item quote builder with auto-filled service/package pricing and 18% GST preset)
  - `src/components/admin/proposals-workspace.tsx` & `src/app/admin/(shell)/proposals/page.tsx` (created `/admin/proposals` directory wrapped in `<Suspense>` + `connection()`)
  - `src/components/admin/proposal-detail-workspace.tsx` & `src/app/admin/(shell)/proposals/[id]/page.tsx` (created `/admin/proposals/[id]` quote preview, status controls, and edit builder)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `2.3s`, TypeScript in `22.7s`, `37/37` routes including `◐ /admin/proposals` and `◐ /admin/proposals/[id]`)
  - Neon Postgres Proposals & math verification via `tsx` → Passed (`PROPOSALS_CHECK_PASSED`: verified `computeProposalFinancials`, `createProposal`, `listProposals`, line-item replacement & `ACCEPTED` transition timestamps + `LeadActivity`, rejecting deletion of accepted proposals with `400`, deleting a `DRAFT` proposal, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/proposals`, `/admin/proposals/test-id`, `GET /api/admin/proposals`, and `GET /api/admin/proposals/test-id` → `307 /login`
- **Known issues:** None. Ready for Task 4.3 (Contracts Lifecycle & Client Activation `/admin/contracts`).

### Task 4.3 — Contracts Lifecycle & Client Activation (`/admin/contracts`)
- **Status:** Completed
- **Description:** Build `/admin/contracts` directory and `/admin/contracts/[id]` detail/signing workflow (`contracts.*`), including one-click conversion from an accepted Proposal into a `Contract` and automatic activation/provisioning of linked `ClientService` records.
- **Files created or modified:**
  - `src/lib/contracts/schema.ts` (created `contractsQuerySchema`, `createContractSchema`, `convertProposalToContractSchema`, `updateContractSchema`, and status badge metadata)
  - `src/lib/contracts/service.ts` (created `listContractCatalogs`, `listContracts`, `getContractDetail`, `createContract`, `convertProposalToContract`, and `updateContract` with `ClientService` provisioning, `signedAt` activation, `Notification`, and `AuditLog`)
  - `src/app/api/admin/contracts/route.ts` & `src/app/api/admin/contracts/[id]/route.ts` (created RBAC-guarded `GET`, `POST`, and `PATCH` handlers enforcing `contracts.*` and finance visibility)
  - `src/app/api/admin/proposals/[id]/convert-contract/route.ts` (created `POST` handler requiring both `proposals.update` and `contracts.create`)
  - `src/app/admin/(shell)/proposals/[id]/page.tsx` & `src/components/admin/proposal-detail-workspace.tsx` (added `Convert to Contract` button & modal with optional Client service provisioning)
  - `src/components/admin/contract-create-modal.tsx`, `src/components/admin/contracts-workspace.tsx`, & `src/app/admin/(shell)/contracts/page.tsx` (created `/admin/contracts` directory wrapped in `<Suspense>` + `connection()`)
  - `src/components/admin/contract-detail-workspace.tsx` & `src/app/admin/(shell)/contracts/[id]/page.tsx` (created `/admin/contracts/[id]` agreement terms editor, `Sign & Activate` workflow, provisioned services list, and restricted invoices summary)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `2.4s`, TypeScript in `25.2s`, `40/40` routes including `◐ /admin/contracts`, `◐ /admin/contracts/[id]`, and `ƒ /api/admin/proposals/[id]/convert-contract`)
  - Neon Postgres Contracts & activation check via `tsx` → Passed (`CONTRACTS_CHECK_PASSED`: verified `convertProposalToContract`, `409 Conflict` duplicate protection, `DRAFT` → `ACTIVE` promoting `PAUSED` `ClientService` records to `ACTIVE` + setting `signedAt`, RBAC `visibility.finance = false` on non-finance roles, `archive`/`restore`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/contracts`, `/admin/contracts/test-id`, `GET /api/admin/contracts`, `GET /api/admin/contracts/test-id`, and `POST /api/admin/proposals/test-id/convert-contract` → `307 /login`
- **Known issues:** None. Stage 4 (Commercial Management) is complete.

---

## Stage 5: Project and Team Management

### Task 5.1 — Projects Directory & Project Detail Workspace (`/admin/projects` & `/admin/projects/[id]`)
- **Status:** Completed
- **Description:** Build `/admin/projects` directory, project creation modal linked to Client / ClientService / Team squad, and `/admin/projects/[id]` workspace with milestones (`ProjectMilestone`), team member assignments (`ProjectMember`), automatic progress calculation, budget RBAC gating (`projects.manage` / `finance.read`), and `AuditLog`.
- **Files created or modified:**
  - `src/lib/projects/schema.ts` (created `projectsQuerySchema`, `createProjectSchema`, `updateProjectSchema`, `createMilestoneSchema`, `updateMilestoneSchema`, `projectMemberSchema`, and status/priority metadata)
  - `src/lib/projects/service.ts` (created `listProjectCatalogs`, `listProjects`, `getProjectDetail`, `createProject`, `updateProject`, `createMilestone`, `updateMilestone`, `manageProjectMember`, and `recalculateProjectProgress`)
  - `src/app/api/admin/projects/route.ts` & `src/app/api/admin/projects/[id]/route.ts` (created RBAC-guarded `GET`, `POST`, and `PATCH` handlers enforcing `projects.*`)
  - `src/app/api/admin/projects/[id]/milestones/route.ts`, `src/app/api/admin/projects/[id]/milestones/[milestoneId]/route.ts`, & `src/app/api/admin/projects/[id]/members/route.ts` (created milestone and squad member API endpoints)
  - `src/components/admin/project-create-modal.tsx`, `src/components/admin/projects-workspace.tsx`, & `src/app/admin/(shell)/projects/page.tsx` (created `/admin/projects` directory wrapped in `<Suspense>` + `connection()`)
  - `src/components/admin/project-detail-workspace.tsx` & `src/app/admin/(shell)/projects/[id]/page.tsx` (created `/admin/projects/[id]` workspace with editable scope, milestones tracker, squad assignment, and tasks snapshot)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `2.5s`, TypeScript in `25.3s`, `43/43` routes including `◐ /admin/projects` and `◐ /admin/projects/[id]`)
  - Neon Postgres Projects, milestones & RBAC verification via `tsx` → Passed (`PROJECTS_CHECK_PASSED`: verified `createProject`, `canSeeBudget = false` masking for `designer_developer`, milestone auto-progress `0%` → `50%`, member add/remove, `archive`/`restore`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/projects`, `/admin/projects/test-id`, `GET /api/admin/projects`, `GET /api/admin/projects/test-id`, and `POST /api/admin/projects/test-id/milestones` → `307 /login`
- **Known issues:** None. Ready for Task 5.2 (Tasks Board, Comments & Recurring Tasks `/admin/tasks`).

### Task 5.2 — Tasks Board, Comments & Recurring Tasks (`/admin/tasks`)
- **Status:** Completed
- **Description:** Build `/admin/tasks` Kanban board & table views (`TODO`, `IN_PROGRESS`, `REVIEW`, `BLOCKED`, `COMPLETED`), internal vs project task creation, assignee/priority/overdue/project filtering, task comments (`TaskComment`), automatic Project `progressPercent` recalculation, and recurring task cycle spawning (`tasks.*`).
- **Files created or modified:**
  - `src/lib/tasks/schema.ts` (created `tasksQuerySchema`, `createTaskSchema`, `updateTaskSchema`, `createTaskCommentSchema`, recurrence rules, and status metadata)
  - `src/lib/tasks/service.ts` (created `listTaskCatalogs`, `listTasks`, `getTaskDetail`, `createTask`, `updateTask` with automatic recurring cycle creation & `recalculateProjectProgress`, and `addTaskComment` with `Notification` + `AuditLog`)
  - `src/app/api/admin/tasks/route.ts`, `src/app/api/admin/tasks/[id]/route.ts`, & `src/app/api/admin/tasks/[id]/comments/route.ts` (created RBAC-guarded `GET`, `POST`, and `PATCH` endpoints enforcing `tasks.*`)
  - `src/components/admin/task-create-modal.tsx`, `src/components/admin/task-detail-modal.tsx`, `src/components/admin/tasks-board.tsx`, `src/components/admin/tasks-workspace.tsx`, & `src/app/admin/(shell)/tasks/page.tsx` (created `/admin/tasks` workspace wrapped in `<Suspense>` + `connection()` with `?projectId` filter support)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `6.1s`, TypeScript in `37.3s`, `45/45` routes including `◐ /admin/tasks`, `ƒ /api/admin/tasks`, `ƒ /api/admin/tasks/[id]`, and `ƒ /api/admin/tasks/[id]/comments`)
  - Neon Postgres Tasks, recurrence & comments check via `tsx` → Passed (`TASKS_CHECK_PASSED`: verified project vs internal tasks, completing a `WEEKLY` recurring task auto-spawning the next cycle, live Project `progressPercent` sync to `50%`, `addTaskComment`, `archive`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/tasks`, `GET /api/admin/tasks`, `GET /api/admin/tasks/test-id`, and `POST /api/admin/tasks/test-id/comments` → `307 /login`
- **Known issues:** None. Ready for Task 5.3 (Time Tracking & Team Workload View).

### Task 5.3 — Time Tracking & Team Workload View (`/admin/projects` / `/admin/tasks` / `/admin/team`)
- **Status:** Completed
- **Description:** Build `TimeEntry` logging APIs and UI across tasks (`/admin/tasks`) and project workspaces (`/admin/projects/[id]`) with billable/non-billable hour tracking, RBAC & ownership guards (`403` when non-managers attempt to log or delete another employee's entries), and a 30-day **Delivery Workload & Logged Time** view inside `/admin/team` (`openTasksCount`, `overdueTasksCount`, `completedTasksCount`, `loggedMinutes30d`, `billableMinutes30d`).
- **Files created or modified:**
  - `src/lib/time-entries/schema.ts` (created `timeEntriesQuerySchema`, `createTimeEntrySchema`)
  - `src/lib/time-entries/service.ts` (created `serializeTimeEntry`, `listTimeEntries`, `createTimeEntry`, `deleteTimeEntry`, `listTeamWorkload`, `TimeEntryServiceError`)
  - `src/app/api/admin/time-entries/route.ts` & `src/app/api/admin/time-entries/[id]/route.ts` (created RBAC + ownership-guarded `GET`, `POST`, and `DELETE` endpoints)
  - `src/lib/tasks/service.ts` & `src/lib/projects/service.ts` (included `timeEntries`, `totalLoggedMinutes`, and `billableMinutes` in task and project detail payloads)
  - `src/components/admin/time-tracker-panel.tsx`, `src/components/admin/task-detail-modal.tsx`, & `src/components/admin/project-detail-workspace.tsx` (created reusable `TimeTrackerPanel` and `formatMinutesAsHours` and integrated them into task modal and project detail workspace)
  - `src/app/admin/(shell)/team/page.tsx` & `src/components/admin/team-manager.tsx` (loaded `listTeamWorkload(30)` and rendered **Delivery Workload & Logged Time (Last 30 Days)** table)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.4s`, TypeScript in `31.8s`, `46/46` routes including `◐ /admin/team`, `ƒ /api/admin/time-entries`, and `ƒ /api/admin/time-entries/[id]`)
  - Neon Postgres Time Tracking & Workload check via `tsx` → Passed (`TIME_WORKLOAD_CHECK_PASSED`: verified self time entry creation, `403` RBAC rejection when logging/deleting for another employee, `listTimeEntries`, `listTeamWorkload(30)`, manager delete, self delete, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/team`, `GET /api/admin/time-entries`, `POST /api/admin/time-entries`, and `DELETE /api/admin/time-entries/test-id` → `307 /login` (`TIME_TRACKING_LIVE_GUARD_PASSED`)
- **Known issues:** None. Stage 5 is complete and ready for Stage 6 upon user approval.

---

## Stage 6: Finance and Billing

### Task 6.1 — Invoices & Client Billing (`/admin/invoices`)
- **Status:** Completed
- **Description:** Build GST-aware client invoicing (`Invoice`, `InvoiceItem`), status lifecycle (`UNPAID`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, `CANCELLED`), client/contract/service linkage (`ClientService` import), printable Tax Invoice preview, and `finance.*` RBAC controls.
- **Files created or modified:**
  - `src/lib/admin-navigation.ts` & `src/components/admin/admin-shell.tsx` (added `Invoices` nav item under `Finance & Growth` with `receipt` icon and `print:hidden` shell print support)
  - `src/lib/invoices/schema.ts` (created `INVOICE_STATUS_VALUES`, `INCOME_TYPE_VALUES`, metadata maps, and Zod schemas `invoicesQuerySchema`, `invoiceItemInputSchema`, `createInvoiceSchema`, `updateInvoiceSchema`)
  - `src/lib/invoices/service.ts` (created `computeInvoiceFinancials`, `listInvoices`, `listInvoiceCatalogs`, `getInvoiceDetail`, `createInvoice`, `updateInvoice` with `AuditLog` entries and payment integrity guards)
  - `src/app/api/admin/invoices/route.ts` & `src/app/api/admin/invoices/[id]/route.ts` (created `finance.*` RBAC-guarded `GET`, `POST`, and `PATCH` endpoints)
  - `src/components/admin/invoice-builder-modal.tsx`, `src/components/admin/invoices-workspace.tsx`, `src/components/admin/invoice-detail-workspace.tsx`, `src/app/admin/(shell)/invoices/page.tsx`, & `src/app/admin/(shell)/invoices/[id]/page.tsx` (created `/admin/invoices` KPI + table workspace, ClientService importer, and `/admin/invoices/[id]` printable Tax Invoice + inline editor)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.0s`, TypeScript in `35.3s`, `49/49` routes including `◐ /admin/invoices`, `◐ /admin/invoices/[id]`, `ƒ /api/admin/invoices`, and `ƒ /api/admin/invoices/[id]`)
  - Neon Postgres Invoices verification via `tsx` → Passed (`INVOICES_CHECK_PASSED`: verified `computeInvoiceFinancials`, `createInvoice`, `updateInvoice`, `mark_overdue`, `listInvoices`, payment-protected `cancel` guard, `archive`/`restore`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/invoices`, `/admin/invoices/test-id`, `GET /api/admin/invoices`, `POST /api/admin/invoices`, and `GET /api/admin/invoices/test-id` → `307 /login` (`INVOICES_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 6.2 (Payments & Receivables Tracking).

### Task 6.2 — Payments & Receivables Tracking (`/admin/payments`)
- **Status:** Completed
- **Description:** Record partial/full client payments against invoices (`Payment`), update `amountPaid`, `balanceDue`, and invoice status (`PARTIALLY_PAID` / `PAID` / `OVERDUE`) atomically inside `db.$transaction`, support payment modes/references (`BANK_TRANSFER`, `UPI`, `CARD`, `CASH`, `CHEQUE`, `RAZORPAY`, `OTHER`), reverse erroneous payments safely, and surface receivables aging (`Current`, `1–30d`, `31–60d`, `60+d`) across `/admin/payments` and `/admin/invoices/[id]`.
- **Files created or modified:**
  - `src/lib/admin-navigation.ts` & `src/components/admin/admin-shell.tsx` (added `Payments` nav item under `Finance & Growth` with `credit-card` icon)
  - `src/lib/payments/schema.ts` (created `PAYMENT_METHOD_VALUES`, `PAYMENT_METHOD_META`, `paymentsQuerySchema`, `createPaymentSchema`)
  - `src/lib/payments/service.ts` (created `listPayments`, `listPaymentCatalogs`, `listOpenReceivableInvoices`, `recordPayment`, `deletePayment`, `PaymentServiceError`)
  - `src/app/api/admin/payments/route.ts` & `src/app/api/admin/payments/[id]/route.ts` (created `finance.*` RBAC-guarded `GET`, `POST`, and `DELETE` endpoints)
  - `src/components/admin/record-payment-modal.tsx`, `src/components/admin/payments-workspace.tsx`, `src/app/admin/(shell)/payments/page.tsx`, `src/components/admin/invoice-detail-workspace.tsx`, & `src/app/admin/(shell)/invoices/[id]/page.tsx` (created `/admin/payments` ledger & aging workspace and integrated `RecordPaymentModal` into invoice details)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.5s`, TypeScript in `34.3s`, `51/51` routes including `◐ /admin/payments`, `ƒ /api/admin/payments`, and `ƒ /api/admin/payments/[id]`)
  - Neon Postgres Payments verification via `tsx` → Passed (`PAYMENTS_CHECK_PASSED`: verified overpayment rejection (`400`), partial payment -> `PARTIALLY_PAID`, receivables aging queue, full settlement -> `PAID`, payment reversal -> `OVERDUE` restoration, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/payments`, `GET /api/admin/payments`, `POST /api/admin/payments`, and `DELETE /api/admin/payments/test-id` → `307 /login` (`PAYMENTS_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 6.3 (Expenses & Salary / Payroll Management).

### Task 6.3 — Expenses & Salary / Payroll Management (`/admin/expenses`, `/admin/payroll`)
- **Status:** Completed
- **Description:** Track agency operating and client/project-allocated expenses (`Expense`, `ExpenseCategory`) under `finance.*` permissions and monthly employee salary runs (`SalaryRecord`) with strict `salaries.read` / `salaries.manage` isolation, duplicate period validation, and payout settlement workflows.
- **Files created or modified:**
  - `src/lib/admin-navigation.ts` & `src/components/admin/admin-shell.tsx` (added `Expenses` and `Payroll` nav links under `Finance & Growth`)
  - `src/lib/expenses/schema.ts` & `src/lib/expenses/service.ts` (created Zod schemas, `listExpenses` with KPIs & category breakdown, `listExpenseCatalogs`, `createExpense`, `updateExpense`, `deleteExpense` with `AuditLog` entries)
  - `src/app/api/admin/expenses/route.ts` & `src/app/api/admin/expenses/[id]/route.ts` (created `finance.*` RBAC-guarded `GET`, `POST`, `PATCH`, `DELETE` endpoints)
  - `src/components/admin/expenses-workspace.tsx` & `src/app/admin/(shell)/expenses/page.tsx` (created `/admin/expenses` KPI, category breakdown, and ledger workspace)
  - `src/lib/payroll/schema.ts` & `src/lib/payroll/service.ts` (created Zod schemas, `computeNetSalary`, `listPayroll`, `listPayrollCatalogs`, `createSalaryRecord`, `updateSalaryRecord`, `deleteSalaryRecord` enforcing `@@unique([employeeId, month, year])` and paid-deletion guard)
  - `src/app/api/admin/payroll/route.ts` & `src/app/api/admin/payroll/[id]/route.ts` (created `salaries.read` / `salaries.manage` RBAC-guarded endpoints)
  - `src/components/admin/payroll-workspace.tsx` & `src/app/admin/(shell)/payroll/page.tsx` (created `/admin/payroll` monthly payroll ledger and modal)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.5s`, TypeScript in `39.9s`, `55/55` routes including `◐ /admin/expenses`, `◐ /admin/payroll`, `ƒ /api/admin/expenses/*`, and `ƒ /api/admin/payroll/*`)
  - Neon Postgres Expenses & Payroll verification via `tsx` → Passed (`EXPENSES_PAYROLL_CHECK_PASSED`: verified expense CRUD, `computeNetSalary`, duplicate `(employeeId, month, year)` `400` guard, `mark_paid`, paid-deletion `400` guard, `mark_pending`, deletion, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/expenses`, `/admin/payroll`, `GET/POST /api/admin/expenses`, and `GET/POST /api/admin/payroll` → `307 /login` (`EXPENSES_PAYROLL_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 6.4 (Financial Summary & Profit/Loss View).

### Task 6.4 — Financial Summary & Profit/Loss View (`/admin/finance`)
- **Status:** Completed
- **Description:** Deliver fiscal-year executive Profit & Loss and cashflow workspace (`/admin/finance`) with strict RBAC isolation (`finance.read` vs `salaries.read`), 12-month cashflow breakdown, revenue mix by `IncomeType`, live receivables/overdue callouts, and top client financial performance.
- **Files created or modified:**
  - `src/lib/finance/service.ts` (created `getFinanceSummary` aggregating yearly invoiced revenue, collected payments, operating expenses, payroll payouts/pending, monthly cashflow, `incomeMix`, and `topClients` with RBAC visibility flags)
  - `src/app/api/admin/finance/route.ts` (created `GET` endpoint accepting `?year=YYYY` and enforcing `finance.read` / `salaries.read` field-level visibility)
  - `src/components/admin/finance-summary-workspace.tsx` & `src/app/admin/(shell)/finance/page.tsx` (created `/admin/finance` P&L workspace wrapped in `<Suspense>` + `connection()`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `6.1s`, TypeScript in `50s`, `57/57` routes including `◐ /admin/finance` and `ƒ /api/admin/finance`)
  - Neon Postgres Finance Summary check via `tsx` → Passed (`FINANCE_SUMMARY_CHECK_PASSED`: verified full visibility P&L math, finance-only `salaries: false` masking, and salaries-only masking)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/finance` and `GET /api/admin/finance` → `307 /login` (`FINANCE_LIVE_GUARD_PASSED`)
- **Known issues:** None. Stage 6 is complete and ready for Stage 7 upon user approval.

---

## Stage 7: Marketing Operations

### Task 7.1 — Campaigns & Client Ad Spend Workspace (`/admin/marketing`)
- **Status:** Completed
- **Description:** Manage multi-platform marketing campaigns (`Campaign`: `META`, `GOOGLE`, `LINKEDIN`, `SEO`, `CONTENT`, `LANDING_PAGE`, `OTHER`), `plannedAdBudget` and reported ad spend (kept strictly separate from YUGCREST agency revenue), status lifecycle, and client/service linkage (`marketing.*`).
- **Files created or modified:**
  - `src/lib/marketing/schema.ts` (created `CAMPAIGN_PLATFORM_VALUES`, `CAMPAIGN_STATUS_VALUES`, metadata maps, and Zod schemas `campaignsQuerySchema`, `createCampaignSchema`, `updateCampaignSchema`)
  - `src/lib/marketing/campaigns.ts` (created `listCampaignCatalogs`, `listCampaigns`, `getCampaignSummary`, `createCampaign`, `updateCampaign` with `AuditLog` entries, date guards, and aggregated metric spend/leads)
  - `src/app/api/admin/marketing/campaigns/route.ts` & `src/app/api/admin/marketing/campaigns/[id]/route.ts` (created `marketing.*` RBAC-guarded `GET`, `POST`, and `PATCH` endpoints)
  - `src/components/admin/campaign-form-modal.tsx`, `src/components/admin/marketing-workspace.tsx`, & `src/app/admin/(shell)/marketing/page.tsx` (created `/admin/marketing` workspace wrapped in `<Suspense>` + `connection()` with ad-spend separation notice, KPI cards, platform/status/client filters, and edit/archive controls)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `7.3s`, TypeScript in `40s`, `59/59` routes including `◐ /admin/marketing`, `ƒ /api/admin/marketing/campaigns`, and `ƒ /api/admin/marketing/campaigns/[id]`)
  - Neon Postgres Campaigns verification via `tsx` → Passed (`CAMPAIGNS_CHECK_PASSED`: verified `createCampaign`, date-order `400` guard, status/budget update, `listCampaigns` filters, `archive`/`restore`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/marketing`, `GET/POST /api/admin/marketing/campaigns`, and `GET /api/admin/marketing/campaigns/test-id` → `307 /login` (`CAMPAIGNS_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 7.2 (Campaign Metrics & Performance Tracking).

### Task 7.2 — Campaign Metrics & Performance Tracking (`/admin/marketing/[id]`)
- **Status:** Completed
- **Description:** Log, edit, and analyze time-series `CampaignMetric` entries (ad spend, impressions, reach, clicks, leads, conversions, attributed client revenue) with automated server calculation of `CPC`, `CTR`, `CPL`, `conversionRate`, `ROAS`, and planned budget utilization (`marketing.*`).
- **Files created or modified:**
  - `src/lib/marketing/schema.ts` & `src/lib/marketing/campaigns.ts` (added `createCampaignMetricSchema`, `updateCampaignMetricSchema`, `computeMetricRatios`, `getCampaignDetail`, `createCampaignMetric`, `updateCampaignMetric`, `deleteCampaignMetric` enforcing `@@unique([campaignId, reportingDate, source])` and `AuditLog` entries)
  - `src/app/api/admin/marketing/campaigns/[id]/metrics/route.ts` & `src/app/api/admin/marketing/metrics/[metricId]/route.ts` (created `marketing.*` RBAC-guarded `GET`, `POST`, `PATCH`, `DELETE` endpoints)
  - `src/components/admin/campaign-detail-workspace.tsx`, `src/app/admin/(shell)/marketing/[id]/page.tsx`, & `src/components/admin/marketing-workspace.tsx` (created `/admin/marketing/[id]` KPI + metrics ledger dashboard and linked it from `/admin/marketing`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `4.8s`, TypeScript in `36.1s`, `60/60` routes including `◐ /admin/marketing/[id]`, `ƒ /api/admin/marketing/campaigns/[id]/metrics`, and `ƒ /api/admin/marketing/metrics/[metricId]`)
  - Neon Postgres Campaign Metrics verification via `tsx` → Passed (`CAMPAIGN_METRICS_CHECK_PASSED`: verified `computeMetricRatios`, `createCampaignMetric`, duplicate `(campaignId, reportingDate, source)` `400` guard, `updateCampaignMetric`, `getCampaignDetail` budget utilization, `deleteCampaignMetric`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/marketing/test-id`, `GET/POST /api/admin/marketing/campaigns/test-id/metrics`, and `PATCH /api/admin/marketing/metrics/test-id` → `307 /login` (`CAMPAIGN_METRICS_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 7.3 (Creative Pipeline & Content Approvals).

### Task 7.3 — Creative Pipeline & Content Approvals (`/admin/marketing`)
- **Status:** Completed
- **Description:** Manage `Creative` assets and content calendar workflow (`IDEA`, `IN_DESIGN`, `REVIEW`, `APPROVED`, `SCHEDULED`, `PUBLISHED`) with format/platform metadata, asset preview URLs, ad copy, review notes, and one-click stage advancement across `/admin/marketing` and `/admin/marketing/[id]` (`marketing.*`).
- **Files created or modified:**
  - `src/lib/marketing/schema.ts` & `src/lib/marketing/creatives.ts` (added `CREATIVE_TYPE_VALUES`, `CREATIVE_STATUS_VALUES`, `creativesQuerySchema`, `createCreativeSchema`, `updateCreativeSchema`, `listCreatives`, `listCreativeCatalogs`, `createCreative`, `updateCreative`, `deleteCreative` with client/campaign alignment and `AuditLog` tracking)
  - `src/app/api/admin/marketing/creatives/route.ts` & `src/app/api/admin/marketing/creatives/[id]/route.ts` (created `marketing.*` RBAC-guarded `GET`, `POST`, `PATCH`, `DELETE` endpoints)
  - `src/components/admin/creatives-pipeline.tsx`, `src/components/admin/marketing-workspace.tsx`, `src/app/admin/(shell)/marketing/page.tsx`, `src/components/admin/campaign-detail-workspace.tsx`, & `src/app/admin/(shell)/marketing/[id]/page.tsx` (created Approval Pipeline board + Content Calendar table view and integrated into both `/admin/marketing` and `/admin/marketing/[id]`)
- **Tests performed:**
  - `npx.cmd next typegen` → Passed
  - `npm.cmd run lint` → Passed
  - `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `7.1s`, TypeScript in `44s`, `61/61` routes including `ƒ /api/admin/marketing/creatives` and `ƒ /api/admin/marketing/creatives/[id]`)
  - Neon Postgres Creatives verification via `tsx` → Passed (`CREATIVES_CHECK_PASSED`: verified cross-client campaign `400` guard, `createCreative`, workflow advancement `IDEA` → `REVIEW` → `PUBLISHED`, `listCreatives` filtering, `deleteCreative`, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `GET/POST /api/admin/marketing/creatives` and `PATCH /api/admin/marketing/creatives/test-id` → `307 /login` (`CREATIVES_LIVE_GUARD_PASSED`)
- **Known issues:** None. Stage 7 is complete and ready for Stage 8 upon user approval.

---

## Stage 8: Analytics, Automation and Deployment

### Task 8.1 — Analytics & Reports Workspace (`/admin/reports`)
- **Status:** Completed
- **Description:** Build cross-module agency reporting across CRM conversion funnel, client delivery SLA/hours, finance P&L/receivables, and marketing ROI with role-scoped visibility, printable report layout, and CSV formula-safe export (`reports.read`, `reports.export`).
- **Files created or modified:**
  - `src/lib/reports/service.ts` (created `resolveReportRange`, `generateAgencyReport` with RBAC pillar masking, and `buildReportCsv` with formula-injection neutralization)
  - `src/app/api/admin/reports/route.ts` & `src/app/api/admin/reports/export/route.ts` (created `reports.read` and `reports.export` endpoints with `AuditLog` tracking on exports)
  - `src/components/admin/reports-workspace.tsx` & `src/app/admin/(shell)/reports/page.tsx` (created `/admin/reports` workspace wrapped in `<Suspense>` + `connection()` with `30d`/`90d`/`ytd`/`365d` switching and CSV download controls)
- **Tests performed:**
  - `npx.cmd next typegen`, `npm.cmd run lint`, and `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.3s`, TypeScript in `50s`, `64/64` routes including `◐ /admin/reports`, `ƒ /api/admin/reports`, and `ƒ /api/admin/reports/export`)
  - Neon Postgres Reports verification via `tsx` → Passed (`REPORTS_CHECK_PASSED`: verified 4-pillar aggregation, CSV formatting, and `finance`/`salaries` isolation for non-finance roles)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/reports`, `GET /api/admin/reports`, and `GET /api/admin/reports/export` → `307 /login` (`REPORTS_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 8.2 (Automations & Recurring Operational Workflows).

### Task 8.2 — Automations & Recurring Operational Workflows (`/admin/automations`)
- **Status:** Completed
- **Description:** Idempotent operational automations (`mark_overdue_invoices`, `sync_contract_expiries`, `expire_stale_proposals`, `task_and_lead_reminders`) with deduplicated 24h/7d `Notification` dispatch, `AuditLog` execution history, manual run controls (`automations.*`), and `CRON_SECRET`-authenticated scheduled trigger (`/api/cron/automations`).
- **Files created or modified:**
  - `src/lib/automations/service.ts` (created `AUTOMATION_RULE_KEYS`, `runAutomationSchema`, `getAutomationsOverview`, `runAutomationRule` with deduplicated notifications and `AuditLog` entries)
  - `src/app/api/admin/automations/route.ts` (created `automations.read` / `automations.manage` guarded `GET` and `POST` endpoints)
  - `src/app/api/cron/automations/route.ts` & `src/proxy.ts` (created `CRON_SECRET` `timingSafeEqual` Bearer-token cron endpoint and allowed it through Neon Auth middleware)
  - `src/components/admin/automations-workspace.tsx` & `src/app/admin/(shell)/automations/page.tsx` (created `/admin/automations` rule cockpit and execution history view)
- **Tests performed:**
  - `npx.cmd next typegen`, `npm.cmd run lint`, and `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `5.9s`, TypeScript in `17.0s`, `67/67` routes including `◐ /admin/automations`, `ƒ /api/admin/automations`, and `ƒ /api/cron/automations`)
  - Neon Postgres Automations verification via `tsx` → Passed (`AUTOMATIONS_CHECK_PASSED`: verified pending scan counts, `mark_overdue_invoices` transitioning past-due invoice to `OVERDUE`, running `"all"` 4 rules, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/automations`, `GET/POST /api/admin/automations` → `307 /login`; unauthenticated `GET /api/cron/automations` → `401` (`AUTOMATIONS_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 8.3 (Document Vault & Client Asset Management).

### Task 8.3 — Document Vault & Client Asset Management (`/admin/documents`)
- **Status:** Completed
- **Description:** Centralize `Document` records across proposals, contracts, invoices, projects, tasks, creatives, reports, clients, and internal assets with category filtering, client/project/contract linking, uploader ownership protection (`403` when non-managers attempt to remove others' files), and `AuditLog` tracking.
- **Files created or modified:**
  - `src/lib/admin-navigation.ts` & `src/components/admin/admin-shell.tsx` (added `Document Vault` nav item under `System` with `folder-open` icon)
  - `src/lib/documents/schema.ts` & `src/lib/documents/service.ts` (created `DOCUMENT_CATEGORY_VALUES`, Zod schemas, `listDocuments`, `listDocumentCatalogs`, `createDocument`, `deleteDocument` with ownership/manager checks)
  - `src/app/api/admin/documents/route.ts` & `src/app/api/admin/documents/[id]/route.ts` (created RBAC-guarded `GET`, `POST`, and `DELETE` endpoints)
  - `src/components/admin/documents-workspace.tsx` & `src/app/admin/(shell)/documents/page.tsx` (created `/admin/documents` vault workspace wrapped in `<Suspense>` + `connection()`)
- **Tests performed:**
  - `npx.cmd next typegen`, `npm.cmd run lint`, and `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `9.0s`, TypeScript in `53s`, `69/69` routes including `◐ /admin/documents`, `ƒ /api/admin/documents`, and `ƒ /api/admin/documents/[id]`)
  - Neon Postgres Documents verification via `tsx` → Passed (`DOCUMENTS_CHECK_PASSED`: verified `createDocument`, `403` non-manager ownership guard, `listDocuments` filters, uploader deletion, and cleanup)
  - Live `next start` check (`http://127.0.0.1:3099`): unauthenticated `/admin/documents`, `GET/POST /api/admin/documents`, and `DELETE /api/admin/documents/test-id` → `307 /login` (`DOCUMENTS_LIVE_GUARD_PASSED`)
- **Known issues:** None. Ready for Task 8.4 (Final End-to-End Verification & Deployment Readiness).

### Task 8.4 — Final End-to-End Verification & Deployment Readiness
- **Status:** Completed
- **Description:** Full static verification, HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), SEO routes (`robots.txt`, `sitemap.xml`), Vercel Cron configuration (`vercel.json`), `.env.example` documentation, Neon DB health verification, and live end-to-end route/auth verification across all public, admin, API, and cron endpoints.
- **Files created or modified:**
  - `next.config.ts` (added global HTTP security headers via `headers()`)
  - `src/app/robots.ts` & `src/app/sitemap.ts` (configured public SEO sitemap and crawler exclusion for `/admin/`, `/api/`, `/login`)
  - `src/proxy.ts` (whitelisted `/robots.txt` and `/sitemap.xml` alongside public routes and `/api/cron/automations`)
  - `vercel.json` & `.env.example` (configured daily `/api/cron/automations` schedule and documented `CRON_SECRET` & `NEXT_PUBLIC_SITE_URL`)
- **Tests performed:**
  - `npx.cmd next typegen`, `npm.cmd run lint`, and `npx.cmd tsc --noEmit` → Passed (exit code `0`)
  - `npm.cmd run build` → Passed (compiled in `6.2s`, TypeScript in `15.4s`, `71/71` routes including `/robots.txt`, `/sitemap.xml`, all public/admin pages, and all APIs)
  - Live `next start` E2E verification (`http://127.0.0.1:3099`) → Passed (`FINAL_E2E_LIVE_VERIFICATION_PASSED`: verified `10` public + SEO routes with security headers, `/api/health` returning `{ ok: true, database: "connected" }`, `20` protected admin pages returning `307 /login`, `19` protected API route groups returning `307 /login`, and `/api/cron/automations` returning `401`)
- **Known issues:** None. All 8 roadmap stages (`Stage 0` through `Stage 8`) are complete and verified.

---

## Stage 9: Connected Agency Management Workflow Upgrade

### Task 9.1 — Database Relations, Centralized Workflow Engine & End-to-End Business Automation
- **Status:** Completed
- **Description:** Connected every YUGCREST admin module into a unified, transactional, event-driven Agency Management System backed by Neon PostgreSQL & Prisma `7.10.1` without rebuilding the public website or breaking existing admin modules.
- **Database Changes & Migration (`20261212100000_connected_agency_workflow_engine`):**
  - Extended `ProposalStatus` (`+REVISED`), `ProjectStatus` (`+PLANNING`), `TaskStatus` (`+CHANGES_REQUESTED`), `InvoiceStatus` (`+DRAFT`, `+ISSUED`).
  - Added enums `MeetingMethod`, `MeetingStatus`, `OnboardingStatus`, `DataSourceType`, `WorkflowEventStatus`, `WorkflowExecutionStatus`, `SeoItemType`.
  - Extended `User` (`notificationPreferences`), `Employee` (`organizedMeetings`, `reviewedTasks`, `assignedCampaigns`), `Notification` (`priority`, `actionUrl`), `Lead` (`meetings`, `convertedClient`), `Client` (`address`, `industry`, `onboarding`, `meetings`, `seoAuditItems`), `Service` (`workflowConfig`, `durationLabel`, `projects`), `Proposal` (`paymentTerms`, `termsAndConditions`, `revisionOfId`, `projects`), `Contract` (`paymentTerms`, `renewalTerms`, `autoRenew`, `signedDocumentUrl`, `projects`), `Project` (`agreedDeliverables`, `timelineLabel`, `proposalId`, `contractId`, `serviceId`, `clientServiceId`, `onboarding`), `ProjectMilestone` (`isBillable`, `billingAmount`, `invoices`), `Task` (`reviewerId`, `reviewFeedback`, `submittedForReviewAt`, `approvedAt`), `Invoice` (`projectId`, `milestoneId`, `paymentTerms`), `Campaign` (`assignedToId`), `CampaignMetric` (`dataSource`).
  - Added models `AgencySetting`, `Meeting`, `ClientOnboarding`, `OnboardingItem`, `WorkflowRule`, `WorkflowEvent`, `WorkflowExecution`, `SeoAuditItem`.
- **Automated Workflows & Architecture (`src/lib/workflows/`, `src/lib/onboarding/`, `src/lib/projects/automation.ts`, `src/lib/activity/service.ts`):**
  - **Enquiry -> CRM Lead (`enquiry.received`):** Validates enquiry, captures `Website` source + service + budget, sets SLA follow-up reminder (`+24h`), assigns least-loaded active sales employee when configured, records timeline & sends filtered notifications.
  - **Meetings -> CRM Timeline & Follow-Up Tasks (`meeting.scheduled`, `meeting.completed`):** Links meetings directly to leads/clients, captures agenda, decisions, notes, next action, and optionally auto-creates follow-up tasks upon explicit human completion.
  - **Proposal Acceptance -> Idempotent Client & Onboarding (`proposal.accepted`):** Marks linked lead `WON`, finds existing non-archived client by email/company/lead or creates a new client record without duplicates, links proposal to client, provisions `ClientService` records preserving agreed proposal pricing, and bootstraps a 10-step `ClientOnboarding` checklist.
  - **Contracts (`contract.signed`):** Separate contract lifecycle with optional signed-contract gating before automatic project creation (`require_signed_contract_for_project` in `AgencySetting`).
  - **Onboarding -> Service-Specific Project, Milestones & Tasks (`onboarding.completed`):** Completing required onboarding items automatically triggers project generation when prerequisites pass (with audited Owner/Admin override support), populating category-specific milestone/task templates (`TECHNOLOGY_DEVELOPMENT`, `DIGITAL_MARKETING`, `BUSINESS_MANAGEMENT`).
  - **Task Review -> Milestone & Project Progress (`task.assigned`, `task.submitted_for_review`, `task.approved`, `task.changes_requested`):** Reviewer sign-off and task completion dynamically recalculate milestone progress percentages and project progress without arbitrary manual overrides.
  - **Milestone Invoicing & Verified Payment Ledger (`payment.received`):** Generates invoices directly from billable milestones, keeps `DRAFT` invoices out of revenue totals, prevents duplicate `referenceNumber` payment submission (`409`), updates balances/statuses (`PARTIALLY_PAID` / `PAID`), and notifies Finance/Owner/Account Manager roles.
  - **Marketing SEO, Analytics, Dashboard, Notifications & Automations Center:** Added SEO Operations (`SeoAuditItem`), `MANUAL` vs `PLATFORM_INTEGRATION` campaign metrics distinction, unified client/project timelines, user notification preferences, `/admin/settings` business rule toggles, role-scoped `My Queue` & expanded Attention Required signals on `/admin/dashboard`, and event-driven Workflow Rules + Execution Recovery (`retryWorkflowExecution`) on `/admin/automations`.
- **Files created or modified (summary):**
  - Schema & Seed: `prisma/schema.prisma`, `prisma/migrations/20261212100000_connected_agency_workflow_engine/migration.sql`, `prisma/seed.ts`.
  - Workflow & Core Services: `src/lib/workflows/{defaults,notifications,settings,engine}.ts`, `src/lib/onboarding/{bootstrap,service}.ts`, `src/lib/projects/{automation,schema,service}.ts`, `src/lib/activity/service.ts`, `src/lib/meetings/{schema,service}.ts`, `src/lib/marketing/seo.ts`, plus updates to `enquiries`, `leads`, `clients`, `proposals`, `contracts`, `catalog`, `tasks`, `invoices`, `payments`, `finance`, `marketing`, `reports`, `dashboard`, and `automations` services.
  - APIs & Admin UI: Added `/api/admin/meetings`, `/api/admin/clients/[id]/onboarding`, `/api/admin/projects/[id]/bill-milestone`, `/api/admin/marketing/seo`, `/api/admin/settings`, plus upgrades across `/admin/dashboard`, `/admin/leads/[id]`, `/admin/clients/[id]`, `/admin/proposals/[id]`, `/admin/contracts/[id]`, `/admin/services`, `/admin/projects/[id]`, `/admin/tasks`, `/admin/marketing`, `/admin/marketing/[id]`, `/admin/reports`, `/admin/settings`, and `/admin/automations`.
