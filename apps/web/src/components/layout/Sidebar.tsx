import { useState } from "react";
import type { Workspace } from "@aivi/shared";
import {
  BookOpenIcon, Building2Icon, CalendarDaysIcon, CheckSquareIcon, ChevronLeftIcon, LogOutIcon,
  ChevronRightIcon, FileSignatureIcon, LayoutDashboardIcon, KanbanIcon, PhoneIcon,
  PresentationIcon, SettingsIcon, SunIcon, UsersRoundIcon
} from "lucide-react";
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
  onNavigate?: () => void;
}

const sectionById: Record<string, string> = {
  dashboard: "Insights", today: "Work", pipeline: "Work", leads: "Work", calls: "Work",
  meetings: "Work", demos: "Work", deals: "Work", attendance: "Manage", teams: "Manage"
};
const icons = {
  dashboard: LayoutDashboardIcon, today: SunIcon, pipeline: KanbanIcon, leads: Building2Icon,
  calls: PhoneIcon, meetings: CalendarDaysIcon, demos: PresentationIcon, deals: FileSignatureIcon,
  attendance: CheckSquareIcon, teams: UsersRoundIcon, playbook: BookOpenIcon, settings: SettingsIcon
};
const sections = ["Insights", "Work", "Manage"];

export function Sidebar({ workspace, pageId, onSignOut, onNavigate }: SidebarProps) {
  const { user } = useSignedInSession();
  const [collapsed, setCollapsed] = useState(false);
  const items = getVisibleNavItems(user.role);

  const renderItem = (item: NavItem) => {
    const Icon = icons[item.id as keyof typeof icons] ?? LayoutDashboardIcon;
    const label = item.id === "leads" ? (workspace === "campus" ? "Colleges" : "Accounts") : item.label;
    return (
      <li key={item.id}>
        <NavLink
          to={`/${workspace}/${item.id}`}
          onClick={onNavigate}
          title={collapsed ? label : undefined}
          className={({ isActive }) => cn(
            "side-link flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isActive ? "bg-nav-active text-nav-active-foreground" : "text-sidebar-foreground hover:bg-accent hover:text-foreground",
            collapsed && "justify-center px-2"
          )}
        >
          <Icon className="size-[18px] shrink-0" aria-hidden />
          {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
          {!collapsed && item.id === "today" && <span aria-hidden="true" className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">18</span>}
        </NavLink>
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col px-3 py-4">
      <div className="mb-4 flex h-11 items-center justify-between gap-2 px-1">
        <Link to={`/${workspace}/${DEFAULT_PAGE}`} onClick={onNavigate} aria-label="Revenue OS overview" className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">R</span>
          {!collapsed && <span className="truncate text-[17px] font-bold tracking-tight text-foreground">Revenue OS</span>}
        </Link>
        <button type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground">
          {collapsed ? <ChevronRightIcon className="size-4" /> : <ChevronLeftIcon className="size-4" />}
        </button>
      </div>
      {!collapsed && <div className="mb-3"><WorkspaceSwitcher workspace={workspace} pageId={pageId} onNavigate={onNavigate} /></div>}
      <nav aria-label="Main" className="min-h-0 flex-1 space-y-4 overflow-y-auto scrollbar-slim">
        {sections.map((section) => {
          const sectionItems = items.filter((item) => sectionById[item.id] === section);
          if (!sectionItems.length) return null;
          return <section key={section} aria-label={section}>
            {!collapsed && <h2 className="side-section px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{section}</h2>}
            <ul className="space-y-0.5">{sectionItems.map(renderItem)}</ul>
          </section>;
        })}
      </nav>
      <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
        <nav aria-label="More" className="space-y-0.5">
          <ul>{items.filter((item) => item.placement === "footer").map(renderItem)}</ul>
        </nav>
        {!collapsed && <UserCard onSignOut={onSignOut} />}
        {!collapsed && <button type="button" onClick={onSignOut} className="w-full rounded-lg px-3 py-2 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground">Sign Out</button>}
        {collapsed && <button type="button" onClick={onSignOut} title="Sign out" aria-label="Sign out" className="grid size-10 w-full place-items-center rounded-xl text-muted-foreground hover:bg-accent"><LogOutIcon className="size-4" /></button>}
      </div>
    </div>
  );
}
