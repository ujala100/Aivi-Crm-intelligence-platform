import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";

interface MessagePageProps {
  title: string;
  message: string;
  link?: { to: string; label: string };
  children?: ReactNode;
}

export function MessagePage({ title, message, link, children }: MessagePageProps) {
  return (
    <div className="mx-auto max-w-md space-y-2 px-4 py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-muted-foreground">{message}</p>
      {link && (
        <Button asChild className="mt-3">
          <Link to={link.to}>{link.label}</Link>
        </Button>
      )}
      {children}
    </div>
  );
}
