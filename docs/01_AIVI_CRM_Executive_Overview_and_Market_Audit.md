# AIVI Revenue OS v4.0 — Executive Overview, Baseline Audit & Kickoff Guide

**Prepared For:** Leadership & Engineering/Product Intern Team  
**Document Status:** Baseline Reference v4.0.1 (Greenfield Build — Review-Hardened)  
**Target Products:** **AIVI Campus OS** (`campus` — Higher-Ed Pipeline) & **HackMyWebsite.io** (`hmw` — Cyber & Agency Pipeline)  
**Intern Team (7 Members):** Ujala, Ayushi, Priyanshi, Adnan, Praveen, Vineet, Kiran  
**Governance Model:** The 7 interns align on final role split, repository topology, and API/schema contracts before **Founder / Leadership sign-off**.

---

## 1. Executive Summary

AIVI Intelligence operates a dual-product B2B sales motion across **AIVI Campus OS** (higher-education institutions) and **HackMyWebsite.io** (cybersecurity & agency/SaaS leads). A read-only audit of the legacy `v3.0.2` CRM (which held **3,997 Campus OS leads** and **325 HackMyWebsite.io leads**, totaling **4,322 accounts**) alongside a 10-CRM market benchmark identified critical gaps in **attendance governance, dialer/webhook readiness, 11-stage pipeline precision, concurrency safety, and workspace isolation**.

Leadership has confirmed that **AIVI Revenue OS v4.0 will be built in a brand-new repository from scratch** (no `v3.0.2` codebase or live database dump is provided). Any historical records from `v3.0.2` will only be ingested via an **optional future CSV/legacy import** pipeline if Leadership provides an export.

This document consolidates:
1. **Baseline `v3.0.2` Read-Only Audit Findings** (what `v4.0` must fix by design).
2. **10-CRM Market Benchmark & Priority Enterprise Gaps**.
3. **7-Intern Ownership Matrix & Kickoff Checklist**.
4. **Suggested Repository Structure, Phased Roadmap, and In-Scope vs. Phase 2 Table**.

---

## 2. Baseline Audit Findings (`v3.0.2` Read-Only Reference)

### 2.1 Observed Workspaces & Pricing Slabs
- **Workspace 1 — AIVI Campus OS (`campus`)**:
  - Observed volume in audit: `3,997` college leads (`Open Pipeline: 9.92 Cr`, `Callbacks Due: 264`, `Rotting Leads: 250`).
  - Pricing Slabs: Starter (`INR 99,999`), Growth (`INR 1,79,999`), Pro Flagship (`INR 2,49,999`), University Enterprise (`INR 4,50,000`).
- **Workspace 2 — HackMyWebsite.io (`hmw`)**:
  - Observed volume in audit: `325` cyber/agency leads with tech stack tags (`Cursor`, `Lovable`, `Next.js`, `Supabase`, `WordPress`, `Shopify`, `React`, `Vercel`).
  - Pricing Slabs: Builder Pro Annual (`INR 18,000`), Agency White-Label Pro (`INR 59,988`), Enterprise DevSecOps (`INR 1,50,000`).

### 2.2 Critical Gaps `v4.0` Must Eliminate
1. **No Attendance Module:** `v3.0.2` lacked Sign-In / Sign-Out / shift tracking; presence was inferred only from manual call logs.
2. **No Dialer or Webhook Infrastructure:** Phone links were plain `tel:` anchors with zero webhook endpoints, call recording storage, or idempotent call sync.
3. **Imprecise Pipeline Stages & Count Mismatch:** UI rendered 8 stages while playbook text claimed 7; lacked explicit separation for `Scheduling Demo` vs. `Scheduled Demo`, `MOU Sent` vs. `Follow-up MOU Sent` vs. `MOU Signed`, `Free Pilot Session`, and `Stage 0: Not Interested`.
4. **Cross-Workspace Copy Leaks (Campus OS → HMW):** HMW forms leaked `tpo@college.edu.in`, hardcoded `"Uttar Pradesh"`, `official@institution.edu`, `"Name of Dean, TPO, or Principal"`, and `"0 security headers missing"` alongside a `42/100` score.
5. **UI/UX Duplication & Overflow:** Workspace Switcher and Role Simulator were duplicated across sidebar and header; search bar collapsed to `"Se"` on narrow desktop viewports.
6. **KPI Flash & Funnel Math Bug:** Workspace switching briefly flashed `0` KPIs; `Conversion Velocity` erroneously rolled `Not Interested` into active funnel/win-rate calculations.
7. **Data Hygiene:** Duplicate rep accounts (`Rishi`) and unlisted reps (`Kusum`) appearing in leaderboard views.

