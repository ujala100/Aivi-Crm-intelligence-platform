import type { Workspace } from "@aivi/shared";
import { LogOutIcon } from "lucide-react";
import { Link, NavLink } from "react-router";
import { useSignedInSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { DEFAULT_PAGE, getVisibleNavItems, type NavItem } from "./navigation";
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
        {item.label}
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
        Revenue <span className="text-primary">OS</span>
      </Link>
      <WorkspaceSwitcher workspace={workspace} pageId={pageId} onNavigate={onNavigate} />
      <nav aria-label="Main">
        <ul className="space-y-1">{items.filter((item) => item.placement !== "footer").map(renderItem)}</ul>
      </nav>
      <div className="mt-auto space-y-3">
        <ul className="space-y-1">
          {items.filter((item) => item.placement === "footer").map(renderItem)}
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
