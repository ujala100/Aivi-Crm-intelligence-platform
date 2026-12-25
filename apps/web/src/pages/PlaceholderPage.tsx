import type { NavItem } from "@/components/layout/navigation";
import { Card } from "@/components/ui/card";

/** Stands in for a page its owner hasn't built yet. Replace its route in App.tsx. */
export function PlaceholderPage({ item }: { item: NavItem }) {
  return (
    <Card className="flex flex-col items-center px-6 py-20 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-secondary text-primary">
        <item.icon className="size-6" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-semibold">{item.label}</h2>
      <p className="mt-1 text-muted-foreground">This page is still being built.</p>
    </Card>
  );
}
