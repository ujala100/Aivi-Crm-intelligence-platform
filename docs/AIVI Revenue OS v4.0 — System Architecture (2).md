# AIVI Revenue OS v4.0 — System Architecture

Proposed design for team review · Based on the four v4.0.1 documents · 23 December 2026

## Start here

This is the building plan for a sales CRM used by two products, `campus` and `hmw`. The plan has five main ideas:

1. **Check everyone.** Every request must prove who is asking and what they may see.
2. **No overwriting.** If two people change the same lead, the second is told to refresh.
3. **Keep history.** Leads are hidden (archived), not deleted.
4. **Stay fast.** The database is indexed and screens load leads in small pages.
5. **Keep products apart.** College wording and data never appear in `hmw`.

**\[PROPOSED\]** means our suggestion, which still needs approval. **\[DECISION NEEDED\]** means the team has not decided yet. No system is failure-proof, so section 8 lists the tests to pass before release.

### Words used in this document

| Word | Plain meaning |
| --- | --- |
| API (Express) | The server program the app talks to |
| Nginx | The front door that receives all web traffic |
| JWT | A signed login pass from Firebase |
| RBAC | Rules for who can see or do what |
| Zod | A tool that rejects badly formed input |
| SSE | Live updates sent from server to browser |
| Webhook | A message another service (the dialer) sends to us |
| HMAC signature | A secret-based seal proving a message is genuine |
| Idempotency key | A unique label so a repeated message counts once |
| Transaction | Several database changes that all succeed or all fail |

## 1. High-level architecture

The browser talks to Nginx, Nginx passes requests to one server program, and that program saves everything in one database. Firebase only handles login.

**\[PROPOSED\]** Run only one copy of the server program for now. Live updates and some temporary records are held in its memory, so a second copy would not see them.

```mermaid
flowchart TB
  UI["Browser<br/>the app your team uses<br/>(React 19 + TanStack Query)"]
  DIAL["Dialer service<br/>phone calls"]
  FB["Firebase<br/>login only, no Firestore"]
  NG["Nginx: front door<br/>HTTPS, fresh index.html,<br/>no buffering of live updates"]
  subgraph API["Server program (Express, 127.0.0.1:8010, trust proxy = 1)"]
    MW["Security checks"]
    HMAC["Dialer seal check<br/>(HMAC-SHA256)"]
    SVC["Business rules"]
    BUS["Live updates (SSE)"]
  end
  DB[("Database<br/>PostgreSQL 16 + pg_trgm<br/>aivi_revenue_crm")]

  UI -->|log in| FB
  UI -->|requests with login pass| NG
  DIAL -->|sealed call events| NG
  NG --> MW
  NG --> HMAC
  MW -.->|gets public keys to verify logins| FB
  MW --> SVC
  HMAC --> SVC
  SVC -->|save and read| DB
  SVC -->|after saving| BUS
  BUS -->|only what each person may see| NG
  NG -->|live updates| UI
```

## 2. Security-first request and auth pipeline

**In simple words:** like an office building, each visitor passes several checks before reaching the files.

### 2.1 Middleware order

| # | Check | What it does |
| --- | --- | --- |
| 1 | requestId | Gives each request a tracking number |
| 2 | helmet + CORS | Adds browser protections; only approved websites may call, such as `https://crm.aiviintelligence.com` |
| 3 | Rate limit | Stops floods, per IP per minute: webhook 300, sign-in and tickets 20, others 120 |
| 4 | Raw body (webhook only) | Keeps the dialer message exactly as sent, so its seal can be checked |
| 5 | `jose` JWT | Confirms the login pass is genuine and not expired (RS256, issuer, audience) |
| 6 | Active user | The person must be active in `crm_users`; their role comes from there |
| 7 | RBAC | Limits what they can see. **\[PROPOSED\]** also 120 requests per minute per user |
| 8 | Zod | Rejects missing, wrong or unexpected fields |
| 9 | Controller → service | Does the actual work |
| 10 | Error handler | Returns a safe message with no internal details |

The dialer has no login, so its messages go through checks 1–4, then the seal check, then Zod. The health check at `/api/crm/health` is open to anyone and only says whether the system is up.

**What an associate can see:** their own leads, plus unclaimed Stage 1 leads. The server applies this rule everywhere, including searches, counts, reports and live updates:

```sql
(assigned_rep_uid = $me OR (stage = 1 AND assigned_rep_uid IS NULL))
```

