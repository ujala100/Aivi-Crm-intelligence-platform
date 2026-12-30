# `apps/web`: Revenue OS frontend

React 19, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui (Radix), Lucide icons, TanStack Query and React Router. Firebase is for sign-in only: never import Firestore.

## Run it

1. From the repo root, run `npm install`.
2. Create `apps/web/.env` containing `VITE_USE_MOCK_AUTH=true`. Git ignores this file.
3. From the repo root, run `npm run dev:web` and open http://localhost:5173.
4. Choose a test user. You don't need Firebase or the API.

The port is fixed at 5173 because the API only accepts requests from there. The test users work only in development and are left out of production builds.

## Sample mode and live mode

Pipeline and Leads work in two modes:

- **Sample mode:** development with `VITE_USE_MOCK_AUTH=true`. Shows invented leads and a "Sample data" badge. Changes aren't saved.
- **Live mode:** everything else, including every production build. Uses the API at `VITE_API_BASE_URL` and needs a real sign-in. The root `.env.example` lists the settings.

In live mode the server filters, sorts, counts and decides which stage changes are allowed. Search for `TODO(Vinith)` to find what is hidden until the API supports it.

## Admin actions on leads

Only `admin` and `super_admin` see these. The server checks the role again.

| Action | Where | What it does |
| --- | --- | --- |
| Archive | Lead cards and table rows | Hides one lead. The app can't bring it back |
| Assign to rep | Leads, after selecting rows | Gives up to 500 leads to one active associate, all or none |
| Reclaim stalled | Pipeline and Leads | Sends stalled leads in the whole workspace back to Stage 1 with no rep |

Reclaim always uses the server's defaults, kept in `src/components/pipeline/reclaim.ts`: stages 2 to 4, more than 7 days without activity, and no future callback. The "up to" number in its dialog can be higher than the result, because the counts API can't leave out leads with a future callback or no rep.

## Checks

Run these from the repo root:

- `npm run typecheck`
- `npm run build`
- `npm test`

Move `apps/web/.env` aside before running the tests, because some sign-in tests fail when it exists.

## Folders

```text
src/
├── components/
│   ├── ui/          # Shared components. Read DESIGN.md first
│   ├── layout/      # Vinith: app shell, top bar, workspace switcher
│   ├── pipeline/    # Vinith: 11-stage board and leads table
│   ├── attendance/  # Praveen: sign-in, heartbeat, sign-out
│   ├── admin/       # Praveen: admin attendance dashboard (+ Kiran: role simulator, roster)
│   ├── dialer/      # Ujala: webhook settings, click-to-call, recording player
│   ├── dashboard/   # Ayushi: KPI cards, conversion velocity, call tracker
│   └── modals/      # Priyanshi: Add Lead, Contacts, Log Call, Stage 0
├── config/
│   └── workspaces.ts  # Priyanshi: campus and hmw wording
├── contexts/        # Kiran: AuthContext, WorkspaceContext, SSEContext
├── lib/             # API client, query keys, session interface, access helpers
├── mocks/           # Temporary test users. Sample mode only
└── pages/           # Placeholder and message pages
```

Some of these folders don't exist until their owner adds them.

## Replacing the temporary parts

- **Kiran:** replace `src/lib/SessionProvider.tsx` with a provider that supplies the `Session` value from `src/lib/session.ts`, then delete the test users from `src/mocks/`.
- **Priyanshi:** move `src/components/layout/workspaceLabels.ts` into `src/config/workspaces.ts`.
