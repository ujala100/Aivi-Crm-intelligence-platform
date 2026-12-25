import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./apiClient";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx answer will not change on retry. Only retry server and network failures.
        retry: (failureCount, error) =>
          failureCount < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500)
      }
    }
  });
}