---

## 3. Competitive Benchmark: 10 Leading Sales CRMs vs. AIVI CRM

| CRM Platform | Core Strength | Enterprise Feature Highlights | Native AI / Automation | Target `v4.0` Capability |
| :--- | :--- | :--- | :--- | :--- |
| **Salesforce Sales Cloud** | Enterprise hierarchy & governance | Territory management, CPQ, custom objects, RBAC, audit logs, ERP webhooks | Agentforce | Strict RBAC, full `crm_activity_logs` audit trail, webhook event bus |
| **HubSpot Sales Hub** | Inbound + intuitive UX | Email sequences, meeting schedulers, doc tracking, SLA alerts | Breeze AI | Clean workspace-isolated UX, structured callback alarms |
| **Zoho CRM** | High configurability at low cost | Process Blueprints (stage gating), Canvas UI, telephony bridges | Zia AI | Strict 11-stage Blueprint gating & telephony webhook bridge |
| **Pipedrive** | Visual pipeline velocity | Drag-and-drop deals, rotting lead indicators, activity-based selling | Pipedrive AI | Virtualized Kanban (`< 300ms` filter at 4,000+ leads), stage counts, rotting flags |
| **Freshsales** | Fast inside-sales deployment | Built-in phone/email, sales cadences, territory routing | Freddy AI | Click-to-call adapter stub + structured call disposition capture |
| **Close** | High-velocity outbound dialing | Cloud/power dialer, call recording/transcription | Close AI | Inbound dialer webhook, `duration_sec`, `recording_url` playback |
| **LeadSquared** | High-volume EdTech/B2B field ops | Auto-assignment, **rep check-in & attendance**, rule-based routing | LeadSquared AI | **Daily Attendance (10:30 AM IST cutoff, 5-min heartbeat, Sign-Out)** |
| **Monday Sales CRM** | Cross-functional handoffs | Sales-to-onboarding handoff, visual dashboards | Monday AI | Clean `MOU Signed` → `Free Pilot Session` → `Final Stage` handoff |
| **Copper** | Google Workspace native | Zero-entry capture, auto contact creation | Copper AI | Clean demo scheduling stage tracking (`Scheduling` vs. `Scheduled` + `demo_link`) |
| **Insightly** | Sales + post-sale delivery | Relational linking, milestone tracking | Insightly AI | Milestone timestamps (`demo_scheduled_at`, `mou_sent_at`, `pilot_started_at`) |

---

## 4. Team Segregation & Ownership (7 Interns — Baseline)

> **Note:** Final module ownership and reviewer pairings will be confirmed by the 7 interns during Kickoff prior to Leadership sign-off `[DECISION NEEDED: DN-04]`. All route paths below use the canonical `/api/crm/*` backend prefix defined in `04_AIVI_CRM_FRD.md`.

