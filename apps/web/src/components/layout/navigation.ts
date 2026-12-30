import type { UserRole } from "@aivi/shared";
import {
  CalendarClockIcon,
  CalendarDaysIcon,
  PhoneCallIcon,
  BookOpenIcon,
  ClipboardCheckIcon,
  ContactIcon,
  FileTextIcon,
  KanbanIcon,
  LayoutDashboardIcon,
  SettingsIcon,
  UsersIcon,
  VideoIcon,
  type LucideIcon
} from "lucide-react";
import { isAdminRole } from "@/lib/access";
import { WORKSPACE_LABELS } from "./workspaceLabels";
import type { Workspace } from "@aivi/shared";

export interface NavItem {
  /** Also the last part of the URL: /campus/<id>. */
  id: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  /** The top bar's main button. Most pages add a lead. */
  primaryAction?: "add_account" | "log_call" | "upload_agreement";
  placement?: "main" | "footer";
  section: "insights" | "work" | "manage" | "system";
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboardIcon, section: "insights" },
  { id: "today", label: "Today", icon: CalendarDaysIcon, primaryAction: "log_call", section: "insights" },
  { id: "pipeline", label: "Pipeline", icon: KanbanIcon, section: "work" },
  { id: "leads", label: "Leads", icon: ContactIcon, section: "work" },
  { id: "calls", label: "Calls", icon: PhoneCallIcon, primaryAction: "log_call", section: "work" },
  { id: "meetings", label: "Meetings", icon: CalendarClockIcon, section: "work" },
  { id: "demos", label: "Demos", icon: VideoIcon, section: "work" },
  { id: "deals", label: "Deals & MOU", icon: FileTextIcon, primaryAction: "upload_agreement", section: "work" },
  { id: "attendance", label: "Attendance", icon: ClipboardCheckIcon, section: "work" },
  { id: "teams", label: "Teams", icon: UsersIcon, adminOnly: true, section: "manage" },
  { id: "playbook", label: "Playbook", icon: BookOpenIcon, placement: "footer", section: "system" },
  { id: "settings", label: "Settings", icon: SettingsIcon, adminOnly: true, placement: "footer", section: "system" }
];

export const NAV_SECTIONS = [
  { id: "insights", label: "Insights" },
  { id: "work", label: "Work" },
  { id: "manage", label: "Manage" },
  { id: "system", label: "System" }
] as const;

export const DEFAULT_PAGE = "dashboard";

/** Display only. The server enforces permissions on every request. */
export function canSeeNavItem(item: NavItem, role: UserRole): boolean {
  return !item.adminOnly || isAdminRole(role);
}

export function getVisibleNavItems(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => canSeeNavItem(item, role));
}

export function getNavLabel(item: NavItem, workspace: Workspace): string {
  if (item.id === "deals") return WORKSPACE_LABELS[workspace].dealsLabel;
  return item.label;
}
