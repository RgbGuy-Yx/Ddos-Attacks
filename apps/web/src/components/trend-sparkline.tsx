"use client";

import type { TrendPoint } from "@ddos/shared";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardTitle } from "@/components/ui/card";

const time = (ts: unknown) =>
  new Date(String(ts)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function TrendSparkline({ trend }: { trend: TrendPoint[] }) {
  return (
    <Card>
      <CardTitle>24h trend</CardTitle>
      {trend.length < 2 ? (
        <p className="text-sm text-muted-foreground">No data</p>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={64}>
            <LineChart data={trend} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
              <XAxis dataKey="ts" hide />
              <YAxis hide domain={[0, "dataMax"]} />
              <Tooltip
                labelFormatter={time}
                formatter={(value) => [`${Math.round(Number(value) * 100)}%`, "Of peak"]}
                contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--hairline)", borderRadius: 8, fontSize: 12 }}
                itemStyle={{ color: "var(--foreground)" }}
                labelStyle={{ color: "var(--foreground)" }}
              />
              <Line
                dataKey="value"
                stroke="var(--accent)"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
          <p className="flex justify-between text-xs text-muted-foreground">
            <span>{time(trend[0]!.ts)}</span>
            <span>Relative to peak</span>
            <span>{time(trend.at(-1)!.ts)}</span>
          </p>
        </>
      )}
    </Card>
  );
}
