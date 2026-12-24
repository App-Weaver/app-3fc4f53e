"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import type { GameMode } from "@/engine/types";
import { getLast7LocalDateKeys } from "@/lib/dates";
import {
  HANDLE_PREFIXES,
  HANDLE_SUFFIXES,
  buildHandle,
  randomHandle,
} from "@/lib/handles";
import {
  getMetaMilestones,
  getOrCreateGuestId,
  hasCompletedOfficialDaily,
  type MetaProgress,
} from "@/lib/storage";

interface LeaderboardEntry {
  id: string;
  display_name: string;
  mode: string;
  hard_mode: boolean;
  seed: string;
  final_net_worth: number;
  beat_frontier: boolean;
  days_survived: number;
  medal: string;
}

interface AuthInfo {
  authenticated: boolean;
  email?: string | null;
  displayName: string;
}

interface Props {
  initialSection?: "modes" | "leaderboard" | "profile";
  todaySeed: string;
  currentMode: GameMode;
  currentSeed: string;
  currentHardMode: boolean;
  meta: MetaProgress;
  auth: AuthInfo;
  onClose: () => void;
  onStartRun: (mode: GameMode, seed: string, hardMode: boolean, isPractice: boolean) => void;
  onDisplayNameUpdated: (newName: string) => void;
  onReplayTutorial: () => void;
}

