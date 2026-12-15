# YUGCREST — Digital Growth, Business Management & Technology Platform

YUGCREST is a unified public business website and interconnected internal Agency Management System built with Next.js App Router, TypeScript, Tailwind CSS v4, Prisma, and Neon PostgreSQL.

## Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript (strict)
- **Database & ORM:** PostgreSQL (Neon) + Prisma (`@prisma/adapter-pg`, `pg`)
- **Authentication:** Neon Managed Auth (`@neon/auth`) + role-based access control (`7` roles, `58` permissions)
- **Styling & UI:** Tailwind CSS v4, `shadcn/ui`, `lucide-react`
- **Validation:** Zod

## Key Modules

- **Public Website (`src/app/(public)`):** Home, Services (`/services`), Business Management (`/business-management`), Development (`/development`), Portfolio (`/portfolio`), About (`/about`), and Consultation Lead Capture (`/contact` -> `/api/enquiries`).
- **Admin Dashboard (`src/app/admin/(shell)`):** Connected CRM Leads & Meetings, Proposals & Contracts, Clients & Automated Onboarding, Services & Packages, Projects/Milestones/Tasks with Review Flow, Team & Payroll, Invoices/Payments/Expenses/Finance, Marketing Campaigns/Creatives/SEO, Reports & Exports, Settings & RBAC, Documents, and Event-Driven Workflow Automations.

## Scripts

```bash
npm run dev           # Start development server
npm run build         # Production build
npm run start         # Start production server
npm run lint          # Run ESLint
npm run db:seed       # Seed baseline roles, permissions, departments, categories, rules
npm run create-owner  # Create or promote an owner user
```

See [docs/PROGRESS.md](./docs/PROGRESS.md) for architecture and implementation logs.
