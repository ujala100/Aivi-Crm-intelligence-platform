# `apps/web`: Revenue OS frontend

React 19, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui (Radix), Lucide icons, TanStack Query and React Router. Firebase is for sign-in only: never import Firestore.

## Run it

1. From the repo root, run `npm install`.
2. Create `apps/web/.env` containing `VITE_USE_MOCK_AUTH=true`. Git ignores this file.
3. From the repo root, run `npm run dev:web` and open http://localhost:5173.
4. Choose a test user. You don't need Firebase or the API.

The port is fixed at 5173 because the API only accepts requests from there. The test users work only in development and are left out of production builds.

## Checks

Run these from the repo root:

- `npm run typecheck`
- `npm run build`
- `npm test`

## Folders

```text
src/
├── components/
│   ├── ui/          # Shared components. Read DESIGN.md first
│   ├── layout/      # Vineet: app shell, top bar, workspace switcher
│   ├── pipeline/    # Vineet: 11-stage board and leads table
│   ├── attendance/  # Praveen: sign-in, heartbeat, sign-out
│   ├── admin/       # Praveen: admin attendance dashboard (+ Kiran: role simulator, roster)
│   ├── dialer/      # Ujala: webhook settings, click-to-call, recording player
│   ├── dashboard/   # Ayushi: KPI cards, conversion velocity, call tracker
│   └── modals/      # Priyanshi: Add Lead, Contacts, Log Call, Stage 0
├── config/
│   └── workspaces.ts  # Priyanshi: campus and hmw wording
├── contexts/        # Kiran: AuthContext, WorkspaceContext, SSEContext
├── lib/             # API client, query keys, session interface, access helpers
├── mocks/           # Temporary test users. Development only
└── pages/           # Placeholder and message pages
```

Some of these folders don't exist until their owner adds them.

## Replacing the temporary parts

- **Kiran:** replace `src/lib/SessionProvider.tsx` with a provider that supplies the `Session` value from `src/lib/session.ts`, then delete `src/mocks/`.
- **Priyanshi:** move `src/components/layout/workspaceLabels.ts` into `src/config/workspaces.ts`.
