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
  "side-link flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0";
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
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-3 pt-5 pb-4">
      <Link
        to={`/${workspace}/${DEFAULT_PAGE}`}
        onClick={onNavigate}
        className="side-name mx-auto rounded-md px-2 text-xl font-bold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <img src="/favicon.svg" width="26" height="26" alt="" className="inline-block" />
        Revenue <span className="text-primary">OS</span>
      </Link>
      <WorkspaceSwitcher workspace={workspace} pageId={pageId} onNavigate={onNavigate} />
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto">
        <p className="side-section">Work</p>
        <ul className="space-y-0.5">{items.filter((item) => item.placement !== "footer").map(renderItem)}</ul>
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
