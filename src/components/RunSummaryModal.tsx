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
      ? { label: "BEAT FRONTIER-V3", badge: "🏆", color: "text-[#2B1D24] border-[#2B1D24] bg-[#EEE0EC]" }
      : medal === "gold"
        ? { label: "GOLD MEDAL", badge: "🥇", color: "text-[#2B1D24] border-[#2B1D24] bg-[#F6ECDA]" }
        : medal === "silver"
          ? { label: "SILVER MEDAL", badge: "🥈", color: "text-[#2B1D24] border-[#2B1D24] bg-[#EFE1E5]" }
          : medal === "bronze"
            ? { label: "BRONZE MEDAL", badge: "🥉", color: "text-[#2B1D24] border-[#2B1D24] bg-[#F6ECDA]" }
            : { label: isBankrupt ? "BANKRUPT" : "COMPLETE", badge: isBankrupt ? "💀" : "📋", color: "text-[#2B1D24] border-[#2B1D24] bg-[#F5D8DE]" };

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1D24]/60 p-4 backdrop-blur-sm">
      <div className="animate-receipt-pop max-h-[90vh] w-full max-w-[430px] overflow-y-auto rounded-3xl border-2 border-[#2B1D24] bg-[#FDF7F8] p-5 text-[#2B1D24]">
        <div className="text-center">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 font-mono text-xs font-bold ${medalMeta.color}`}
          >
            <span>{medalMeta.badge}</span>
            {medalMeta.label}
          </span>
          <h2 className="mt-2 font-mono text-3xl font-black tracking-tight text-[#2B1D24] tabular-nums">
            ${finalNw.toLocaleString()}
          </h2>
          <p className="font-mono text-xs text-[#69505B]">
            Final Net Worth • {state.mode === "daily" ? `Daily ${state.seed}` : "Freeplay"}
            {state.hardMode ? " • Fog of War" : ""}
          </p>
        </div>

        {/* Readable failure cause banner if Bankrupt */}
        {isBankrupt && state.bankruptcyReason && (
          <div className="mt-4 rounded-2xl border-2 border-[#2B1D24] bg-[#F5D8DE] p-3 text-xs leading-relaxed text-[#C45368]">
            <div className="font-mono text-[11px] font-bold uppercase text-[#C45368]">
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
                className={`rounded-xl border-2 p-2 text-center ${
                  beat
                    ? "border-[#2B1D24] bg-[#DFEFE7]"
                    : "border-[#2B1D24] bg-[#FDF7F8]"
                }`}
              >
                <div className="truncate text-[10px] font-semibold text-[#69505B]">
                  {r.name.split("-")[0]}
                </div>
                <div className="mt-0.5 text-sm font-bold text-[#2B1D24]">
                  ${r.netWorth.toLocaleString()}
                </div>
                <div className={`text-[10px] font-bold ${beat ? "text-[#3B735B]" : "text-[#9B838D]"}`}>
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
        <div className="mt-4 rounded-2xl border-2 border-[#2B1D24] bg-[#FDF7F8] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#3B735B]">
              {nextMilestone.unlocked ? "All Milestones Unlocked!" : `Next Unlock: ${nextMilestone.title}`}
            </span>
            <span className="font-mono text-xs font-bold text-[#2B1D24] tabular-nums">
              {nextMilestone.pct}%
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#69505B]">{nextMilestone.description}</p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFE1E5]">
            <div
              className="h-full rounded-full bg-[#5E9E82] transition-all duration-500"
              style={{ width: `${nextMilestone.pct}%` }}
            />
          </div>
        </div>

        {/* Actions: 1-tap Copy Share Card + Leaderboard + 1-tap Instant Play Again */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="min-h-[46px] rounded-xl border-2 border-[#2B1D24] bg-[#F6ECDA] px-3 py-2 text-xs font-bold text-[#2B1D24] transition hover:bg-[#EEDFBE] active:scale-95"
          >
            {copied ? "Copied Share Card ✓" : "Copy Share Card"}
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="min-h-[46px] rounded-xl border-2 border-[#2B1D24] bg-[#F6ECDA] px-3 py-2 text-xs font-bold text-[#2B1D24] transition hover:bg-[#EEDFBE] active:scale-95"
          >
            Leaderboard
          </button>
        </div>

        <button
          type="button"
          onClick={onPlayAgain}
          className="mt-2.5 min-h-[52px] w-full rounded-2xl border-2 border-[#2B1D24] bg-[#5E9E82] px-4 py-3 font-mono text-base font-black text-[#2B1D24] transition hover:bg-[#6FAE92] active:scale-[0.98]"
        >
          PLAY AGAIN →
        </button>
      </div>
    </div>
  );
}
