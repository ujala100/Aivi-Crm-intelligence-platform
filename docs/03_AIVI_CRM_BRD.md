# Business Requirements Document (BRD): AIVI Revenue OS v4.0

**Document Status:** Baseline Reference v4.0.1 (Greenfield Build — Review-Hardened)  
**Business Sponsor:** AIVI Intelligence Private Limited (Leadership)  
**Products Covered:** **AIVI Campus OS** (`campus`) & **HackMyWebsite.io** (`hmw`)  
**Delivery Team (7 Interns):** Ujala, Ayushi, Priyanshi, Adnan, Praveen, Vineet, Kiran  
**Governance:** Baseline reference for 7-intern alignment on roles, repo topology, and contracts prior to Leadership sign-off.

---

## 1. Business Purpose & Context

AIVI Intelligence operates two distinct B2B SaaS sales pipelines through one internal sales team:
1. **AIVI Campus OS (`campus`)** — Higher-education institutional SaaS (`INR 99,999` to `INR 4,50,000`/year) targeting TPOs, Principals, Deans, and Directors.
2. **HackMyWebsite.io (`hmw`)** — DevSecOps and agency security SaaS (`INR 18,000` to `INR 1,50,000`/year) targeting SaaS founders, web app builders, and agencies.

Leadership has authorized building **AIVI Revenue OS v4.0 in a new repository from scratch** (no `v3.0.2` codebase or live DB dump is provided). The greenfield `v4.0` platform must eliminate the operational blind spots observed in the `v3.0.2` audit:
- **No Attendance Governance:** Lack of verifiable daily Sign-In, active heartbeat, and Sign-Out tracking.
- **No Dialer/Webhook Layer:** Manual-only call logging with no telephony webhook receiver or recording storage.
- **Imprecise Pipeline Stages:** Missing separation between `Scheduling Demo` vs. `Scheduled Demo`, `MOU Sent` vs. `Follow-up MOU Sent` vs. `MOU Signed`, `Free Pilot Session`, and `Stage 0: Not Interested`.
- **Distorted Funnel Math & Copy Leaks:** `Not Interested` contaminating funnel metrics, `0`-flash KPI states, and Campus OS strings leaking into HackMyWebsite.io.

An **optional future CSV/legacy import** capability will allow historical `v3.0.2` leads to be ingested cleanly if Leadership supplies an export.

---

## 2. Business Objectives & Tightened KPI Formulas

> All account-level KPIs strictly filter `archived_at IS NULL` (active non-archived records only).

| Objective | KPI Name | Exact Formula / Definition | Target |
| :--- | :--- | :--- | :--- |
| **Accountability & Attendance** | Daily Attendance Compliance | `(Reps with valid Sign-In AND Sign-Out on IST date) / (Total active sales reps scheduled on IST date) × 100` | **100%** daily |
| **Punctuality** | On-Time Sign-In Rate | `(Reps with sign_in_at ≤ 10:30:00 IST) / (Total signed-in reps) × 100` | **≥ 95%** |
| **Pipeline Value Accuracy** | Open Pipeline Revenue (`INR`) | `SUM(deal_value_inr) WHERE stage BETWEEN 1 AND 9 AND archived_at IS NULL` *(strictly excludes `Stage 0` and `Stage 10`)* | **0%** Stage 0 contamination |
| **Closed Revenue** | Signed / Won Revenue (`INR`) | `SUM(deal_value_inr) WHERE stage = 10 AND archived_at IS NULL` *(separate tracking for `stage IN (8, 9)` committed/pilot)* | **100%** reconciliation |
| **Conversion Accuracy (Overall)** | Pool-to-Win Conversion (`%`) | `COUNT(stage = 10) / COUNT(stage BETWEEN 1 AND 10) × 100` *(strictly excludes `Stage 0` from denominator)* | **0%** Stage 0 in denominator |
| **Conversion Accuracy (Qualified)** | Qualified Win Rate (`%`) | `COUNT(stage = 10) / COUNT(stage BETWEEN 4 AND 10) × 100` *(measures close rate from Demo Scheduling onward; excludes uncontacted Stage 1 & Stage 0)* | Tracked weekly |
| **Stage Velocity** | Stage-to-Stage Conversion (`%`) | `COUNT(accounts reaching stage N+1) / COUNT(accounts entering stage N for N ∈ [1..9]) × 100` | Monotonic funnel |
| **Rep Productivity** | Daily Call Target Attainment | `COUNT(crm_call_logs WHERE rep_uid = X AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = today_ist) / daily_call_target (default 45) × 100` | **45 calls/day** per rep |
| **System Performance** | Search & Filter Latency | `p95` API + UI render time for Kanban/Table search across `4,000+` accounts per workspace | **< 300ms** |
| **Dialer Readiness** | Webhook Verification Rate | `(HMAC-SHA256 verified & idempotent webhooks processed) / (Total valid provider requests) × 100` | **100%** |
| **Workspace Hygiene** | Cross-Workspace Copy Leaks | Count of `campus`-only strings (`tpo@`, `Dean`, `Uttar Pradesh`) appearing in `hmw` UI/modals | **0** leaks |

