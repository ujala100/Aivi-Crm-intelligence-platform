import { Toaster as Sonner, type ToasterProps } from "sonner";

export { toast } from "sonner";

/** Mounted once in App. Call `toast.success("…")` from anywhere. */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-right"
      closeButton
      toastOptions={{
        style: {
          background: "var(--popover)",
          color: "var(--popover-foreground)",
          borderColor: "var(--border)",
          fontFamily: "inherit"
        }
      }}
      {...props}
    />
  );
}
