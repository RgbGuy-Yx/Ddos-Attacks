"use client";

import { useState, type ReactNode } from "react";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { cn } from "@/lib/utils";

/** A right-hand panel on desktop and a bottom sheet on small screens. */
export function SidePanel({ header, children }: { header: ReactNode; children: ReactNode }) {
  const isMobile = useIsMobile();
  const [choice, setChoice] = useState<boolean | null>(null);
  // Until the user chooses: open on desktop, closed on mobile so the globe is visible.
  const open = choice ?? !isMobile;

  return (
    <aside
      data-intro="side"
      aria-label="Attack statistics"
      className={cn(
        "flex shrink-0 flex-col border-border bg-background",
        "max-md:w-full max-md:border-t md:border-l",
        open ? "max-md:h-[55%] md:w-[22rem]" : "md:w-14",
      )}
    >
      <div className="flex items-center justify-between gap-2 p-5 pb-4">
        {(open || isMobile) && <div className="min-w-0">{header}</div>}
        <button
          type="button"
          onClick={() => setChoice(!open)}
          aria-expanded={open}
          aria-controls="panel-body"
          aria-label={open ? "Collapse statistics panel" : "Expand statistics panel"}
          className="ml-auto rounded-md px-2 py-1 text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span aria-hidden>{isMobile ? (open ? "▾" : "▴") : open ? "▸" : "◂"}</span>
        </button>
      </div>
      <div id="panel-body" hidden={!open} className="min-h-0 space-y-6 overflow-y-auto px-5 pb-6">
        {children}
      </div>
    </aside>
  );
}