---

## 3. Stakeholders & Roles

- **Founder / Super Admin:** Strategic approval, full revenue/pipeline visibility, attendance oversight, role management, dialer/webhook configuration, and final PR sign-off.
- **Admin:** Workspace operations, bulk lead assignment, stalled-lead reclamation, team roster & attendance management, CSV import/export, and 0ms Role View Simulator access.
- **Sales Associates & Interns:** Daily attendance Sign-In/Sign-Out, claiming Stage 1 Open Pool leads, logging calls/DMs, and advancing owned deals through Stages `0–10`.
- **Channel Partners (Attribution Only):** Tagged on accounts (`Direct`, `Grras Solutions`, `Seventh Sense`, `Edunet Foundation`, `Other Partner`) for revenue attribution.
- **7-Intern Engineering/Product Team:** Collaborative execution across frontend, backend, DB, attendance, webhooks, analytics, and UX under Leadership acknowledgment.

---

## 4. Business Rules & Governance

1. **First-Mover Atomic Claiming:** Any active `Stage 1: Start` lead in the Open Pool is visible to all workspace reps. Moving a lead out of Stage 1 executes an atomic database lock (`SELECT ... FOR UPDATE`); the first rep to commit owns `assigned_rep_uid`, and concurrent attempts receive `409 Conflict`.
2. **Optimistic Concurrency Control:** Every account mutation (`PATCH /api/crm/accounts/:id`, stage transitions) must include the client's `version` number. Stale writes fail with `409 Conflict` to prevent silent overwrites.
3. **Stalled Lead Reclamation:** Admins may reclaim leads inactive (`last_activity_at`) for **> 7 days** in active outreach stages (`2–9`) back to `Stage 1: Start` (`assigned_rep_uid = NULL`).
4. **Stage 0 Isolation & Disqualification Rules:**
   - Moving any lead to `Stage 0: Not Interested` requires a non-empty `disqualified_reason` (e.g., `Budget Mismatch`, `Competitor Locked`, `Invalid Contact`, `No Requirement`, `Other`).
   - Leads in Stage 0 are excluded from Open Pipeline Revenue, Conversion Velocity, and Win Rate.
   - Optional `reopen_after_date` supports scheduled cool-off periods **`[DECISION NEEDED: DN-06]`**.
5. **Duplicate Lead Prevention:** Accounts are normalized on `phone_normalized` (E.164/10-digit) and `website_domain` (lowercase root domain) to detect duplicates during manual creation and CSV import **`[DECISION NEEDED: DN-07]`**.
6. **Immutable Call Logs & Soft Delete Only:** `crm_call_logs` and `crm_activity_logs` are append-only (`ON DELETE RESTRICT` against `crm_accounts`). Accounts are **archived (`archived_at`)**, never hard-deleted, so rep credit and audit history are never wiped.
7. **Daily Shift & Attendance Rules:**
   - Sign-In after **10:30:00 AM IST** is automatically classified as `late`.
   - Active client tabs emit a **5-minute heartbeat** updating `last_seen_at`.
   - Explicit **Sign-Out** computes `total_shift_minutes` and presents a daily shift summary.
8. **Zero Autonomous Outbound Dispatch:** The CRM will **never** send automated outbound emails or WhatsApp messages. All outreach requires explicit human action.
9. **Secrets & Audit Governance:** Rotatable dialer HMAC secrets are encrypted at rest (AES-256-GCM) and never exposed in API responses. All stage transitions, claims, reclaims, bulk assigns, and imports are recorded in `crm_activity_logs`; all dialer webhook deliveries are recorded in `crm_webhook_logs` **`[DECISION NEEDED: DN-08]`**.

---

## 5. High-Level Scope & Exclusions

### In Scope (`v4.0` Greenfield)
- New repository build with React 19 + TypeScript + Tailwind + shadcn/ui + TanStack Query, Node/Express (`127.0.0.1:8010`), and PostgreSQL 16.
- Firebase Authentication only (`jose` RS256 JWKS verification; **zero Firestore**).
- 11-stage canonical pipeline (`Stage 0`–`Stage 10`) with Blueprint stage gating, `stage`/`stage_key` DB enforcement, soft delete, and `pg_trgm` `< 300ms` search.
- Daily Attendance module (Sign-In, 10:30 AM IST cutoff, 5-min heartbeat, real-IP capture via `trust proxy`, Sign-Out) + Admin Dashboard + CSV export.
- Dialer-ready webhook ingestion layer (HMAC-SHA256, `±300s` replay protection, composite idempotency keys, encrypted secrets, SSE push) + `tel:` fallback.
- Strictly isolated `campus` and `hmw` workspace configurations, modals, and analytics (Pool-to-Win + Qualified Win Rate).
- Optional CSV/JSON batch import endpoint (`import_batch_id`, `legacy_stage`) for future legacy data ingestion + Admin data integrity health check.

