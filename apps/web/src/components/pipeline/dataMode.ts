/**
 * Sample mode: development with VITE_USE_MOCK_AUTH=true. Everything else uses the real API.
 * Keep this check written out in full wherever sample code is imported, so that production
 * builds can leave that code out.
 */
export function isSampleMode(): boolean {
  return import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_AUTH === "true";
}
