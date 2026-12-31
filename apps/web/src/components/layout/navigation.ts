import type { UserRole } from "@aivi/shared";
import {
  CalendarDaysIcon,
  ClipboardCheckIcon,
  ContactIcon,
  FileSignatureIcon,
  FileTextIcon,
  KanbanIcon,
  LayoutDashboardIcon,
  PhoneIcon,
  PresentationIcon,
  SettingsIcon,
  SunIcon,
  UsersRoundIcon,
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
  { id: "dashboard", label: "Overview", icon: LayoutDashboardIcon },
  { id: "today", label: "Today", icon: SunIcon, primaryAction: "log_call" },
  { id: "pipeline", label: "Pipeline", icon: KanbanIcon },
  { id: "leads", label: "Leads", icon: ContactIcon },
  { id: "calls", label: "Call log", icon: PhoneIcon, primaryAction: "log_call" },
  { id: "meetings", label: "Meetings", icon: CalendarDaysIcon },
  { id: "demos", label: "Demos", icon: PresentationIcon },
  { id: "deals", label: "Deals & MOU", icon: FileSignatureIcon, primaryAction: "upload_agreement" },
  { id: "attendance", label: "Attendance", icon: ClipboardCheckIcon },
  { id: "teams", label: "Team", icon: UsersRoundIcon, adminOnly: true },
  { id: "playbook", label: "Playbook", icon: FileTextIcon, placement: "footer" },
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