### Out of Scope (`v4.0` — Phase 2 Backlog)
- Direct procurement/billing of a cloud telephony vendor or in-browser WebRTC softphone.
- Automated payment/invoicing (Razorpay/Stripe) inside the CRM.
- Autonomous email sequences or WhatsApp bots.
- Native iOS/Android mobile applications.

---

## 6. Expanded Risk Register

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| **Repo / contract drift across 7 interns** | Medium | High | Lock PostgreSQL 16 DDL, Zod schemas, and FRD/SSE contracts in Phase 0 before feature coding; require PR peer + lead review. |
| **Stage 1 double-claim race condition** | High | Medium | Enforce `BEGIN ... SELECT FOR UPDATE ... COMMIT` on claim transitions; return `409 Conflict` to losing tab. |
| **Silent overwrite on concurrent edits** | Medium | Medium | Enforce `version` optimistic locking on all `PATCH` and stage-change endpoints. |
| **Unverified / replayed / colliding webhooks** | Medium | High | Require HMAC-SHA256 + `±300s` timestamp replay check + composite `idempotency_key` (`${provider}:${external_call_id}:${event_type}`). |
| **Plaintext secret or JWT leakage** | Low | High | AES-256-GCM encryption in `crm_config`, masked `GET` responses, and no raw Firebase JWTs in SSE URL query strings. |
| **Accidental loss of call/audit credit** | Low | High | `ON DELETE RESTRICT` on `crm_call_logs` & `crm_activity_logs` + soft delete (`archived_at`) on `crm_accounts`. |
| **Slow UI/search at 4,000–25,000 leads** | Medium | High | Use partial `pg_trgm` GIN indexes in PostgreSQL 16 + server-side pagination + `stage-counts` + virtualized Kanban/Table. |
| **Duplicate leads polluting pipeline** | High | Medium | Normalize `phone_normalized` & `website_domain` at API/import boundary **`[DECISION NEEDED: DN-07]`**. |
| **Legacy `v3.0.2` CSV import ambiguity** | Medium | Medium | Preserve `legacy_stage` and `import_batch_id`; finalize `5. Warm Lead` mapping before any import **`[DECISION NEEDED: DN-02, DN-03]`**. |
| **Auth/Firestore accidental coupling** | Low | High | Enforce strict rule: Firebase SDK used strictly for ID tokens; `jose` verifies JWT on Express; zero Firestore imports. |

---

## 7. Open Decisions (`[DECISION NEEDED]`)

| ID | Topic | Options / Open Question | Owner(s) |
| :--- | :--- | :--- | :--- |
| **DN-01** | Repository Topology | Monorepo (`apps/web`, `apps/api`, `packages/shared`) vs. separate Frontend & Backend repos. | All 7 Interns + Leadership |
| **DN-02** | Legacy Stage 5 Mapping | Auto-map `v3.0.2` `5. Warm Lead` → `4. Scheduling Demo` vs. manual review queue on optional CSV import. | Priyanshi, Ayushi, Leadership |
| **DN-03** | Legacy Data Cutover | Will Leadership provide a `v3.0.2` CSV export for optional import, or launch `v4.0` with clean seed data? | Adnan, Leadership |
| **DN-04** | Final 7-Intern Role Split | Confirm final module ownership and reviewer pairings among the 7 interns. | All 7 Interns + Leadership |
| **DN-05** | Target Dialer Provider | Which telephony provider (Exotel, Knowlarity, Twilio, custom) will integrate in Phase 2? | Ujala, Leadership |
| **DN-06** | Stage 0 Cool-Off & Re-Open | Default `reopen_after_date` window (30/60/90 days) and whether Associates can re-open Stage 0 or require Admin. | Priyanshi, Kiran, Leadership |
| **DN-07** | Duplicate Lead Policy | Hard-block duplicate `phone_normalized` / `website_domain` (`409`) vs. soft warning + merge. | Adnan, Ayushi |
| **DN-08** | Audit & Webhook Retention | Retention window for `crm_activity_logs` and `crm_webhook_logs` before archival (e.g., 12 months). | Adnan, Kiran |
| **DN-09** | Staging & Production Hosting | Confirm staging domain, VPS/hosting target, and Nginx/SSL cutover checklist. | Adnan, Kiran, Leadership |
