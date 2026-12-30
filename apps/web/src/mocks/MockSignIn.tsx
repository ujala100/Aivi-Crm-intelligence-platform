// TODO(Kiran): temporary. Delete with mockAuth.tsx.
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { SessionUser } from "@/lib/access";
import { getAllowedWorkspaces } from "@/lib/access";
import { ROLE_LABELS } from "@/lib/roles";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";

interface MockSignInProps {
  users: readonly SessionUser[];
  onSelect: (uid: string) => void;
}

export function MockSignIn({ users, onSelect }: MockSignInProps) {
  return (
    <main className="grid min-h-dvh place-items-center bg-page-glow p-4">
      <Card className="w-full max-w-md p-6">
        <Badge variant="amber">Development only</Badge>
        <h1 className="mt-3 text-2xl font-semibold">
          Revenue <span className="text-primary">OS</span>
        </h1>
        <p className="mt-1 text-muted-foreground">Choose a test user to continue.</p>
        <ul className="mt-5 space-y-2">
          {users.map((user) => (
            <li key={user.uid}>
              <button
                type="button"
                onClick={() => onSelect(user.uid)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-input p-3 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>
                  <span className="block font-medium">{user.fullName}</span>
                  <span className="block text-xs text-muted-foreground">
                    {getAllowedWorkspaces(user)
                      .map((workspace) => WORKSPACE_LABELS[workspace].productName)
                      .join(", ")}
                  </span>
                </span>
                <Badge variant={user.role === "associate" ? "neutral" : "purple"}>{ROLE_LABELS[user.role]}</Badge>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