| Intern Name | Proposed Primary Role | Proposed Owned Modules | Key Deliverables |
| :--- | :--- | :--- | :--- |
| **Vineet** | **Frontend Lead — Design System & Pipeline UI** | Design system, app shell, virtualized 11-stage Kanban & Table views | De-duplicated responsive header, virtualized Kanban/Table (`< 300ms` at 4,000+ leads), stage-count badges, Lead Cards. |
| **Kiran** | **Auth, Security & QA Automation Lead** | Firebase Auth (`jose` RS256), Role Simulator, Team Roster hygiene, Vitest + Playwright | Auth guard, 0ms Role View Simulator, secret-masking & rate-limit checks, E2E concurrency/gating/SSE tests. |
| **Adnan** | **Backend Core & Database Lead** | PostgreSQL 16 schema, `/api/crm/accounts/*`, `/api/crm/accounts/:id/calls`, `/api/crm/accounts/import`, `/api/crm/health/integrity`, SSE bus | Greenfield 7-table DDL (soft delete, `ON DELETE RESTRICT`, `stage`/`stage_key` check, triggers, `pg_trgm`), `SELECT FOR UPDATE` claim, optimistic lock (`version`), bulk assign, optional CSV import. |
| **Praveen** | **Attendance Module & Admin Dashboard Lead** | `/api/crm/attendance/*`, Sign-In/Sign-Out modals, Admin Attendance Dashboard | 10:30 AM IST late cutoff, 5-min heartbeat, shift summary Sign-Out, `trust proxy` real-IP logging, Admin Attendance table & CSV export. |
| **Ujala** | **Dialer Integration, Webhooks & Automation Lead** | `/api/crm/webhooks/dialer`, `/api/crm/webhooks/logs`, `/api/crm/dialer/initiate`, `/api/crm/config/dialer`, HMAC-SHA256 verifier | HMAC + replay protection, encrypted-at-rest secrets, composite `idempotency_key`, click-to-call stub with `tel:` fallback, recording player. |
| **Ayushi** | **Analytics, Funnel Metrics & Reporting Lead** | `/api/crm/analytics/summary`, Revenue Dashboard, Conversion Velocity, Call Tracker, CSV Import/Export | Stage-0-excluded funnel & win-rate math (Pool-to-Win + Qualified), skeleton loaders (no `0`-flash), `45 calls/day` tracker, Mode A/B CSV export. |
| **Priyanshi** | **Product UX, Dual-Workspace Copy & Modals Lead** | Workspace config (`campus` vs. `hmw`), Modals, Playbook & UAT docs | Zero cross-workspace copy leaks, Blueprint stage-gating prompts, `Stage 0` reason modal, Team Playbook. |

---

## 5. 7-Intern Kickoff Checklist

- [ ] **K1 — Confirm Role & Module Ownership** `[DECISION NEEDED: DN-04]`: Finalize primary/backup owners for all 7 modules and reviewer pairings.
- [ ] **K2 — Finalize Repo Topology** `[DECISION NEEDED: DN-01]`: Agree on Monorepo vs. Separate Repos and initialize the new Git repository with `main` (protected) ← `dev` ← `feat/<intern>-<module>`.
- [ ] **K3 — Lock Contracts Before Coding**: Sign off on PostgreSQL 16 DDL (PRD §6), API envelope/endpoints/SSE auth (FRD §1–2, §5), and 11-stage transition rules (FRD §4).
- [ ] **K4 — Environment & Auth Setup**: Provision local PostgreSQL 16, configure Firebase Auth project (Auth only, zero Firestore), and share `.env.example` (including `CONFIG_ENCRYPTION_KEY`, no committed secrets).
- [ ] **K5 — Confirm Legacy Import Scope** `[DECISION NEEDED: DN-02, DN-03]`: Confirm with Leadership whether a `v3.0.2` CSV export will be provided later and how `5. Warm Lead` should map.
- [ ] **K6 — Leadership Sign-Off Gate**: Submit 1-page kickoff alignment summary (roles, repo structure, contracts, open `DN-*` decisions) for Founder / Leadership approval before Sprint 1 merge.

---

## 6. Suggested Monorepo Structure `[DECISION NEEDED: DN-01]`

If the team selects a **monorepo** (recommended for shared TypeScript types, Zod schemas, and stage constants):

```text
aivi-revenue-os-v4/
├── apps/
│   ├── web/                      # React 19 + TS + Vite + Tailwind + shadcn/ui + TanStack Query
│   │   ├── src/
│   │   │   ├── components/       # layout/, pipeline/, attendance/, dialer/, dashboard/, modals/, admin/
│   │   │   ├── config/           # workspaces.ts (strict campus vs hmw isolation)
│   │   │   ├── contexts/         # AuthContext.tsx, WorkspaceContext.tsx, SSEContext.tsx
│   │   │   └── lib/              # apiClient.ts, queryKeys.ts, sseClient.ts
│   │   └── tests/                # Vitest + Playwright E2E
│   └── api/                      # Node.js + Express (127.0.0.1:8010) + pg + jose
│       ├── src/
│       │   ├── db/               # pool.ts, migrations/001_init_v4.sql, seeds/
│       │   ├── middleware/       # authJwt.ts (jose), rbac.ts, rateLimit.ts, hmacVerifier.ts
│       │   ├── routes/           # accounts.ts, calls.ts, attendance.ts, webhooks.ts, analytics.ts, config.ts, health.ts
│       │   ├── services/         # sseBus.ts, stageBlueprint.ts, cryptoSecrets.ts, importCsv.ts
│       │   └── utils/            # normalize.ts, istDate.ts, errors.ts
│       └── tests/                # Vitest API & concurrency integration tests
├── packages/
│   └── shared/                   # Shared TS types, 11-stage enum, Zod validation schemas, API error codes
├── docs/                         # 01_Overview, 02_PRD, 03_BRD, 04_FRD, Playbook
└── package.json                  # Workspace scripts (dev, build, lint, test)
```