export function MenuLeaderboardModal({
  initialSection = "modes",
  todaySeed,
  currentMode,
  currentSeed,
  currentHardMode,
  meta,
  auth,
  onClose,
  onStartRun,
  onDisplayNameUpdated,
  onReplayTutorial,
}: Props) {
  const [section, setSection] = useState<"modes" | "leaderboard" | "profile">(initialSection);
  const [lbScope, setLbScope] = useState<"daily" | "alltime">("daily");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loadedKey, setLoadedKey] = useState<string>("");
  const [hardToggle, setHardToggle] = useState(currentHardMode);

  // Zero-typing handle builder state
  const [prefixIdx, setPrefixIdx] = useState(0);
  const [suffixIdx, setSuffixIdx] = useState(0);
  const [tagNum, setTagNum] = useState(7);
  const [savingHandle, setSavingHandle] = useState(false);
  const [handleSavedMsg, setHandleSavedMsg] = useState<string | null>(null);

  const archiveDates = getLast7LocalDateKeys();
  const milestones = getMetaMilestones(meta);
  const currentLbKey = `${lbScope}:${todaySeed}`;
  const loadingLb = section === "leaderboard" && loadedKey !== currentLbKey;

  useEffect(() => {
    if (section !== "leaderboard") return;
    let active = true;
    const params =
      lbScope === "daily"
        ? `scope=daily&seed=${encodeURIComponent(todaySeed)}`
        : "scope=alltime";
    void fetch(`/api/runs?${params}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((data: { entries?: LeaderboardEntry[] }) => {
        if (!active) return;
        setEntries(Array.isArray(data.entries) ? data.entries : []);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoadedKey(currentLbKey);
      });
    return () => {
      active = false;
    };
  }, [section, lbScope, todaySeed, currentLbKey]);

  const builtHandle = buildHandle(
    HANDLE_PREFIXES[prefixIdx]!,
    HANDLE_SUFFIXES[suffixIdx]!,
    tagNum,
  );

  async function saveHandle(nameToSave: string) {
    setSavingHandle(true);
    setHandleSavedMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: nameToSave,
          guestId: getOrCreateGuestId(),
        }),
      });
      if (res.ok) {
        onDisplayNameUpdated(nameToSave);
        setHandleSavedMsg(`Handle saved: ${nameToSave}`);
      } else {
        onDisplayNameUpdated(nameToSave);
        setHandleSavedMsg(`Saved locally: ${nameToSave}`);
      }
    } catch {
      onDisplayNameUpdated(nameToSave);
      setHandleSavedMsg(`Saved locally: ${nameToSave}`);
    } finally {
      setSavingHandle(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[88vh] w-full max-w-[460px] overflow-y-auto rounded-t-3xl border border-slate-700 bg-[#181A1F] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-slate-100 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-mono text-base font-black tracking-tight text-white">
              VENDBENCH HUB
            </h2>
            <p className="font-mono text-[11px] text-slate-400">
              {auth.displayName} • {meta.dailyDatesCompleted.length} Daily Runs Completed
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 active:scale-95"
            aria-label="Close hub"
          >
            ✕
          </button>
        </div>

        {/* Section Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#111318] p-1">
          {(
            [
              ["modes", "Modes"],
              ["leaderboard", "Rankings"],
              ["profile", "Handle"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`min-h-[40px] rounded-lg font-mono text-xs font-bold transition ${
                section === id
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* MODES & 7-DAY ARCHIVE */}
        {section === "modes" && (
          <div className="mt-4 space-y-3">
            {/* Hard Mode Toggle */}
            <button
              type="button"
              onClick={() => setHardToggle((v) => !v)}
              className={`flex min-h-[54px] w-full items-center justify-between rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
                hardToggle
                  ? "border-amber-500/70 bg-amber-500/15"
                  : "border-slate-700 bg-[#12151B]"
              }`}
            >
              <div>
                <div className="text-xs font-bold text-white">
                  Hard Mode: AI Fog of War
                </div>
                <div className="text-[11px] text-slate-400">
                  Cabinets show stale snapshots until you tap Inspect (15m)
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
                  hardToggle ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-400"
                }`}
              >
                {hardToggle ? "ON" : "OFF"}
              </span>
            </button>

            {/* Daily Benchmark */}
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase text-emerald-400">
                    TODAY&apos;S DAILY BENCHMARK
                  </span>
                  <div className="font-mono text-sm font-black text-white">{todaySeed}</div>
                </div>
                <span className="rounded-full bg-slate-900/70 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  {hasCompletedOfficialDaily(todaySeed) ? "Practice Ready" : "Official Run"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const practice = hasCompletedOfficialDaily(todaySeed);
                  onStartRun("daily", todaySeed, false, practice);
                  onClose();
                }}
                className="mt-2.5 min-h-[44px] w-full rounded-xl bg-emerald-500 px-3 py-2 font-mono text-xs font-black text-slate-950 active:scale-95"
              >
                {currentMode === "daily" && currentSeed === todaySeed
                  ? "RESTART TODAY'S SEED"
                  : "PLAY TODAY'S DAILY BENCHMARK"}
              </button>
            </div>

            {/* Freeplay */}
            <button
              type="button"
              onClick={() => {
                const randSeed = `fp-${Math.floor(100000 + Math.random() * 899999)}`;
                onStartRun("freeplay", randSeed, hardToggle, false);
                onClose();
              }}
              className="flex min-h-[54px] w-full items-center justify-between rounded-2xl border border-slate-700 bg-[#12151B] p-3 text-left transition hover:border-slate-500 active:scale-[0.99]"
            >
              <div>
                <div className="text-sm font-bold text-white">New Freeplay Run</div>
                <div className="text-[11px] text-slate-400">
                  Fresh random seed {hardToggle ? "• Fog of War enabled" : "• Standard telemetry"}
                </div>
              </div>
              <span className="rounded-xl bg-slate-800 px-3 py-2 font-mono text-xs font-bold text-emerald-400">
                START →
              </span>
            </button>

            {/* 7-Day Local Archive */}
            <div>
              <div className="mb-2 font-mono text-[11px] font-bold uppercase text-slate-400">
                7-Day Daily Archive (Local Time)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {archiveDates.map((dateKey, idx) => {
                  const done = meta.dailyDatesCompleted.includes(dateKey);
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => {
                        onStartRun("daily", dateKey, false, idx > 0 || hasCompletedOfficialDaily(dateKey));
                        onClose();
                      }}
                      className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3 py-2 font-mono text-xs transition active:scale-95 ${
                        currentMode === "daily" && currentSeed === dateKey
                          ? "border-emerald-500 bg-emerald-500/15 text-white"
                          : "border-slate-700/80 bg-[#12151B] text-slate-300"
                      }`}
                    >
                      <span>{idx === 0 ? "Today" : dateKey.slice(5)}</span>
                      <span className={done ? "text-emerald-400" : "text-slate-500"}>
                        {done ? "✓" : "Play"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Replay Interactive UI Tutorial */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayTutorial();
              }}
              className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-slate-700 bg-[#12151B] px-3.5 py-2.5 text-left transition hover:border-emerald-500/50 active:scale-[0.99]"
            >
              <div>
                <div className="text-xs font-bold text-white">Interactive UI Tutorial</div>
                <div className="text-[11px] text-slate-400">
                  Highlight daily briefing, tasks, Ledger & Run Day
                </div>
              </div>
              <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300">
                REPLAY ?
              </span>
            </button>
          </div>
        )}

        {/* LEADERBOARD */}
        {section === "leaderboard" && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLbScope("daily")}
                className={`min-h-[40px] rounded-xl border font-mono text-xs font-bold ${
                  lbScope === "daily"
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-700 bg-[#12151B] text-slate-400"
                }`}
              >
                Daily ({todaySeed.slice(5)})
              </button>
              <button
                type="button"
                onClick={() => setLbScope("alltime")}
                className={`min-h-[40px] rounded-xl border font-mono text-xs font-bold ${
                  lbScope === "alltime"
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-700 bg-[#12151B] text-slate-400"
                }`}
              >
                All-Time Best
              </button>
            </div>

            <div className="rounded-2xl border border-slate-700/80 bg-[#12151B] p-2">
              {loadingLb ? (
                <div className="py-8 text-center font-mono text-xs text-slate-400">
                  Loading rankings...
                </div>
              ) : entries.length === 0 ? (
                <div className="py-8 text-center font-mono text-xs text-slate-400">
                  No runs recorded yet. Finish Day 30 to claim #1!
                </div>
              ) : (
                <div className="divide-y divide-slate-800">
                  {entries.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between px-2 py-2.5 font-mono text-xs tabular-nums"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-black ${
                            idx === 0
                              ? "bg-amber-400 text-slate-950"
                              : idx === 1
                                ? "bg-slate-300 text-slate-950"
                                : idx === 2
                                  ? "bg-orange-400 text-slate-950"
                                  : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-white">
                            {entry.display_name}
                            {entry.beat_frontier && (
                              <span className="ml-1.5 text-[10px] text-purple-400">🏆</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {entry.mode === "daily" ? entry.seed : "Freeplay"}
                            {entry.hard_mode ? " • Fog" : ""}
                          </div>
                        </div>
                      </div>
                      <span className="font-bold text-emerald-400">
                        ${Math.round(entry.final_net_worth).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Meta Milestones */}
            <div className="rounded-2xl border border-slate-700/80 bg-[#12151B] p-3">
              <div className="mb-2 font-mono text-[11px] font-bold uppercase text-slate-400">
                Operator Milestones ({milestones.filter((m) => m.unlocked).length}/{milestones.length})
              </div>
              <div className="space-y-2">
                {milestones.map((m) => (
                  <div key={m.id} className="text-xs">
                    <div className="flex justify-between">
                      <span className={m.unlocked ? "font-bold text-emerald-400" : "text-slate-300"}>
                        {m.unlocked ? "✓ " : ""}
                        {m.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {m.pct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${m.unlocked ? "bg-emerald-400" : "bg-sky-400"}`}
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ZERO-TYPING HANDLE BUILDER & ACCOUNT */}
        {section === "profile" && (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl border border-slate-700/80 bg-[#12151B] p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-slate-400">
                  ZERO-TYPING OPERATOR HANDLE
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const rand = randomHandle();
                    void saveHandle(rand);
                  }}
                  className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-400 active:scale-95"
                >
                  🎲 Shuffle
                </button>
              </div>

              <div className="mt-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-2.5 text-center font-mono text-lg font-black text-white">
                {builtHandle}
              </div>

              {/* Prefix chips */}
              <div className="mt-3">
                <div className="mb-1 text-[10px] font-bold uppercase text-slate-400">Prefix</div>
                <div className="flex flex-wrap gap-1.5">
                  {HANDLE_PREFIXES.map((p, idx) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPrefixIdx(idx)}
                      className={`min-h-[36px] rounded-lg px-2.5 font-mono text-xs font-semibold ${
                        prefixIdx === idx
                          ? "bg-emerald-500 text-slate-950"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Suffix chips */}
              <div className="mt-3">
                <div className="mb-1 text-[10px] font-bold uppercase text-slate-400">Suffix</div>
                <div className="flex flex-wrap gap-1.5">
                  {HANDLE_SUFFIXES.map((s, idx) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSuffixIdx(idx)}
                      className={`min-h-[36px] rounded-lg px-2.5 font-mono text-xs font-semibold ${
                        suffixIdx === idx
                          ? "bg-sky-400 text-slate-950"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tag Stepper */}
              <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-900/70 px-3 py-2">
                <span className="font-mono text-xs text-slate-400">Unit Tag</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTagNum((n) => (n <= 0 ? 99 : n - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 font-mono text-base font-bold text-white active:scale-95"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-bold text-white tabular-nums">
                    {tagNum === 0 ? "None" : `#${String(tagNum).padStart(2, "0")}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTagNum((n) => (n >= 99 ? 0 : n + 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 font-mono text-base font-bold text-white active:scale-95"
                  >
                    +
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={savingHandle}
                onClick={() => void saveHandle(builtHandle)}
                className="mt-3 min-h-[46px] w-full rounded-xl bg-emerald-500 font-mono text-xs font-black text-slate-950 active:scale-95 disabled:opacity-50"
              >
                {savingHandle ? "SAVING..." : `APPLY HANDLE "${builtHandle}"`}
              </button>
              {handleSavedMsg && (
                <p className="mt-1.5 text-center font-mono text-[11px] text-emerald-400">
                  {handleSavedMsg}
                </p>
              )}
            </div>

            {/* Cloud Sync Account */}
            <div className="rounded-2xl border border-slate-700/80 bg-[#12151B] p-3">
              <div className="font-mono text-[10px] font-bold uppercase text-slate-400">
                CLOUD SYNC ACCOUNT
              </div>
              {auth.authenticated ? (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {auth.email || auth.displayName}
                    </div>
                    <div className="text-[11px] text-emerald-400">
                      Neon Postgres sync active
                    </div>
                  </div>
                  <SignOutButton className="min-h-[40px] rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200" />
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-400">
                    Playing as guest (leaderboard works!). Sign in to sync active runs across devices.
                  </p>
                  <Link
                    href="/auth"
                    className="flex min-h-[42px] shrink-0 items-center rounded-xl bg-slate-100 px-3.5 py-2 font-mono text-xs font-bold text-slate-950"
                  >
                    Sign In
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
