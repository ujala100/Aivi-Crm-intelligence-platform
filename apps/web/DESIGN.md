# Design system

Use these pieces so every screen looks and behaves the same. The colours were sampled from the Figma screenshots, so they are close rather than exact.

## Rules

1. Use a component from `src/components/ui/` before writing your own.
2. Use colour names such as `bg-primary`, never hex codes. The values are in `src/index.css`.
3. Stage names, plans and partners come from `@aivi/shared`. Don't type them by hand.
4. Never show Campus wording in `hmw`.
5. While data loads, show `Skeleton`. Never show `0` or the other workspace's data.
6. Give every icon-only button an `aria-label`.
7. If you open a `Dialog` or `Sheet` without its `Trigger`, use `onCloseAutoFocus` to return focus to the button. `AppShell.tsx` has an example.

## Colours

| Class | Use it for |
| --- | --- |
| `bg-primary` | The main button, active tabs, selected items |
| `bg-card` | Cards, inputs, menus |
| `bg-secondary` | Soft lavender areas |
| `bg-table-header` | Table header rows (already in `TableHeader`) |
| `bg-nav-active` | The current sidebar item only |
| `text-muted-foreground` | Secondary text |
| `text-destructive` | Overdue dates and errors |

The design's light magenta is hard to read on pink, so active navigation text uses a darker one.

## Components

| Component | Notes |
| --- | --- |
| `Button` | Variants: `default`, `outline`, `secondary`, `ghost`, `destructive`, `link`. One `default` button per area. |
| `Input`, `Select` | Always give them a label or `aria-label`. |
| `Checkbox` | Selecting rows. Always give it an `aria-label` or a label. |
| `Dialog` | Pop-up forms. Needs a `DialogTitle` and a `DialogDescription`. |
| `Sheet` | Side drawers. Needs a `SheetTitle` and a `SheetDescription`. |
| `DropdownMenu` | Short lists of actions. |
| `Table` | Scrolls sideways by itself on small screens. |
| `Card` | `variant="highlight"` is the magenta card. Use one per screen at most. |
| `Badge` | Variants: `neutral`, `purple`, `pink`, `blue`, `green`, `amber`, `red`. |
| `Tabs` | The purple pill switcher, for swapping panels. |
| `ToggleGroup` | Looks the same, for a choice that filters the page. |
| `toast` | `import { toast } from "@/components/ui/toast"`, then `toast.success("Lead saved")`. |
| `Skeleton` | Grey-lavender loading blocks. |

## Text and spacing

- Font: Inter. Body text is `text-sm`, small text is `text-xs`.
- Page title: set by the top bar, so don't add another `h1`. Start your page at `h2`.
- Cards: `p-5` inside, `gap-4` between.

## Adding your page

1. Build it in your own folder, such as `src/components/dashboard/`.
2. In `src/App.tsx`, add a `Route` for it above the placeholder list.
3. Read the workspace with `useCurrentWorkspace()` and the user with `useSignedInSession()`.
4. Load data with `useApiClient()` and a key from `src/lib/queryKeys.ts`.

Check your page at 375px and 1440px wide, and by keyboard only.
