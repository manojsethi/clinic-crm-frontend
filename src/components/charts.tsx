import React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/* Validated chart colours (dataviz validator: light surface #fff).
   Single-series brand teal passes 3:1; the 3-slot categorical set needs
   visible labels (relief rule) — every use below prints values as text. */
const chartColors = {
  brand: "#0d9488",
  series: ["#257de0", "#f47230", "#00b894"],
  grid: "#eef2f6",
};

export type DayPoint = { date: string; label: string; count: number };

/* ---------------- Area chart: registrations per day ---------------- */

const DayTooltip: React.FC<any> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as DayPoint;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-lg">
      <div className="text-[11.5px] text-slate-500">{p.date}</div>
      <div className="text-[15px] font-semibold text-slate-900">
        {p.count} {p.count === 1 ? "patient" : "patients"}
      </div>
    </div>
  );
};

export const RegistrationsAreaChart: React.FC<{ data: DayPoint[]; height?: number }> = ({
  data,
  height = 260,
}) => (
  <ResponsiveContainer width="100%" height={height}>
    <AreaChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
      <defs>
        <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={chartColors.brand} stopOpacity={0.28} />
          <stop offset="100%" stopColor={chartColors.brand} stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid vertical={false} stroke={chartColors.grid} />
      <XAxis
        dataKey="label"
        tickLine={false}
        axisLine={false}
        interval="preserveStartEnd"
        minTickGap={18}
        tickMargin={8}
      />
      <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} />
      <Tooltip
        content={<DayTooltip />}
        cursor={{ stroke: "#94a3b8", strokeDasharray: "4 4", strokeWidth: 1 }}
      />
      <Area
        type="monotone"
        dataKey="count"
        stroke={chartColors.brand}
        strokeWidth={2}
        fill="url(#areaFill)"
        activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff", fill: chartColors.brand }}
        isAnimationActive
      />
    </AreaChart>
  </ResponsiveContainer>
);

/* ---------------- Sparkline (decorative trend in stat tiles) ---------------- */

export const Sparkline: React.FC<{ data: number[]; color?: string; id: string }> = ({
  data,
  color = chartColors.brand,
  id,
}) => {
  if (data.length < 2) return null;
  const w = 120;
  const h = 36;
  const max = Math.max(...data, 1);
  const step = w / (data.length - 1);
  const pts = data.map((v, i) => [i * step, h - 3 - (v / max) * (h - 6)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-[110px] shrink-0" aria-hidden>
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/* ---------------- 100% split bar with legend + direct labels ---------------- */

export const SplitBar: React.FC<{ items: { label: string; value: number }[] }> = ({ items }) => {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return <div className="text-[13px] text-slate-400">No data yet</div>;
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full">
        {items.map((it, i) =>
          it.value ? (
            <div
              key={it.label}
              title={`${it.label}: ${it.value}`}
              style={{ width: `${(it.value / total) * 100}%`, background: chartColors.series[i] }}
              className="h-full first:rounded-l-full last:rounded-r-full"
            />
          ) : null
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {items.map((it, i) => (
          <div key={it.label}>
            <div className="flex items-center gap-1.5 text-[12px] text-slate-500">
              <span className="h-2 w-2 rounded-full" style={{ background: chartColors.series[i] }} />
              {it.label}
            </div>
            <div className="mt-0.5 text-[17px] font-semibold text-slate-900">
              {Math.round((it.value / total) * 100)}%
              <span className="ml-1 text-[12px] font-normal text-slate-400">{it.value}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- Ranked bars (patients per doctor) ---------------- */

export const RankedBars: React.FC<{ items: { label: string; value: number }[] }> = ({ items }) => {
  const max = Math.max(...items.map((i) => i.value), 1);
  if (!items.length) return <div className="text-[13px] text-slate-400">No data yet</div>;
  return (
    <div className="space-y-3">
      {items.map((it) => (
        <div key={it.label} title={`${it.label}: ${it.value}`}>
          <div className="mb-1 flex items-center justify-between text-[13px]">
            <span className="truncate font-medium text-slate-700">{it.label}</span>
            <span className="font-semibold text-slate-900">{it.value}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100">
            <div
              className="h-2 rounded-full transition-[width] duration-700"
              style={{ width: `${(it.value / max) * 100}%`, background: chartColors.brand }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};