Admins and super admins see everything. **\[PROPOSED\]** Everyone except the super admin is limited to their assigned products (`assigned_products`), and only the super admin can create or change admin accounts. The Role View Simulator only changes what is shown on screen, never what the server allows.

### 2.2 Secrets

- Secret settings are locked (encrypted with AES-256-GCM) before they are saved in `crm_config`. The key is `CONFIG_ENCRYPTION_KEY`.
- Each lock uses a fresh random value. **\[PROPOSED\]** Tie it to the setting’s name, so it cannot be copied to another setting.
- The server will not start without a valid key.
- The app can save a secret but never read it back. It only sees `{ hasSecret: true }`.
- Secrets, login passes and tickets are never written to code storage (git) or logs.
- **\[PROPOSED\]** Keep a separate backup of the key. If it is lost, every secret must be entered again.

### 2.3 SSE authentication

- Normal way: the browser sends its login pass in a hidden request header (`Authorization: Bearer`).
- Other way: the browser first asks for a ticket (`POST /api/crm/events/ticket`) that works once and lasts 30 seconds.
- Never put the login pass in a web address, because addresses get logged.
- **\[PROPOSED\]** Cut the live connection when the login expires or the user is deactivated.

### 2.4 Webhook security

1. Each dialer message must carry a seal (`X-AIVI-Signature`) and a time (`X-AIVI-Timestamp`). Messages more than 300 seconds off are refused.
2. The server recreates the seal (HMAC-SHA256) using the shared secret. **\[PROPOSED\]** Seal the time and the message together (`timestamp + "." + rawBody`), so an old message cannot be resent with a new time.
3. The two seals are compared in a way that leaks no clues (`crypto.timingSafeEqual`).
4. A bad message is refused (401) and logged, without blocking the genuine one.
5. Each event gets a unique label, `${provider}:${external_call_id}:${event_type}`, so repeats count once.

```sql
INSERT INTO crm_webhook_logs
  (provider, event_type, external_call_id, idempotency_key, payload,
   signature_valid, replay_check_passed, status)
VALUES ($1,$2,$3,$4,$5,TRUE,TRUE,'received')
ON CONFLICT (idempotency_key) DO UPDATE
  SET status = 'received', error_message = NULL
  WHERE crm_webhook_logs.status = 'failed'
RETURNING id;
-- No row returned: duplicate. Reply 200 ignored_duplicate.
```

All the saving for one message succeeds or fails together. If it fails, the dialer is told to try again. **\[DECISION NEEDED: DN-05\]** The dialer company is not chosen yet, and it may seal messages differently.

**Call-log rules \[PROPOSED\]:**

- One call makes one call record, created when it ends (`completed`, `missed`, `busy` or `failed`). `ringing` and `answered` are only noted, so a call is not counted three times. This changes the PRD.
- Each dialer agent must be linked to a CRM user, using a new field `crm_users.dialer_agent_id`.
- If the phone number matches no lead or several, or the agent is unknown, mark the event `failed`. Never guess.

## 3. Concurrency and data integrity

**In simple words:** when two people act at the same moment, only one wins, and nothing is silently lost. Example: Ujala and Adnan both claim one lead. Ujala’s click arrives first, so she gets it. Adnan is told it is already taken.

### 3.1 Atomic Stage 1 claim: `POST /api/crm/accounts/:id/transition`

```sql
BEGIN;
SELECT stage, assigned_rep_uid, version, phone_normalized, linkedin_url
  FROM crm_accounts
 WHERE account_id = $1 AND archived_at IS NULL
   FOR UPDATE;
-- 1. No row: 404
-- 2. Claim attempt and stage has moved on, or owned by someone else:
--    409 STAGE_CLAIM_CONFLICT
-- 3. version differs: 409 VERSION_CONFLICT
-- 4. Gate fails (10+ digit phone or LinkedIn URL): 422
UPDATE crm_accounts
   SET stage = $2, stage_key = $3, assigned_rep_uid = $4,
       claimed_at = NOW(), last_activity_at = NOW(),
       version = version + 1
 WHERE account_id = $1;
INSERT INTO crm_activity_logs
  (account_id, workspace, actor_uid, action_type, from_stage, to_stage)
VALUES (...);
COMMIT;
-- Publish SSE only after COMMIT succeeds.
```

