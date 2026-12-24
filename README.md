# AIVI Revenue OS v4.0 — Monorepo

Dual-product B2B Sales CRM for **AIVI Campus OS** (`campus`) and **HackMyWebsite.io** (`hmw`).

> **Status:** Greenfield v4.0 monorepo scaffold built against the review-hardened specs in [`docs/`](./docs/). Final role assignments and open decisions (`DN-01`–`DN-09`) are tracked in [`docs/03_AIVI_CRM_BRD.md`](./docs/03_AIVI_CRM_BRD.md).

## Monorepo Structure

```text
├── apps/
│   ├── api/            # Node.js + Express (127.0.0.1:8010) + pg + jose + PostgreSQL 16
│   └── web/            # Placeholder for React 19 + Vite + Tailwind + shadcn/ui frontend
├── packages/
│   └── shared/         # Canonical 11-stage enum (0–10), Zod schemas, API & SSE contracts
├── docs/               # 01_Overview, 02_PRD, 03_BRD, 04_FRD (v4.0.1 baseline)
├── docker-compose.yml  # Local PostgreSQL 16 + auto-loads 001_init_v4.sql
├── .env.example        # Shared environment template (never commit real secrets)
└── CONTRIBUTING.md     # Branch strategy, PR review rules, and security guardrails
```

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start PostgreSQL 16 (optional Docker):**
   ```bash
   npm run db:up
   ```
   *(Or apply `apps/api/src/db/migrations/001_init_v4.sql` to a local PostgreSQL 16 database named `aivi_revenue_crm`.)*
3. **Configure environment:**
   Copy `.env.example` → `apps/api/.env` and fill in `DATABASE_URL`, `FIREBASE_PROJECT_ID`, and a random 32-byte base64 `CONFIG_ENCRYPTION_KEY`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
4. **Build & run tests:**
   ```bash
   npm run build
   npm run test
   ```
5. **Run the API dev server:**
   ```bash
   npm run dev:api
   ```
   Verify: `GET http://127.0.0.1:8010/api/crm/health`

## Team Ownership (Baseline — Adjustable at Kickoff)

| Intern | Primary Area | Owned Paths |
| :--- | :--- | :--- |
| **Vineet** | Design System & Pipeline UI | `apps/web/src/components/layout/`, `pipeline/` |
| **Kiran** | Auth, Security & QA | `apps/api/src/middleware/authJwt.ts`, `routes/users.ts`, `apps/web/src/components/admin/`, E2E |
| **Adnan** | Backend Core & Database | `apps/api/src/db/`, `routes/accounts.ts`, `calls.ts`, `health.ts`, `packages/shared/` |
| **Praveen** | Attendance Module | `apps/api/src/routes/attendance.ts`, `apps/web/src/components/attendance/` |
| **Ujala** | Dialer Webhooks & Config | `apps/api/src/routes/webhooks.ts`, `config.ts`, `apps/web/src/components/dialer/` |
| **Ayushi** | Analytics & Reporting | `apps/api/src/routes/analytics.ts`, `apps/web/src/components/dashboard/` |
| **Priyanshi** | Workspace Copy & Modals | `apps/web/src/config/workspaces.ts`, `components/modals/`, `docs/` |

## Non-Negotiable Rules
- **Firebase Auth ONLY** — zero Firestore reads/writes anywhere.
- **Zero autonomous outbound** email or WhatsApp dispatch.
- **Soft delete only** on `crm_accounts` (`archived_at`); call/audit logs use `ON DELETE RESTRICT`.
- **Stage `0` (`Not Interested`)** excluded from Open Pipeline Revenue, Pool-to-Win, and Qualified Win Rate.
- **Never commit `.env`, secrets, or raw Firebase JWTs in URLs.**
