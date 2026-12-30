import { useState } from "react";
import { DownloadIcon } from "lucide-react";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Button } from "@/components/ui/button";
import { isAdminRole } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { exportAccountsCsv } from "./pipelineApi";

export function AccountsExportButton() {
  const workspace = useCurrentWorkspace();
  const { user, getAccessToken, signOut } = useSignedInSession();
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isAdminRole(user.role)) return null;

  async function handleExport() {
    setExporting(true);
    setError(null);
    try {
      await exportAccountsCsv({
        workspace,
        baseUrl: import.meta.env.VITE_API_BASE_URL,
        getAccessToken,
        onUnauthorized: () => void signOut()
      });
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export accounts.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button onClick={() => void handleExport()} disabled={exporting}>
        <DownloadIcon aria-hidden />
        {exporting ? "Preparing CSV…" : "Export CSV"}
      </Button>
      {error && <p className="basis-full text-right text-sm text-destructive" role="alert">{error}</p>}
    </div>
  );
}
