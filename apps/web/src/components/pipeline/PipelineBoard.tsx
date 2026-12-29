import type { ReactNode, Ref } from "react";

interface PipelineBoardProps {
  busy: boolean;
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}

/** The sideways-scrolling area that holds the stage columns. */
export function PipelineBoard({ busy, ref, children }: PipelineBoardProps) {
  return (
    <div
      ref={ref}
      role="region"
      aria-label="Pipeline board"
      aria-busy={busy}
      tabIndex={0}
      // `relative` keeps the hidden screen-reader text inside the scroll area.
      className="scrollbar-slim relative -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto rounded-lg px-4 pb-3 outline-none focus-visible:ring-2 focus-visible:ring-ring lg:-mx-7 lg:scroll-px-7 lg:px-7"
    >
      {children}
    </div>
  );
}