The lead is locked while it is being claimed. If anything goes wrong, all changes are undone. Time limits (`lock_timeout`, `statement_timeout`) stop requests from waiting forever.

**\[PROPOSED\]** Marking a new lead “Not Interested” records who did it but does not make them its owner. The FRD currently does.

### 3.2 Optimistic locking

```sql
UPDATE crm_accounts SET ..., version = version + 1
 WHERE account_id = $1 AND version = $2 AND archived_at IS NULL;
-- rowCount = 0: 409 VERSION_CONFLICT
```

Every lead has a version number. If someone saved after you opened it, your save is refused and you refresh. An ordinary edit (`PATCH /api/crm/accounts/:id`) **cannot** change the stage, owner, product, version, milestone dates or archive status. These have their own actions.

### 3.3 Stage rules

**\[PROPOSED\]** Associates may move a lead forward or mark it Not Interested. Only an admin may move it backward, move it out of Stage 10, or mark it Stage 8 (signed) or 10 (won). Stage 5 needs a demo date (`demo_scheduled_at`).

### 3.4 Guardrails in the database

The database enforces these rules even if the program has a bug:

- The stage number and stage name must match (`chk_stage_key_match`).
- Not Interested needs a reason (`chk_stage0_reason`).
- The last-updated time is set automatically (`set_updated_at()`).
- A lead with call or activity history cannot be deleted, only archived.
- **\[PROPOSED\]** The program is not allowed to edit or delete history records:

```sql
REVOKE UPDATE, DELETE, TRUNCATE ON crm_call_logs, crm_activity_logs FROM crm_app;
REVOKE DELETE, TRUNCATE ON crm_accounts FROM crm_app;
```

- All SQL is parameterized. `sort` and other identifiers come from fixed allowlists.

### 3.5 Bulk operations and attendance

- **Bulk assign:** all leads change together or none do; lock them in `account_id` order to avoid deadlocks, check the target user is active, increment `version`, log each account.
- **Reclaim:** returns stuck leads to the open pool, checking again that they are still idle. The documents allow Stages 2–9. **\[PROPOSED\]** default to stages 2–4 and skip future `next_callback_at`, so signed MOUs and pilots are not returned to the pool. **\[DECISION NEEDED: DN-10\]**
- **Activity:** **\[PROPOSED\]** stage changes, call logs and matched final dialer events all update `last_activity_at`.
- **CSV/JSON import:** check every row first and list the errors. Save all rows together or none, tagged with one `import_batch_id`, all or nothing. Keep `legacy_stage`.
- **CSV export:** **\[PROPOSED\]** escape cells beginning with `=`, `+`, `-` or `@` so a spreadsheet cannot run them as formulas.
- **Sign-in:** the server computes `date_ist`; `INSERT ... ON CONFLICT (uid, date_ist) DO NOTHING` means signing in twice counts once. **\[PROPOSED\]** derive late/on-time from `sign_in_at`, because sign-out replaces `status = 'late'` with `signed_out`.

## 4. Performance and scalability

Target: p95 under 300ms for search and filter, API plus render. This is a requirement to test, not a measured result.

| Area | How it stays fast |
| --- | --- |
| Filters | Database indexes, like the index of a book |
| Search | A text-search add-on (`pg_trgm`) on name, email, phone and website. **\[PROPOSED\]** Start at 3 characters |
| Lists | 50 leads per page, 200 at most |
| Stage totals | A separate counting request (`/api/crm/accounts/stage-counts`) |
| Boards and tables | Draw only the rows on screen |
| Loading | Show grey placeholders, never a false `0` |
| Live updates | A small signal every 25 seconds keeps the connection open; reconnect after growing pauses |

- Saved screen data is labelled by product and user, and cleared at sign-out.
- **\[PROPOSED\]** After reconnecting, reload the data, because missed updates are not resent.
- **\[PROPOSED\]** When a lead is claimed, tell other associates to remove its card, without sending its details.
- Before release, test with 4,000 leads per product and 25,000 in total, with many users at once.
- Open live connections must not tie up database connections.

## 5. Dual-workspace isolation

**In simple words:** `campus` and `hmw` share the system but behave like two separate offices.

