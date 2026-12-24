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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#182433]/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[88vh] w-full max-w-[460px] overflow-y-auto rounded-t-3xl border-2 border-[#182433] bg-[#F6FAFD] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[#182433] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-mono text-base font-black tracking-tight text-[#182433]">
              VENDBENCH HUB
            </h2>
            <p className="font-mono text-[11px] text-[#4A5D73]">
              {auth.displayName} • {meta.dailyDatesCompleted.length} Daily Runs Completed
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#DDE7F2] text-[#4A5D73] active:scale-95"
            aria-label="Close hub"
          >
            ✕
          </button>
        </div>

        {/* Section Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#DDE7F2] p-1">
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
                  ? "bg-[#3AA886] text-[#182433]"
                  : "text-[#4A5D73] hover:text-[#182433]"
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
              className={`flex min-h-[54px] w-full items-center justify-between rounded-2xl border-2 p-3 text-left transition active:scale-[0.99] ${
                hardToggle
                  ? "border-[#182433] bg-[#EBC351] hover:bg-[#F2D06B]"
                  : "border-[#182433] bg-[#F7F0CE] hover:bg-[#EFE4B0]"
              }`}
            >
              <div>
                <div className="text-xs font-bold text-[#182433]">
                  Hard Mode: AI Fog of War
                </div>
                <div className="text-[11px] text-[#4A5D73]">
                  Cabinets show stale snapshots until you tap Inspect (15m)
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
                  hardToggle ? "bg-[#EBC351] text-[#182433]" : "bg-[#DDE7F2] text-[#4A5D73]"
                }`}
              >
                {hardToggle ? "ON" : "OFF"}
              </span>
            </button>

            {/* Daily Benchmark */}
            <div className="rounded-2xl border-2 border-[#182433] bg-[#D5F2EA] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase text-[#247A61]">
                    TODAY&apos;S DAILY BENCHMARK
                  </span>
                  <div className="font-mono text-sm font-black text-[#182433]">{todaySeed}</div>
                </div>
                <span className="rounded-full bg-[#DDE7F2] px-2 py-0.5 font-mono text-[10px] text-[#247A61]">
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
                className="mt-2.5 min-h-[44px] w-full rounded-xl border-2 border-[#182433] bg-[#3AA886] px-3 py-2 font-mono text-xs font-black text-[#182433] transition hover:bg-[#4BB997] active:scale-95"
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
              className="flex min-h-[54px] w-full items-center justify-between rounded-2xl border-2 border-[#182433] bg-[#D5F2EA] p-3 text-left transition hover:bg-[#BFE9DD] active:scale-[0.99]"
            >
              <div>
                <div className="text-sm font-bold text-[#182433]">New Freeplay Run</div>
                <div className="text-[11px] text-[#4A5D73]">
                  Fresh random seed {hardToggle ? "• Fog of War enabled" : "• Standard telemetry"}
                </div>
              </div>
              <span className="rounded-xl bg-[#DDE7F2] px-3 py-2 font-mono text-xs font-bold text-[#247A61]">
                START →
              </span>
            </button>

            {/* 7-Day Local Archive */}
            <div>
              <div className="mb-2 font-mono text-[11px] font-bold uppercase text-[#4A5D73]">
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
                      className={`flex min-h-[46px] items-center justify-between rounded-xl border-2 px-3 py-2 font-mono text-xs transition active:scale-95 ${
                        currentMode === "daily" && currentSeed === dateKey
                          ? "border-[#182433] bg-[#D5F2EA] text-[#182433]"
                          : "border-[#182433] bg-[#F7F0CE] text-[#182433] hover:bg-[#EFE4B0]"
                      }`}
                    >
                      <span>{idx === 0 ? "Today" : dateKey.slice(5)}</span>
                      <span className={done ? "text-[#247A61]" : "text-[#7D90A6]"}>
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
              className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border-2 border-[#182433] bg-[#F7F0CE] px-3.5 py-2.5 text-left transition hover:bg-[#EFE4B0] active:scale-[0.99]"
            >
              <div>
                <div className="text-xs font-bold text-[#182433]">Interactive UI Tutorial</div>
                <div className="text-[11px] text-[#4A5D73]">
                  Highlight daily briefing, tasks, Ledger & Run Day
                </div>
              </div>
              <span className="rounded-lg bg-[#D5F2EA] px-2.5 py-1 font-mono text-[11px] font-bold text-[#247A61]">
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
                className={`min-h-[40px] rounded-xl border-2 font-mono text-xs font-bold ${
                  lbScope === "daily"
                    ? "border-[#182433] bg-[#D5F2EA] text-[#247A61]"
                    : "border-[#182433] bg-[#F7F0CE] text-[#4A5D73] hover:bg-[#EFE4B0]"
                }`}
              >
                Daily ({todaySeed.slice(5)})
              </button>
              <button
                type="button"
                onClick={() => setLbScope("alltime")}
                className={`min-h-[40px] rounded-xl border-2 font-mono text-xs font-bold ${
                  lbScope === "alltime"
                    ? "border-[#182433] bg-[#D5F2EA] text-[#247A61]"
                    : "border-[#182433] bg-[#F7F0CE] text-[#4A5D73] hover:bg-[#EFE4B0]"
                }`}
              >
                All-Time Best
              </button>
            </div>

            <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-2">
              {loadingLb ? (
                <div className="py-8 text-center font-mono text-xs text-[#4A5D73]">
                  Loading rankings...
                </div>
              ) : entries.length === 0 ? (
                <div className="py-8 text-center font-mono text-xs text-[#4A5D73]">
                  No runs recorded yet. Finish Day 30 to claim #1!
                </div>
              ) : (
                <div className="divide-y divide-[#D8C8AE]">
                  {entries.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between px-2 py-2.5 font-mono text-xs tabular-nums"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-black ${
                            idx === 0
                              ? "bg-[#EBC351] text-[#182433]"
                              : idx === 1
                                ? "bg-[#D8C8AE] text-[#182433]"
                                : idx === 2
                                  ? "bg-[#E5B33C] text-[#182433]"
                                  : "bg-[#DDE7F2] text-[#4A5D73]"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-[#182433]">
                            {entry.display_name}
                            {entry.beat_frontier && (
                              <span className="ml-1.5 text-[10px] text-[#7C6BA8]">🏆</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#7D90A6]">
                            {entry.mode === "daily" ? entry.seed : "Freeplay"}
                            {entry.hard_mode ? " • Fog" : ""}
                          </div>
                        </div>
                      </div>
                      <span className="font-bold text-[#247A61]">
                        ${Math.round(entry.final_net_worth).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Meta Milestones */}
            <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
              <div className="mb-2 font-mono text-[11px] font-bold uppercase text-[#4A5D73]">
                Operator Milestones ({milestones.filter((m) => m.unlocked).length}/{milestones.length})
              </div>
              <div className="space-y-2">
                {milestones.map((m) => (
                  <div key={m.id} className="text-xs">
                    <div className="flex justify-between">
                      <span className={m.unlocked ? "font-bold text-[#247A61]" : "text-[#4A5D73]"}>
                        {m.unlocked ? "✓ " : ""}
                        {m.title}
                      </span>
                      <span className="font-mono text-[11px] text-[#4A5D73] tabular-nums">
                        {m.pct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#DDE7F2]">
                      <div
                        className={`h-full rounded-full ${m.unlocked ? "bg-[#3AA886]" : "bg-[#3898B8]"}`}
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
            <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-[#4A5D73]">
                  ZERO-TYPING OPERATOR HANDLE
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const rand = randomHandle();
                    void saveHandle(rand);
                  }}
                  className="rounded-lg border-2 border-[#182433] bg-[#DDE7F2] px-2.5 py-1 font-mono text-[11px] font-bold text-[#247A61] active:scale-95"
                >
                  🎲 Shuffle
                </button>
              </div>

              <div className="mt-2 rounded-xl border-2 border-[#182433] bg-[#D5F2EA] py-2.5 text-center font-mono text-lg font-black text-[#182433]">
                {builtHandle}
              </div>

              {/* Prefix chips */}
              <div className="mt-3">
                <div className="mb-1 text-[10px] font-bold uppercase text-[#4A5D73]">Prefix</div>
                <div className="flex flex-wrap gap-1.5">
                  {HANDLE_PREFIXES.map((p, idx) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPrefixIdx(idx)}
                      className={`min-h-[36px] rounded-lg px-2.5 font-mono text-xs font-semibold ${
                        prefixIdx === idx
                          ? "bg-[#3AA886] text-[#182433]"
                          : "bg-[#DDE7F2] text-[#4A5D73]"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Suffix chips */}
              <div className="mt-3">
                <div className="mb-1 text-[10px] font-bold uppercase text-[#4A5D73]">Suffix</div>
                <div className="flex flex-wrap gap-1.5">
                  {HANDLE_SUFFIXES.map((s, idx) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSuffixIdx(idx)}
                      className={`min-h-[36px] rounded-lg px-2.5 font-mono text-xs font-semibold ${
                        suffixIdx === idx
                          ? "bg-[#3898B8] text-[#182433]"
                          : "bg-[#DDE7F2] text-[#4A5D73]"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tag Stepper */}
              <div className="mt-3 flex items-center justify-between rounded-xl bg-[#DDE7F2] px-3 py-2">
                <span className="font-mono text-xs text-[#4A5D73]">Unit Tag</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTagNum((n) => (n <= 0 ? 99 : n - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DDE7F2] font-mono text-base font-bold text-[#182433] active:scale-95"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-bold text-[#182433] tabular-nums">
                    {tagNum === 0 ? "None" : `#${String(tagNum).padStart(2, "0")}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTagNum((n) => (n >= 99 ? 0 : n + 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DDE7F2] font-mono text-base font-bold text-[#182433] active:scale-95"
                  >
                    +
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={savingHandle}
                onClick={() => void saveHandle(builtHandle)}
                className="mt-3 min-h-[46px] w-full rounded-xl bg-[#3AA886] font-mono text-xs font-black text-[#182433] active:scale-95 disabled:opacity-50"
              >
                {savingHandle ? "SAVING..." : `APPLY HANDLE "${builtHandle}"`}
              </button>
              {handleSavedMsg && (
                <p className="mt-1.5 text-center font-mono text-[11px] text-[#247A61]">
                  {handleSavedMsg}
                </p>
              )}
            </div>

            {/* Cloud Sync Account */}
            <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
              <div className="font-mono text-[10px] font-bold uppercase text-[#4A5D73]">
                CLOUD SYNC ACCOUNT
              </div>
              {auth.authenticated ? (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#182433]">
                      {auth.email || auth.displayName}
                    </div>
                    <div className="text-[11px] text-[#247A61]">
                      Neon Postgres sync active
                    </div>
                  </div>
                  <SignOutButton className="min-h-[40px] rounded-xl border-2 border-[#182433] bg-[#DDE7F2] px-3 py-2 text-xs font-bold text-[#182433]" />
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-[11px] text-[#4A5D73]">
                    Playing as guest (leaderboard works!). Sign in to sync active runs across devices.
                  </p>
                  <Link
                    href="/auth"
                    className="flex min-h-[42px] shrink-0 items-center rounded-xl bg-[#DDE7F2] px-3.5 py-2 font-mono text-xs font-bold text-[#182433]"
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
