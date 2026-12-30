import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3",
  {
    variants: {
      variant: {
        neutral: "bg-slate-100 text-slate-700",
        purple: "bg-violet-100 text-violet-800",
        pink: "bg-pink-100 text-pink-800",
        blue: "bg-sky-100 text-sky-800",
        green: "bg-emerald-100 text-emerald-800",
        amber: "bg-amber-100 text-amber-900",
        red: "bg-red-100 text-red-800"
      }
    },
    defaultVariants: { variant: "neutral" }
  }
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

export function Badge({ className, variant, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
