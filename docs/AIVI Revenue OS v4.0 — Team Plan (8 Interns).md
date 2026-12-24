# AIVI Revenue OS v4.0 — Team Plan (8 Interns)

Proposed · 23 December 2026 · Based on PRD v4.0.2

Every intern has one main area, one partner who reviews and covers it, and clear folders. Items marked **\[PROPOSED\]** change the PRD and need team and Leadership approval.

## Who does what

| Intern | Main job | Works in | Partner |
| --- | --- | --- | --- |
| Adnan | Database, core server, lead claiming, version checks, CSV import, data health check | `apps/api/src/db/`, account and call routes | Tamaghna |
| Tamaghna | **\[PROPOSED\]** Analytics API, CSV export, automated build checks, hosting and backups | analytics routes, deployment setup | Adnan |
| Kiran | Login, permissions, secret protection, role simulator, team roster | security middleware, user routes | Ujala |
| Ujala | Dialer connection, webhook and seal check, dialer settings and logs | webhook, dialer and config routes | Kiran |
| Vineet | Design system, app layout, pipeline board and table | `components/layout/`, `components/pipeline/` | Priyanshi |
| Priyanshi | Pop-up forms, separate wording for `campus` and `hmw`, playbook | `components/modals/`, `config/workspaces.ts` | Vineet |
| Praveen | Attendance, sign-in and sign-out, admin attendance screen | attendance routes, `components/attendance/`, `components/admin/` | Ayushi |
| Ayushi | Testing of the whole app, revenue dashboard screens, daily call tracker | `tests/`, `components/dashboard/` | Praveen |

## Changes from PRD v4.0.2

- **\[PROPOSED\]** Tamaghna gets a defined role instead of general “Engineering & Platform Support”.
- **\[PROPOSED\]** The analytics API and CSV export move from Ayushi to Tamaghna. Ayushi can then focus on testing and dashboard screens.
- **\[PROPOSED\]** Ujala builds the webhook seal check and Kiran reviews it, so it has one owner.

## Work by phase

| Phase | What happens | Led by | Done when |
| --- | --- | --- | --- |
| 0. Agree | Settle open fixes, database design and API rules | All 8 | Leadership signs off |
| 1. Foundation | Database, login, app layout, build checks | Adnan, Kiran, Vineet, Tamaghna | Login and health check work |
| 2. Pipeline | Board, stages, claiming, call logs, forms | Adnan, Vineet, Priyanshi | Two people claim one lead and only one wins |
| 3. Attendance and dialer | Sign-in, webhook, live updates | Praveen, Ujala | Late cutoff and seal checks pass tests |
| 4. Numbers and release | Dashboards, import, export, full testing, staging | Ayushi, Tamaghna, Adnan | All tests pass and Leadership reviews |

Ayushi writes tests from Phase 1 onward, not only at the end. Each owner also writes the basic tests for their own code.

## Fix before coding

| Problem in the v4.0.2 database design | Owner |
| --- | --- |
| DMs and emails cannot be logged | Adnan |
| Audit log rejects system and settings events | Adnan |
| Rejected webhooks can block genuine ones | Ujala |
| Dialer calls are not linked to a user, and one call may count three times | Ujala |
| Stale leads with no activity date are missed | Adnan |
| Unscanned leads show zero missing headers | Adnan, with Priyanshi |
| Reclaim has no stage limit | Adnan, decided by the team |

## Team rules

- Work on a branch named `feat/<intern>-<module>` and merge into `dev`. Keep `main` protected.
- Your partner reviews every merge. Database, security and shared-type changes also need Adnan or Kiran.
- Only Adnan merges database changes, with Tamaghna as cover.
- Raise a blocker the same day instead of waiting.
- No secrets in code, chat or documents.
