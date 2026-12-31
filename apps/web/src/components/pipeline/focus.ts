/** The leads table's "select all" checkbox: a steady place to return to after a bulk action. */
export const SELECT_PAGE_ID = "select-page";
export const ASSIGN_BUTTON_ID = "assign-leads";
export const RECLAIM_BUTTON_ID = "reclaim-leads";
export const archiveButtonId = (accountId: string) => `archive-${accountId}`;

/** Waits for React to finish, then focuses the first of these elements that is on the page. */
export function focusSoon(...ids: string[]) {
  setTimeout(() => {
    for (const id of ids) {
      const element = document.getElementById(id);
      if (element) return element.focus({ preventScroll: true });
    }
  });
}
