// TODO(Priyanshi): temporary. Move these into src/config/workspaces.ts and delete this file.
import type { Workspace } from "@aivi/shared";

interface WorkspaceLabels {
  productName: string;
  addAccount: string;
  uploadAgreement: string;
}

/** Product wording used by the app shell. Never write Campus wording outside `campus`. */
export const WORKSPACE_LABELS: Record<Workspace, WorkspaceLabels> = {
  campus: { productName: "Campus OS", addAccount: "Add College", uploadAgreement: "Upload MOU" },
  hmw: { productName: "HackMyWebsite", addAccount: "Add Lead", uploadAgreement: "Upload Agreement" }
};
