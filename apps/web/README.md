# `apps/web` — Frontend Workspace Placeholder

**Stack (from `docs/02_AIVI_CRM_Redesign_PRD.md`):**
- React 19 + TypeScript (strict) + Vite
- Tailwind CSS + shadcn/ui (Radix primitives) + Lucide Icons
- TanStack Query
- Firebase Authentication (**auth ONLY — zero Firestore imports**)
- `@aivi/shared` workspace package for canonical 11 stages, Zod schemas, pricing slabs, and API types

**Planned Folder Structure:**
```text
src/
├── components/
│   ├── layout/      # Vineet — App shell, responsive header, workspace switcher
│   ├── pipeline/    # Vineet — Virtualized 11-stage Kanban & Table
│   ├── attendance/  # Praveen — Sign-In, heartbeat, Sign-Out, Admin Attendance Dashboard
│   ├── dialer/      # Ujala — Webhook config UI, click-to-call stub, recording player
│   ├── dashboard/   # Ayushi — KPI cards (no 0-flash), Conversion Velocity, Call Tracker
│   ├── modals/      # Priyanshi — Workspace-isolated Add Lead, Contacts, Log Call, Stage 0
│   └── admin/       # Kiran — Role View Simulator, Team Roster hygiene
├── config/
│   └── workspaces.ts  # Priyanshi — Strict campus vs hmw copy isolation
├── contexts/          # Kiran — AuthContext.tsx; WorkspaceContext.tsx; SSEContext.tsx
└── lib/               # apiClient.ts, sseClient.ts (fetch-Bearer or 30s ticket), queryKeys.ts
```
