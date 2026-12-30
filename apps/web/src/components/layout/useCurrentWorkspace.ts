// TODO(Kiran): WorkspaceContext can replace this hook. The URL is the source of truth today.
import type { Workspace } from "@aivi/shared";
import { createContext, useContext } from "react";

export const CurrentWorkspaceContext = createContext<Workspace | null>(null);

/** The workspace in the URL, already checked against the user's access by AppShell. */
export function useCurrentWorkspace(): Workspace {
  const workspace = useContext(CurrentWorkspaceContext);
  if (!workspace) throw new Error("useCurrentWorkspace must be used inside AppShell.");
  return workspace;
}
