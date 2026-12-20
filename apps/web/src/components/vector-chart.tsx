"use client";

import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardTitle } from "@/components/ui/card";

const MAX_ROWS = 6;
const ROW_HEIGHT = 28;

/** Turns codes such as BOT_MANAGEMENT into readable labels. */
const readable = (name: string) =>
  name.includes("_") || name === name.toUpperCase()
    ? name
        .split("_")
        .map((w) => (w.length <= 4 ? w : w[0] + w.slice(1).toLowerCase()))
        .join(" ")
    : name;

/** The largest entries, with everything else folded into "Other". */
function toRows(vectors: Record<string, number>) {
  const entries = Object.entries(vectors).filter(([, share]) => share > 0);
  const named = entries
    .filter(([name]) => name.toLowerCase() !== "other")
    .sort((a, b) => b[1] - a[1]);
  const top = named.slice(0, MAX_ROWS);
  const rest = entries
    .filter(([name]) => !top.some(([kept]) => kept === name))
    .reduce((sum, [, share]) => sum + share, 0);
  const rows = top.map(([name, share]) => ({ name: readable(name), share }));
  return rest > 0 ? [...rows, { name: "Other", share: rest }] : rows;
}

const percent = (value: unknown) => `${Number(value).toFixed(1)}%`;

export function VectorChart({
  title,
  vectors,
}: {
  title: string;
  vectors: Record<string, number>;
}) {
  const rows = toRows(vectors);

  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No data</p>
      ) : (
        <ResponsiveContainer width="100%" height={rows.length * ROW_HEIGHT}>
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 0, right: 44, bottom: 0, left: 0 }}
          >
            <XAxis type="number" hide domain={[0, "dataMax"]} />
            <YAxis
              type="category"
              dataKey="name"
              width={132}
              interval={0}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
            <Tooltip
              formatter={(value) => [percent(value), "Share"]}
              cursor={{ fill: "rgba(255,255,255,0.05)" }}
              contentStyle={{ background: "var(--card)", border: "1px solid var(--border)" }}
              itemStyle={{ color: "var(--foreground)" }}
              labelStyle={{ color: "var(--foreground)" }}
            />
            <Bar
              dataKey="share"
              fill="var(--chart)"
              barSize={10}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="share"
                position="right"
                formatter={percent}
                fill="var(--foreground)"
                fontSize={11}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}
