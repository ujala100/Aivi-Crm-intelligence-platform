import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Show this while data loads. Never show 0 or the previous workspace's data. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div data-slot="skeleton" aria-hidden className={cn("animate-pulse rounded-md bg-[#ebe4f6]", className)} {...props} />
  );
}
