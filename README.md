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

## Team Ownership (8 Interns — Proposed Team Plan Baseline)

| Intern | Primary Area | Owned Paths | Partner (Review/Cover) |
| :--- | :--- | :--- | :--- |
| **Adnan** | Backend Core, DB & CSV Import | `apps/api/src/db/`, `routes/accounts.ts`, `calls.ts`, `health.ts`, `packages/shared/` | Tamaghna |
| **Tamaghna** | Analytics API, CSV Export, CI/Hosting & Backups *(Proposed)* | `apps/api/src/routes/analytics.ts`, CSV export, CI/deployment | Adnan |
| **Kiran** | Auth, Security, Secrets, Role Simulator & Roster | `apps/api/src/middleware/authJwt.ts`, `rbac.ts`, `routes/users.ts` | Ujala |
| **Ujala** | Dialer Webhooks, HMAC Seal, Config & Logs | `apps/api/src/middleware/hmacVerifier.ts`, `routes/webhooks.ts`, `config.ts`, `components/dialer/` | Kiran |
| **Vineet** | Design System, App Shell & Pipeline UI | `apps/web/src/components/layout/`, `components/pipeline/` | Priyanshi |
| **Priyanshi** | Modals, Workspace Copy & Playbook | `apps/web/src/config/workspaces.ts`, `components/modals/`, `docs/` | Vineet |
| **Praveen** | Attendance Module & Admin Attendance Screen | `apps/api/src/routes/attendance.ts`, `components/attendance/`, `components/admin/` | Ayushi |
| **Ayushi** | Full-App QA/E2E, Revenue Dashboard UI & Call Tracker | `tests/`, `apps/web/src/components/dashboard/` | Praveen |

> See [`docs/AIVI Revenue OS v4.0 — Team Plan (8 Interns).md`](./docs/AIVI%20Revenue%20OS%20v4.0%20%E2%80%94%20Team%20Plan%20(8%20Interns).md) and [`docs/AIVI Revenue OS v4.0 — System Architecture (2).md`](./docs/AIVI%20Revenue%20OS%20v4.0%20%E2%80%94%20System%20Architecture%20(2).md) for open decisions (`DN-01`–`DN-14`) awaiting team/Leadership confirmation.

## Non-Negotiable Rules
- **Firebase Auth ONLY** — zero Firestore reads/writes anywhere.
- **Single API instance** while SSE clients/tickets live in memory.
- **Zero autonomous outbound** email or WhatsApp dispatch.
- **Soft delete only** on `crm_accounts` (`archived_at`); call/audit logs use `ON DELETE RESTRICT`.
- **One call = one `crm_call_logs` row** (terminal dialer events only: `completed`, `missed`, `busy`, `failed`).
- **Stage `0` (`Not Interested`)** excluded from Open Pipeline Revenue, Pool-to-Win, and Qualified Win Rate.
- **Never commit `.env`, secrets, or raw Firebase JWTs in URLs.**
