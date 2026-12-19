"use client";

import { useMemo, useState } from "react";
import type { Skill } from "@/content/schema";
import type { CategorySeriesPoint } from "@/lib/engine/insights";
import { percent } from "@/lib/engine/insights";
import { VIZ } from "./Charts";

const STRAND_META: { strand: Skill["strand"]; label: string; color: string }[] = [
  { strand: "MEASUREMENT_DATA", label: "Measurement", color: "#4c7aa8" },
  { strand: "OPERATIONS_ALGEBRA", label: "Algebra", color: "#4f8f6d" },
  { strand: "NUMBER_BASE_TEN", label: "Numbers", color: "#c47d44" },
  { strand: "GEOMETRY_SPATIAL", label: "Geometry", color: "#816fad" },
  { strand: "LOGIC_CS", label: "Logic & CS", color: "#c26468" },
  { strand: "LANGUAGE", label: "Languages", color: "#478b93" },
  { strand: "HUMANITIES", label: "World", color: "#a88844" },
];

export function CategoryProgressChart({
  dailySeries,
  weeklySeries,
}: {
  dailySeries: CategorySeriesPoint[];
  weeklySeries: CategorySeriesPoint[];
}) {
  const [timeframe, setTimeframe] = useState<"14d" | "8w">("14d");
  const [metric, setMetric] = useState<"accuracy" | "solved">("accuracy");
  const [selected, setSelected] = useState<Set<Skill["strand"]>>(() => new Set(STRAND_META.map((s) => s.strand)));
  const [inspectedIdx, setInspectedIdx] = useState<number | null>(null);

  const points = timeframe === "14d" ? dailySeries : weeklySeries;

  const activeMeta = useMemo(() => STRAND_META.filter((m) => selected.has(m.strand)), [selected]);

  const yMax = useMemo(() => {
    if (metric === "accuracy") return 100;
    let peak = 1;
    for (const pt of points) {
      for (const m of activeMeta) {
        const count = pt.tallies[m.strand]?.answered ?? 0;
        if (count > peak) peak = count;
      }
    }
    return Math.max(5, Math.ceil(peak / 5) * 5);
  }, [points, activeMeta, metric]);

  const width = 720;
  const height = 220;
  const left = 38;
  const right = 18;
  const top = 14;
  const bottom = 28;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const xAt = (i: number) => left + (points.length <= 1 ? plotW / 2 : (i * plotW) / (points.length - 1));
  const yAt = (v: number) => top + plotH - (v / yMax) * plotH;
  const yTicks = metric === "accuracy" ? [0, 50, 100] : [0, Math.round(yMax / 2), yMax];

  const toggleStrand = (strand: Skill["strand"]) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(strand) && next.size > 1) next.delete(strand);
      else next.add(strand);
      return next;
    });
  };

  const inspected = inspectedIdx !== null ? points[inspectedIdx] : null;

  return (
    <section
      className="rounded-2xl p-4 shadow-sm"
      style={{ background: VIZ.surface, color: VIZ.ink, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold">Progress over time by category</h3>
          <p className="mt-0.5 text-sm" style={{ color: VIZ.ink2 }}>
            Tap categories to isolate trends; hover or tap a column to inspect values.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          {(
            [
              ["14d", "14 days"],
              ["8w", "8 weeks"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTimeframe(id);
                setInspectedIdx(null);
              }}
              className="rounded-full border px-3 py-1 transition"
              style={{
                background: timeframe === id ? VIZ.ink : "transparent",
                color: timeframe === id ? VIZ.surface : VIZ.ink2,
                borderColor: timeframe === id ? VIZ.ink : VIZ.grid,
              }}
            >
              {label}
            </button>
          ))}
          {(
            [
              ["accuracy", "Accuracy %"],
              ["solved", "Puzzles solved"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMetric(id)}
              className="rounded-full border px-3 py-1 transition"
              style={{
                background: metric === id ? VIZ.series : "transparent",
                color: metric === id ? "#ffffff" : VIZ.ink2,
                borderColor: metric === id ? VIZ.series : VIZ.grid,
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {STRAND_META.map((m) => {
          const on = selected.has(m.strand);
          return (
            <button
              key={m.strand}
              type="button"
              onClick={() => toggleStrand(m.strand)}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition"
              style={{
                borderColor: on ? m.color : VIZ.grid,
                background: on ? `${m.color}1a` : "transparent",
                color: on ? VIZ.ink : VIZ.muted,
              }}
            >
              <span className="inline-block size-2 rounded-full" style={{ background: on ? m.color : VIZ.muted }} />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* SVG Line Chart */}
      <div className="mt-3 overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[520px]" role="img" aria-label="Progress over time by category">
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={yAt(t)} y2={yAt(t)} stroke={t === 0 ? VIZ.baseline : VIZ.grid} strokeWidth={1} />
              <text x={left - 6} y={yAt(t)} textAnchor="end" dominantBaseline="central" fontSize={11} fill={VIZ.muted}>
                {metric === "accuracy" ? `${t}%` : t}
              </text>
            </g>
          ))}

          {activeMeta.map((m) => {
            const segments: { x: number; y: number }[][] = [[]];
            const dots: { x: number; y: number; i: number }[] = [];
            points.forEach((pt, i) => {
              const tally = pt.tallies[m.strand];
              const val = metric === "accuracy" ? percent(tally) : tally.answered > 0 ? tally.answered : null;
              if (val === null) {
                segments.push([]);
              } else {
                const coord = { x: xAt(i), y: yAt(val) };
                segments[segments.length - 1].push(coord);
                dots.push({ ...coord, i });
              }
            });
            return (
              <g key={m.strand}>
                {segments
                  .filter((s) => s.length > 1)
                  .map((s, idx) => (
                    <polyline
                      key={idx}
                      fill="none"
                      stroke={m.color}
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={s.map((p) => `${p.x},${p.y}`).join(" ")}
                    />
                  ))}
                {dots.map((d) => (
                  <circle key={d.i} cx={d.x} cy={d.y} r={3.8} fill={m.color} stroke={VIZ.surface} strokeWidth={1.5} />
                ))}
              </g>
            );
          })}

          {points.map((pt, i) => {
            const slotW = points.length > 1 ? plotW / (points.length - 1) : plotW;
            const showLabel = timeframe === "8w" || i % 2 === points.length % 2 || i === points.length - 1;
            return (
              <g key={pt.end}>
                {showLabel && (
                  <text x={xAt(i)} y={height - 8} textAnchor="middle" fontSize={11} fill={VIZ.muted}>
                    {pt.label}
                  </text>
                )}
                {inspectedIdx === i && (
                  <line x1={xAt(i)} x2={xAt(i)} y1={top} y2={top + plotH} stroke={VIZ.ink2} strokeDasharray="3 3" strokeWidth={1} />
                )}
                <rect
                  x={xAt(i) - slotW / 2}
                  y={top}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setInspectedIdx(i)}
                  onClick={() => setInspectedIdx((cur) => (cur === i ? null : i))}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {inspected && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: VIZ.grid }}>
          <span className="font-bold" style={{ color: VIZ.ink }}>
            {timeframe === "8w" ? `Week ending ${inspected.label}` : inspected.label}:
          </span>
          {activeMeta.map((m) => {
            const t = inspected.tallies[m.strand];
            if (!t || t.answered === 0) return null;
            const p = percent(t);
            return (
              <span key={m.strand} className="inline-flex items-center gap-1 font-semibold" style={{ color: VIZ.ink2 }}>
                <span className="inline-block size-2 rounded-full" style={{ background: m.color }} />
                <span>
                  {m.label}: {p}% ({t.correct}/{t.answered})
                </span>
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}
