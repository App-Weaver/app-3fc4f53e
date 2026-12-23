"use client";

import type { AIRivalState } from "@/engine/types";

interface Props {
  playerHistory: { day: number; netWorth: number }[];
  rivals: AIRivalState[];
  height?: number;
}

export function NetWorthChart({ playerHistory, rivals, height = 172 }: Props) {
  const width = 360;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxDay = Math.max(
    5,
    playerHistory[playerHistory.length - 1]?.day ?? 1,
    ...rivals.map((r) => r.history[r.history.length - 1]?.day ?? 1),
  );

  const allValues: number[] = [
    0,
    ...playerHistory.map((p) => p.netWorth),
    ...rivals.flatMap((r) => r.history.map((h) => h.netWorth)),
  ];
  const minVal = Math.min(0, ...allValues);
  const maxVal = Math.max(2000, ...allValues) * 1.08;
  const span = Math.max(100, maxVal - minVal);

  const xFor = (day: number) => padL + (day / maxDay) * innerW;
  const yFor = (val: number) => padT + innerH - ((val - minVal) / span) * innerH;

  const toPath = (pts: { day: number; netWorth: number }[]) =>
    pts
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${xFor(p.day).toFixed(1)},${yFor(p.netWorth).toFixed(1)}`)
      .join(" ");

  const yTicks = [0, 0.33, 0.66, 1].map((t) => Math.round(minVal + t * span));

  return (
    <div className="rounded-xl border border-slate-700/70 bg-[#12151B] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold uppercase tracking-wider text-slate-400">
          Net Worth vs AI Ghosts
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1 font-medium text-emerald-400">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
            You
          </span>
          {rivals.map((r) => (
            <span key={r.id} className="flex items-center gap-1 text-slate-300">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: r.accent }}
              />
              {r.name.split("-")[0]}
            </span>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Net worth chart comparing you against 3 AI ghost rivals"
      >
        {yTicks.map((tick, i) => {
          const y = yFor(tick);
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#262B36"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#64748B"
                fontSize="9"
                className="font-mono"
              >
                ${tick >= 1000 ? `${(tick / 1000).toFixed(1)}k` : tick}
              </text>
            </g>
          );
        })}

        {/* Rivals */}
        {rivals.map((r) => (
          <path
            key={r.id}
            d={toPath(r.history)}
            fill="none"
            stroke={r.accent}
            strokeWidth="1.8"
            strokeDasharray={r.id === "frontier" ? undefined : "4 3"}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.85}
          />
        ))}

        {/* Player line on top */}
        <path
          d={toPath(playerHistory)}
          fill="none"
          stroke="#10B981"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {playerHistory.length > 0 && (
          <circle
            cx={xFor(playerHistory[playerHistory.length - 1]!.day)}
            cy={yFor(playerHistory[playerHistory.length - 1]!.netWorth)}
            r="3.8"
            fill="#10B981"
            stroke="#064E3B"
            strokeWidth="1.5"
          />
        )}

        {/* X axis labels */}
        {[0, Math.round(maxDay / 2), maxDay].map((d, i) => (
          <text
            key={i}
            x={xFor(d)}
            y={height - 6}
            textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}
            fill="#64748B"
            fontSize="9"
            className="font-mono"
          >
            D{d}
          </text>
        ))}
      </svg>
    </div>
  );
}
