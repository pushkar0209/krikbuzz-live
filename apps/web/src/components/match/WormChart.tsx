"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";

export interface WormPoint {
  over: string;
  inn1?: number;
  inn2?: number;
}

export function WormChart({
  data,
  teamAName = "Innings 1",
  teamBName = "Innings 2",
}: {
  data: WormPoint[];
  teamAName?: string;
  teamBName?: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[var(--text-muted)]">
        Cumulative worm chart will appear once overs are bowled.
      </div>
    );
  }

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="over"
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--surface-elevated)",
              borderColor: "var(--border)",
              borderRadius: "12px",
              fontSize: "12px",
              color: "var(--text)",
            }}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="inn1"
            name={teamAName}
            stroke="#34d399"
            strokeWidth={2.5}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="inn2"
            name={teamBName}
            stroke="#60a5fa"
            strokeWidth={2.5}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
