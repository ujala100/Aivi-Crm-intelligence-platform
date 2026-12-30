import type { Workspace } from "@aivi/shared";
import { LogOutIcon } from "lucide-react";
import { Link, NavLink } from "react-router";
import { useSignedInSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { DEFAULT_PAGE, getNavLabel, getVisibleNavItems, NAV_SECTIONS, type NavItem } from "./navigation";
import { UserCard } from "./UserCard";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

interface SidebarProps {
  workspace: Workspace;
  pageId: string;
  onSignOut: () => void;
  /** Lets the phone drawer close after a choice. */
  onNavigate?: () => void;
}

const itemClass =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0";
const idleClass = "text-sidebar-foreground hover:bg-accent";

export function Sidebar({ workspace, pageId, onSignOut, onNavigate }: SidebarProps) {
  const { user } = useSignedInSession();
  const items = getVisibleNavItems(user.role);

  const renderItem = (item: NavItem) => (
    <li key={item.id}>
      <NavLink
        to={`/${workspace}/${item.id}`}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(itemClass, isActive ? "bg-nav-active text-nav-active-foreground" : idleClass)
        }
      >
        <item.icon aria-hidden />
        {getNavLabel(item, workspace)}
      </NavLink>
    </li>
  );

  return (
    <div className="m-3 flex h-[calc(100%-1.5rem)] flex-col gap-5 overflow-y-auto rounded-3xl border border-border bg-sidebar px-4 pt-6 pb-4 shadow-lg">
      <Link
        to={`/${workspace}/${DEFAULT_PAGE}`}
        onClick={onNavigate}
        className="mx-auto rounded-md px-2 text-2xl font-medium tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <img src="/revenue-os-mark.svg" width="26" height="26" alt="" className="inline-block align-middle" /> Revenue <span className="text-primary">OS</span>
      </Link>
      <WorkspaceSwitcher workspace={workspace} pageId={pageId} onNavigate={onNavigate} />
      <nav aria-label="Main" className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {NAV_SECTIONS.filter((section) => section.id !== "system").map((section) => {
          const sectionItems = items.filter((item) => item.section === section.id);
          if (!sectionItems.length) return null;
          return (
            <section key={section.id} aria-label={section.label}>
              <h2 className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{section.label}</h2>
              <ul className="space-y-1">{sectionItems.map(renderItem)}</ul>
            </section>
          );
        })}
      </nav>
      <div className="mt-auto space-y-3 border-t border-border/70 pt-3">
        <ul className="space-y-1">
          {items.filter((item) => item.section === "system").map(renderItem)}
          <li>
            <button type="button" onClick={onSignOut} className={cn(itemClass, idleClass)}>
              <LogOutIcon aria-hidden />
              Sign Out
            </button>
          </li>
        </ul>
        <UserCard onSignOut={onSignOut} />
      </div>
    </div>
  );
}
