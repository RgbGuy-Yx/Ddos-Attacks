import type { LocationShare } from "@ddos/shared";
import { Card, CardTitle } from "@/components/ui/card";

export function ShareList({ title, items }: { title: string; items: LocationShare[] }) {
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No data</p>
      ) : (
        <ol className="space-y-2 text-sm">
          {items.slice(0, 5).map((item) => (
            <li key={item.code} className="flex justify-between gap-3">
              <span className="truncate">{item.name}</span>
              <span className="text-muted-foreground tabular-nums">{item.share.toFixed(1)}%</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