> If the team chooses **separate repos** instead of a monorepo, `apps/web/src/config/workspaces.ts` simply maps to `src/config/workspaces.ts` in the frontend repo, and `packages/shared/` is published or mirrored cleanly via versioned contract files.

---

## 7. Phased Delivery Roadmap (Greenfield `v4.0`)

| Phase | Focus | Key Deliverables | Exit Gate |
| :--- | :--- | :--- | :--- |
| **Phase 0: Alignment** | Kickoff & Contracts | Role split, repo init, PostgreSQL 16 DDL, Zod/API/SSE contracts | Leadership sign-off |
| **Phase 1: Core Foundation** | DB, Auth & Shell | 7-table DDL + triggers + `pg_trgm` indexes, Firebase `jose` JWT, `trust proxy`, RBAC, de-duplicated App Shell, `workspaces.ts` | Auth + health + empty workspace render |
| **Phase 2: Pipeline & Concurrency** | 11-Stage CRM Core | Virtualized Kanban/Table, `stage-counts`, atomic `SELECT FOR UPDATE` claim, Blueprint gating, optimistic lock, `bulk-assign`, Call Logs | 2-tab race test passes (`409 Conflict`) |
| **Phase 3: Attendance & Webhooks** | Governance & Dialer | Sign-In/Heartbeat/Sign-Out, Admin Attendance Dashboard, `/api/crm/webhooks/dialer` HMAC + composite idempotency, encrypted config, SSE | Late cutoff (`10:30 IST`), HMAC `401`, & multi-event webhook verified |
| **Phase 4: Analytics, Import & QA** | Dashboards & Cutover | Stage-0-excluded funnel, `0`-flash fix, optional CSV import, `/health/integrity`, full Playwright E2E suite, staging cutover | All QA criteria green + Leadership PR review |

---

## 8. In-Scope (`v4.0`) vs. Phase 2 Backlog

| Capability | `v4.0` Greenfield Scope | Phase 2 Backlog |
| :--- | :--- | :--- |
| **Dual-Workspace UI (`campus` & `hmw`)** | **In Scope** — 100% isolated configs, forms, and pitches | Custom per-tenant white-label theming |
| **11-Stage Pipeline & Blueprint Gating** | **In Scope** — Stages `0–10`, atomic claim, optimistic locking, soft delete | Automated workflow builder UI |
| **Attendance (Sign-In/Heartbeat/Sign-Out)** | **In Scope** — 10:30 AM IST cutoff, 5-min heartbeat, real-IP capture, CSV export | Biometric / geofenced mobile check-in |
| **Dialer Webhook & Click-to-Call Layer** | **In Scope** — HMAC-SHA256 receiver, encrypted secrets, `crm_webhook_logs`, `tel:` fallback | Live cloud telephony vendor billing & in-browser WebRTC softphone |
| **Analytics & Daily Call Tracker** | **In Scope** — Stage-0-excluded funnel (Pool-to-Win + Qualified), KPIs, `45 calls/day` tracker | AI call transcription & sentiment scoring |
| **Legacy `v3.0.2` Data Ingestion** | **Optional** — CSV/JSON import endpoint (`import_batch_id`, `legacy_stage`) | Automated live DB-to-DB sync |
| **Outbound Communications** | **Strictly Excluded** — Zero autonomous outbound email or WhatsApp | User-triggered email/WhatsApp templates (with explicit opt-in) |
| **Billing & Mobile Apps** | **Out of Scope** — Responsive web SPA only | Razorpay/Stripe invoicing; native iOS/Android apps |
