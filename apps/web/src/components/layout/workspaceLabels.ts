// TODO(Priyanshi): temporary. Move these into src/config/workspaces.ts and delete this file.
import type { Workspace } from "@aivi/shared";

interface WorkspaceLabels {
  productName: string;
  addAccount: string;
  /** What one lead is, as a column heading. */
  accountNoun: string;
  dealsLabel: string;
  uploadAgreement: string;
  /** Card button that looks up the right person to contact. */
  findContact: string;
}

/** Product wording used by the app shell and lead cards. Never write Campus wording outside `campus`. */
export const WORKSPACE_LABELS: Record<Workspace, WorkspaceLabels> = {
  campus: {
    productName: "Campus OS",
    addAccount: "Add College",
    accountNoun: "College",
    dealsLabel: "Deals & MOU",
    uploadAgreement: "Upload MOU",
    findContact: "Google TPO"
  },
  hmw: {
    productName: "HackMyWebsite",
    addAccount: "Add Lead",
    accountNoun: "Company",
    dealsLabel: "Deals & Agreement",
    uploadAgreement: "Upload Agreement",
    findContact: "Google Founder"
  }
};
