import type { LocationShare } from "@ddos/shared";
import { Card, CardTitle } from "@/components/ui/card";

type Props = {
  title: string;
  items: LocationShare[];
  selected: string | null;
  onSelect: (code: string) => void;
};

export function CountryList({ title, items, selected, onSelect }: Props) {
  const top = items.slice(0, 5);
  const max = Math.max(...top.map((item) => item.share), 1e-9);

  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {top.length === 0 ? (
        <p className="text-sm text-muted-foreground">No data</p>
      ) : (
        <ol className="space-y-1 text-sm">
          {top.map((item) => (
            <li key={item.code}>
              <button
                type="button"
                onClick={() => onSelect(item.code)}
                aria-pressed={selected === item.code}
                aria-label={`Filter arcs by ${item.name}, ${item.share.toFixed(1)}%`}
                className="w-full rounded-md p-1 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sky-400 aria-pressed:bg-white/10"
              >
                <span className="flex items-center gap-2">
                  <span aria-hidden className={`fi fi-${item.code.toLowerCase()} shrink-0`} />
                  <span className="truncate">{item.name}</span>
                  <span className="ml-auto text-muted-foreground tabular-nums">
                    {item.share.toFixed(1)}%
                  </span>
                </span>
                <span aria-hidden className="mt-1 block h-1.5">
                  <span
                    className="block h-full rounded-r bg-chart"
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
