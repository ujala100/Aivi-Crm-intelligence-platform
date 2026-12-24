# Contributing Guide — AIVI Revenue OS v4.0

## Branch Strategy
```text
main  (protected — production cutover, Founder/Leadership approval required)
  └── dev  (integration branch — PR review required)
        └── feat/<intern>-<module>  (e.g., feat/adnan-accounts-claim)
```

- Never push directly to `main`.
- Keep PRs small and scoped to your owned module to avoid merge conflicts.
- Every PR requires **your partner review** (see `README.md`). Database, security, and shared-type changes also need **Adnan** or **Kiran**.
- Only **Adnan** merges database migrations, with **Tamaghna** as cover.
- Raise blockers the same day instead of waiting.

## Shared Contracts First
Before changing API response shapes, stage enums, or Zod schemas, update `packages/shared/` and run:
```bash
npm run build
npm run test
```

## Security Checklist Before Opening a PR
- [ ] No `.env`, API keys, HMAC secrets, or Firebase service accounts committed.
- [ ] Zero Firestore SDK imports (`firebase/firestore`, `firebase-admin/firestore`).
- [ ] All SQL queries are parameterized (`$1, $2, ...`) — never string-concatenated.
- [ ] Every mutating account query uses `version = version + 1` optimistic locking and checks `archived_at IS NULL`.
- [ ] Stage 1 claim transitions run inside `withTransaction` with `SELECT ... FOR UPDATE`.
- [ ] No raw Firebase ID Tokens placed in URL query strings (use `fetch`-Bearer or `/api/crm/events/ticket`).
- [ ] Secrets stored in `crm_config` use `encryptSecret` (AES-256-GCM with `config_key` as AAD) and are masked on `GET`.
- [ ] Webhook HMAC verifies `${timestamp}.${rawBody}` (`timingSafeEqual`), and unverified/replayed requests store `idempotency_key = NULL`.
- [ ] CSV exports escape cells via `escapeCsvCell` (blocks spreadsheet formula injection).
- [ ] Zero autonomous email/WhatsApp sending code.
