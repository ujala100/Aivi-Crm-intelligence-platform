import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3",
  {
    variants: {
      variant: {
        neutral: "bg-muted text-muted-foreground",
        purple: "bg-secondary text-secondary-foreground",
        pink: "bg-accent text-accent-foreground",
        blue: "bg-primary/10 text-primary",
        green: "bg-secondary text-secondary-foreground",
        amber: "bg-secondary text-secondary-foreground",
        red: "bg-destructive/10 text-destructive"
      }
    },
    defaultVariants: { variant: "neutral" }
  }
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

export function Badge({ className, variant, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
