import { WORKSPACES, type UserRole, type Workspace } from "@aivi/shared";

/** The user object returned by `GET /me`. */
export interface SessionUser {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  assignedProducts: string[];
}

export function isWorkspace(value: string | undefined): value is Workspace {
  return (WORKSPACES as readonly string[]).includes(value ?? "");
}

export function isAdminRole(role: UserRole): boolean {
  return role === "super_admin" || role === "admin";
}

/**
 * Workspaces to show this user. Same rule as the API: a super_admin sees every
 * workspace, everyone else only their assignedProducts. Display only; the server
 * enforces access.
 */
export function getAllowedWorkspaces(user: Pick<SessionUser, "role" | "assignedProducts">): Workspace[] {
  if (user.role === "super_admin") return [...WORKSPACES];
  return WORKSPACES.filter((workspace) => user.assignedProducts.includes(workspace));
}
