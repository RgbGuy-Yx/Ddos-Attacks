import type { LocationShare } from "@ddos/shared";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

type Props = {
  title: string;
  items: LocationShare[];
  selected: string | null;
  onSelect: (code: string) => void;
};

export function CountryList({ title, items, selected, onSelect }: Props) {
  const top = items.slice(0, 5);
  const max = Math.max(...top.map((item) => item.share), 1e-9);
  const list = useRef<HTMLOListElement>(null);
  const reducedMotion = useReducedMotion();
  const key = top.map((item) => `${item.code}:${item.share}`).join();

  // The bars grow out from the left edge, top row first.
  useGSAP(
    () => {
      if (reducedMotion) return;
      gsap.from("[data-bar]", {
        scaleX: 0,
        transformOrigin: "left center",
        duration: 0.9,
        ease: "power3.out",
        stagger: 0.07,
      });
    },
    { scope: list, dependencies: [key, reducedMotion] },
  );

  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {top.length === 0 ? (
        <p className="text-sm text-muted-foreground">No data</p>
      ) : (
        <ol ref={list} className="space-y-0.5 text-[13px]">
          {top.map((item) => (
            <li key={item.code}>
              <button
                type="button"
                onClick={() => onSelect(item.code)}
                aria-pressed={selected === item.code}
                aria-label={`Filter arcs by ${item.name}, ${item.share.toFixed(1)}%`}
                className="group w-full rounded-sm py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span className="flex items-center gap-2">
                  <span aria-hidden className={`fi fi-${item.code.toLowerCase()} shrink-0`} />
                  <span className="truncate text-ink-muted transition-colors group-hover:text-foreground group-aria-pressed:text-foreground">{item.name}</span>
                  <span className="ml-auto text-muted-foreground tabular-nums">
                    {item.share.toFixed(1)}%
                  </span>
                </span>
                <span aria-hidden className="mt-1.5 block h-px bg-border">
                  <span
                    data-bar
                    className="block h-full bg-ink-tertiary group-hover:bg-muted-foreground group-aria-pressed:bg-accent"
                    style={{ width: `${(item.share / max) * 100}%` }}
                  />
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
