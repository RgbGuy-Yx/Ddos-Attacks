"use client";

import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardTitle } from "@/components/ui/card";
import { readable, vectorEntries } from "@/lib/attack-vectors";

const ROW_HEIGHT = 26;

/** Each bar wears the colour its arcs have on the globe, so the chart doubles as the key. */
const toRows = (vectors: Record<string, number>) =>
  vectorEntries(vectors).map(({ name, share, color }) => ({ name: readable(name), share, color }));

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
              tick={{ fill: "var(--ink-subtle)", fontSize: 11 }}
            />
            <Tooltip
              formatter={(value) => [percent(value), "Share"]}
              cursor={{ fill: "rgba(255,255,255,0.03)" }}
              contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--hairline)", borderRadius: 8, fontSize: 12 }}
              itemStyle={{ color: "var(--foreground)" }}
              labelStyle={{ color: "var(--foreground)" }}
            />
            <Bar
              dataKey="share"
              fill="var(--accent)"
              barSize={6}
              radius={[0, 3, 3, 0]}
              isAnimationActive={false}
            >
              {rows.map((row) => (
                <Cell key={row.name} fill={row.color} />
              ))}
              <LabelList
                dataKey="share"
                position="right"
                formatter={percent}
                fill="var(--ink-muted)"
                fontSize={11}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}