| Layer | `campus` | `hmw` |
| --- | --- | --- |
| Add action and contact | Add College; Dean / TPO / Principal | Add Lead; Founder / CTO / Agency Owner |
| Email placeholder | `tpo@college.edu.in` | `founder@startup.com` |
| Specific fields | `state_region` required, no default | `tech_stack`, `security_score`, `missing_headers_count` |
| Pricing (INR) | 99,999; 1,79,999; 2,49,999 (default); 4,50,000 | 18,000 (default); 59,988; 1,50,000 |

- **Server:** always knows which product a request is for. For an existing lead, it reads this from the lead itself.
- **Wording:** all product text is kept in one file, `workspaces.ts`.
- **Input checks:** each product has its own allowed fields and prices.
- **Pop-up forms:** clear when you switch product.
- **Live updates:** filtered on the server.
- **Tests:** the build fails if `hmw` shows `tpo@`, `Dean`, `Uttar Pradesh` or `institution.edu`.

### Analytics

```sql
SELECT
  COALESCE(SUM(deal_value_inr) FILTER (WHERE stage BETWEEN 1 AND 9),0) AS open_pipeline,
  COALESCE(SUM(deal_value_inr) FILTER (WHERE stage = 10),0) AS won_revenue,
  100.0 * COUNT(*) FILTER (WHERE stage = 10)
    / NULLIF(COUNT(*) FILTER (WHERE stage BETWEEN 1 AND 10),0) AS pool_to_win,
  100.0 * COUNT(*) FILTER (WHERE stage = 10)
    / NULLIF(COUNT(*) FILTER (WHERE stage BETWEEN 4 AND 10),0) AS qualified_win
FROM crm_accounts
WHERE workspace = $1 AND archived_at IS NULL;
-- Append the RBAC predicate for associates.
```

Open pipeline is the value of deals in Stages 1–9. Won revenue is Stage 10. Not Interested and archived leads are left out. **\[PROPOSED\]** Also show a win rate that counts deals lost after a demo, otherwise the rate looks too good. **\[DECISION NEEDED: DN-11\]**

## 6. Folders and 7-intern boundaries

**In simple words:** each intern has their own folders, so people rarely edit the same file.

Assumes the recommended monorepo **\[DECISION NEEDED: DN-01\]**. Owners are the proposed split **\[DECISION NEEDED: DN-04\]**.

| Path | Owner | Contents |
| --- | --- | --- |
| `packages/shared/` | Adnan; Priyanshi reviews | Stage enum, Zod schemas, error codes, event types |
| `apps/api/src/db/` | Adnan | Pool, numbered migrations, seeds |
| `apps/api/src/middleware/` | Kiran; Ujala owns `hmacVerifier.ts` | Auth, RBAC, rate limit |
| `apps/api/src/routes/accounts.ts`, `calls.ts`, `health.ts` | Adnan | Pipeline, calls, integrity |
| `routes/users.ts` **\[PROPOSED\]** | Kiran | Roster and roles |
| `routes/attendance.ts` | Praveen | Attendance API |
| `routes/webhooks.ts`, `config.ts`, `dialer.ts` | Ujala | Dialer |
| `routes/analytics.ts` | Ayushi | KPIs |
| `services/` | Same owner as the calling route | `sseBus.ts`, `stageBlueprint.ts` and `importCsv.ts` are Adnan’s; `cryptoSecrets.ts` is Ujala’s |
| `web/components/layout/`, `pipeline/` | Vineet | Shell, Kanban, Table |
| `web/components/attendance/`, `admin/` | Praveen | Sign-in, admin views |
| `web/components/dialer/` | Ujala | Dial button, recordings |
| `web/components/dashboard/` | Ayushi | Charts, call tracker |
| `web/components/modals/`, `web/config/workspaces.ts` | Priyanshi | Copy and gating prompts |
| `web/contexts/`, `web/lib/`, `tests/` | Kiran for auth and E2E; Vineet for the rest | API client, query keys, SSE |

**Dependency rules**

- Code flows one way: `routes → services → db`. The web app never imports server code.
- Parts share data types through the `shared` folder, not by reaching into each other’s tables.
- Changes to shared code, database changes or the main server file need a second reviewer.
- Work in small branches (`feat/<intern>-<module>`), merge into `dev`, and protect `main`.

These rules reduce merge conflicts but cannot rule them out. Adnan carries the most, so name a backup.

## 7. Top 10 failure modes: never do this

