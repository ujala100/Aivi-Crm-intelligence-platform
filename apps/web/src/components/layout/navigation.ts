import type { UserRole } from "@aivi/shared";
import {
  CalendarClockIcon,
  CalendarDaysIcon,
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

export interface NavItem {
  /** Also the last part of the URL: /campus/<id>. */
  id: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  /** The top bar's main button. Most pages add a lead. */
  primaryAction?: "add_account" | "log_call" | "upload_agreement";
  placement?: "main" | "footer";
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboardIcon },
  { id: "today", label: "Today", icon: CalendarDaysIcon, primaryAction: "log_call" },
  { id: "follow-ups", label: "Follow-ups", icon: CalendarClockIcon, primaryAction: "log_call" },
  { id: "leads", label: "Leads", icon: ContactIcon },
  { id: "pipeline", label: "Pipeline", icon: KanbanIcon },
  { id: "demos", label: "Demos", icon: VideoIcon },
  { id: "meetings", label: "Meetings", icon: CalendarClockIcon },
  { id: "deals", label: "Deals & MOU", icon: FileTextIcon, primaryAction: "upload_agreement" },
  { id: "attendance", label: "Attendance", icon: ClipboardCheckIcon },
  { id: "teams", label: "Teams", icon: UsersIcon, adminOnly: true },
  { id: "playbook", label: "Playbook", icon: BookOpenIcon, placement: "footer" },
  { id: "settings", label: "Settings", icon: SettingsIcon, adminOnly: true, placement: "footer" }
];

export const DEFAULT_PAGE = "dashboard";

/** Display only. The server enforces permissions on every request. */
export function canSeeNavItem(item: NavItem, role: UserRole): boolean {
  return !item.adminOnly || isAdminRole(role);
}

export function getVisibleNavItems(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => canSeeNavItem(item, role));
}
