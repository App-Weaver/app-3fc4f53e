"use client";

import { useState } from "react";
import { buildShareCardText, computeNetWorth, getMedalForRun } from "@/engine/simulation";
import type { GameState } from "@/engine/types";
import { getClosestUpcomingMilestone, type MetaProgress } from "@/lib/storage";
import { NetWorthChart } from "./NetWorthChart";

interface Props {
  state: GameState;
  meta: MetaProgress;
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
}

export function RunSummaryModal({ state, meta, onPlayAgain, onOpenLeaderboard }: Props) {
  const [copied, setCopied] = useState(false);

  const finalNw = computeNetWorth(state);
  const frontier = state.rivals.find((r) => r.id === "frontier");
  const frontierNw = frontier?.netWorth ?? 7500;
  const isBankrupt = state.status === "bankrupt";
  const medal = getMedalForRun(finalNw, frontierNw, isBankrupt);
  const nextMilestone = getClosestUpcomingMilestone(meta);

  const medalMeta =
    medal === "frontier"
      ? { label: "BEAT FRONTIER-V3", badge: "🏆", color: "text-purple-300 border-purple-500/60 bg-purple-500/20" }
      : medal === "gold"
        ? { label: "GOLD MEDAL", badge: "🥇", color: "text-amber-300 border-amber-500/60 bg-amber-500/20" }
        : medal === "silver"
          ? { label: "SILVER MEDAL", badge: "🥈", color: "text-slate-200 border-slate-400/60 bg-slate-400/20" }
          : medal === "bronze"
            ? { label: "BRONZE MEDAL", badge: "🥉", color: "text-orange-300 border-orange-500/60 bg-orange-500/20" }
            : { label: isBankrupt ? "BANKRUPT" : "COMPLETE", badge: isBankrupt ? "💀" : "📋", color: "text-rose-300 border-rose-500/60 bg-rose-500/20" };

  async function handleCopyShare() {
    const text = buildShareCardText(state);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="animate-receipt-pop max-h-[90vh] w-full max-w-[430px] overflow-y-auto rounded-3xl border border-slate-700 bg-[#181A1F] p-5 text-slate-100 shadow-2xl">
        <div className="text-center">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold ${medalMeta.color}`}
          >
            <span>{medalMeta.badge}</span>
            {medalMeta.label}
          </span>
          <h2 className="mt-2 font-mono text-3xl font-black tracking-tight text-white tabular-nums">
            ${finalNw.toLocaleString()}
          </h2>
          <p className="font-mono text-xs text-slate-400">
            Final Net Worth • {state.mode === "daily" ? `Daily ${state.seed}` : "Freeplay"}
            {state.hardMode ? " • Fog of War" : ""}
          </p>
        </div>

        {/* Readable failure cause banner if Bankrupt */}
        {isBankrupt && state.bankruptcyReason && (
          <div className="mt-4 rounded-2xl border border-rose-500/50 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
            <div className="font-mono text-[11px] font-bold uppercase text-rose-400">
              Why the Run Ended (Day {state.day})
            </div>
            <p className="mt-1">{state.bankruptcyReason}</p>
          </div>
        )}

        {/* Rival Standings */}
        <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
          {state.rivals.map((r) => {
            const beat = finalNw >= r.netWorth;
            return (
              <div
                key={r.id}
                className={`rounded-xl border p-2 text-center ${
                  beat
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-slate-700 bg-[#12151B]"
                }`}
              >
                <div className="truncate text-[10px] font-semibold text-slate-300">
                  {r.name.split("-")[0]}
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  ${r.netWorth.toLocaleString()}
                </div>
                <div className={`text-[10px] font-bold ${beat ? "text-emerald-400" : "text-slate-500"}`}>
                  {beat ? "BEATEN ✓" : "AHEAD"}
                </div>
              </div>
            );
          })}
        </div>

        {/* Net Worth Chart */}
        <div className="mt-4">
          <NetWorthChart playerHistory={state.netWorthHistory} rivals={state.rivals} height={148} />
        </div>

        {/* Unfinished Momentum: Single closest Meta Loop milestone */}
        <div className="mt-4 rounded-2xl border border-slate-700/80 bg-[#12151B] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-400">
              {nextMilestone.unlocked ? "All Milestones Unlocked!" : `Next Unlock: ${nextMilestone.title}`}
            </span>
            <span className="font-mono text-xs font-bold text-white tabular-nums">
              {nextMilestone.pct}%
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">{nextMilestone.description}</p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${nextMilestone.pct}%` }}
            />
          </div>
        </div>

        {/* Actions: 1-tap Copy Share Card + Leaderboard + 1-tap Instant Play Again */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="min-h-[46px] rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-white transition active:scale-95"
          >
            {copied ? "Copied Share Card ✓" : "Copy Share Card"}
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="min-h-[46px] rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-white transition active:scale-95"
          >
            Leaderboard
          </button>
        </div>

        <button
          type="button"
          onClick={onPlayAgain}
          className="mt-2.5 min-h-[52px] w-full rounded-2xl bg-emerald-500 px-4 py-3 font-mono text-base font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition active:scale-[0.98]"
        >
          PLAY AGAIN →
        </button>
      </div>
    </div>
  );
}