| Never do this | What goes wrong | Do this instead |
| --- | --- | --- |
| Claim a lead without locking it | Two reps think it is theirs | Lock, check the owner, refuse the second |
| Save without checking the version | One edit erases another | Refuse out-of-date saves |
| Let an edit change any field | Fake wins, skipped checks | Allow only listed fields |
| Hide data only on screen | Reps read others’ leads | Check permission on the server every time |
| Delete or edit history | Rep credit is lost | Archive; block history changes |
| Put secrets in logs or web addresses | Accounts or webhooks get faked | Encrypt, mask, use tickets |
| Leave time out of the seal | Old messages get replayed | Seal time and message together |
| Count each call event as a call | Call numbers are inflated | One record per finished call |
| Reclaim late-stage deals | Signed or pilot deals are reset | Limit the stages (DN-10) |
| Forget which product is asked for | Campus data shows in HMW | Require the product everywhere and test it |

## 8. Pre-merge and pre-production checklist

**In simple words:** do not release until every box is ticked with proof. A code such as 401 means not logged in, 403 not allowed, 409 someone else got there first, and 422 a rule was not met.

An item passes only with a test or recorded evidence. Any failure blocks release.

**Every pull request**

- [ ] Type check, lint, Vitest and Playwright pass; no secrets detected in the diff.
- [ ] New endpoints have JWT, active-user, RBAC and Zod tests.
- [ ] SQL is parameterized; migrations apply to an empty and an existing database.

**Auth and secrets**

- [ ] Missing or expired JWT gives 401; inactive user gives 403.
- [ ] Associate cannot read, edit or receive events for another rep’s Stage 2–10 lead.
- [ ] No Firestore import anywhere; no plaintext secret in responses, logs or git.

**Database and concurrency**

- [ ] Two different users claim one lead: one 200, one 409.
- [ ] Stale `version` gives 409; mismatched `(stage, stage_key)` is rejected.
- [ ] API role cannot update or delete logs; a failed bulk operation changes nothing.
- [ ] Stage gating returns 422 as the FRD describes; reclaim leaves protected stages alone.

**Webhooks and SSE**

- [ ] Bad signature or stale timestamp gives 401; resend gives `ignored_duplicate`.
- [ ] `ringing` and `completed` both process; exactly one call row results.
- [ ] Used or expired ticket gives 401; no JWT in any URL or access log.
- [ ] Events arrive through Nginx without buffering and recover after an API restart.

**Attendance, workspace, performance**

- [ ] 10:30:00 IST is present and 10:30:01 is late.
- [ ] Stored IP is the client’s, and a forged `X-Forwarded-For` does not change it.
- [ ] No Campus strings in HMW; KPI figures match seeded data.
- [ ] p95 under 300ms at 4,000 per workspace, with results recorded at 25,000.

**Outbound, infrastructure, recovery**

- [ ] No email or WhatsApp sending library, job or trigger exists.
- [ ] HTTPS only; port 8010 unreachable from outside; `index.html` is not cached.
- [ ] **\[PROPOSED\]** Encrypted off-server backup taken, and a restore actually tested.
- [ ] **\[PROPOSED\]** Backup before each migration; previous build redeployable; rollback steps rehearsed.
- [ ] Staging, hosting and SSL checklist confirmed **\[DECISION NEEDED: DN-09\]**.

## Open decisions

DN-01 to DN-09 come from the BRD. DN-10 onward are **\[PROPOSED\]** additions.

| ID | Question | Safe default until decided |
| --- | --- | --- |
| DN-01 | Repository layout | Monorepo |
| DN-02 | Legacy `5. Warm Lead` mapping | Manual review queue |
| DN-03 | Will a legacy export be provided? | Seed data only |
| DN-04 | Intern roles and reviewers | Proposed split |
| DN-05 | Dialer provider | Stub and `tel:` fallback |
| DN-06 | Stage 0 cool-off and reopen rights | Admin only |
| DN-07 | Duplicate leads: block or warn | Warn. A hard block also needs unique indexes and a scope rule |
| DN-08 | Audit and webhook log retention | Delete nothing; also decide recording and personal-data rules |
| DN-09 | Hosting and cutover | No production release |
| DN-10 | Reclaimable stages | 2–4 |
| DN-11 | Loss-aware win rate | Show alongside the BRD metrics |
| DN-12 | Signed payload and dialer agent mapping | As in section 2.4 |
| DN-13 | Who may move backward or mark Won | Admin only |
| DN-14 | Backup frequency and acceptable data loss | Set before production |
