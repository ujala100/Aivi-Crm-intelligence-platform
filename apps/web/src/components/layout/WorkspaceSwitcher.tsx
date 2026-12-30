import type { Workspace } from "@aivi/shared";
import { Link } from "react-router";
import { getAllowedWorkspaces } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { WORKSPACE_LABELS } from "./workspaceLabels";

interface WorkspaceSwitcherProps {
  workspace: Workspace;
  pageId: string;
  onNavigate?: () => void;
}

export function WorkspaceSwitcher({ workspace, pageId, onNavigate }: WorkspaceSwitcherProps) {
  const { user } = useSignedInSession();
  const allowed = getAllowedWorkspaces(user);

  if (allowed.length < 2) {
    return (
      <p className="rounded-lg bg-secondary px-3 py-2 text-center text-xs font-medium text-secondary-foreground">
        {WORKSPACE_LABELS[workspace].productName}
      </p>
    );
  }

  return (
    <nav aria-label="Workspace" className="grid grid-cols-2 gap-1 rounded-lg border bg-secondary p-1">
      {allowed.map((option) => (
        <Link
          key={option}
          to={`/${option}/${pageId}`}
          aria-current={option === workspace ? "true" : undefined}
          onClick={onNavigate}
          className={cn(
            "rounded-md px-2 py-1.5 text-center text-xs font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring",
            option === workspace
              ? "bg-card text-primary shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {WORKSPACE_LABELS[option].productName}
        </Link>
      ))}
    </nav>
  );
}
