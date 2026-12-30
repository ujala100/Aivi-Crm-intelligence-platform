import type { Workspace } from "@aivi/shared";

interface AccountsExportOptions {
  workspace: Workspace;
  baseUrl: string | undefined;
  getAccessToken: () => Promise<string>;
  onUnauthorized: () => void;
}

function getFilename(disposition: string | null, workspace: Workspace): string {
  const fallback = `aivi_crm_${workspace === "campus" ? "ModeA_campus" : "ModeB_hmw"}.csv`;
  const header = disposition ?? "";
  const encodedName = /filename\*\s*=\s*([^;]+)/i.exec(header)?.[1];
  const quotedName = /filename\s*=\s*"([^"]+)"/i.exec(header)?.[1];
  let name = quotedName ?? /filename\s*=\s*([^;]+)/i.exec(header)?.[1];

  if (encodedName) {
    const encodedValue = encodedName.trim().replace(/^UTF-8''/i, "").replace(/^"|"$/g, "");
    try {
      name = decodeURIComponent(encodedValue);
    } catch {
      name = undefined;
    }
  }

  const safeName = name
    ?.split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  return safeName && /\.csv$/i.test(safeName) ? safeName : fallback;
}

export async function exportAccountsCsv({
  workspace,
  baseUrl,
  getAccessToken,
  onUnauthorized
}: AccountsExportOptions): Promise<string> {
  if (!baseUrl) throw new Error("VITE_API_BASE_URL is not set. Add it to apps/web/.env.");

  const token = await getAccessToken();
  const params = new URLSearchParams({ workspace });
  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/accounts/export?${params}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: "text/csv" }
    }
  );
  if (response.status === 401) onUnauthorized();
  if (!response.ok) {
    let message: string | undefined;
    try {
      const payload = (await response.json()) as { error?: { message?: string } };
      message = payload.error?.message;
    } catch {
      // Fall back to the HTTP status when the proxy returns a non-JSON error.
    }
    throw new Error(message || `CSV export failed (${response.status}).`);
  }

  const filename = getFilename(response.headers.get("Content-Disposition"), workspace);
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
  return filename;
}
