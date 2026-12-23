"use client";

import type { GameMode, GameState, MedalTier } from "@/engine/types";
import { randomHandle } from "./handles";

const KEYS = {
  activeSave: "vendbench:active_save:v1",
  guestId: "vendbench:guest_id:v1",
  displayName: "vendbench:display_name:v1",
  localRuns: "vendbench:completed_runs:v1",
  pendingSync: "vendbench:pending_sync:v1",
  meta: "vendbench:meta:v1",
  muted: "vendbench:muted:v1",
  tutorialDone: "vendbench:tutorial_done:v1",
} as const;

export interface LocalCompletedRun {
  id: string;
  mode: GameMode;
  hardMode: boolean;
  isPractice: boolean;
  seed: string;
  finalNetWorth: number;
  beatFrontier: boolean;
  daysSurvived: number;
  medal: MedalTier;
  displayName: string;
  createdAt: string;
}

export interface MetaProgress {
  runsCompleted: number;
  dailyDatesCompleted: string[]; // unique YYYY-MM-DD dates completed (never reset!)
  frontierWins: number;
  goldMedals: number;
  bestNetWorth: number;
  totalUnitsSold: number;
  fogWins: number;
}

export interface MetaMilestone {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  pct: number;
  unlocked: boolean;
}

const DEFAULT_META: MetaProgress = {
  runsCompleted: 0,
  dailyDatesCompleted: [],
  frontierWins: 0,
  goldMedals: 0,
  bestNetWorth: 0,
  totalUnitsSold: 0,
  fogWins: 0,
};

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "guest-ssr";
  const existing = window.localStorage.getItem(KEYS.guestId);
  if (existing && existing.length > 4) return existing;
  const created =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `g_${crypto.randomUUID()}`
      : `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(KEYS.guestId, created);
  return created;
}

export function getLocalDisplayName(): string {
  if (typeof window === "undefined") return "NeonVendor-01";
  const existing = window.localStorage.getItem(KEYS.displayName);
  if (existing && existing.trim()) return existing.trim();
  const generated = randomHandle();
  window.localStorage.setItem(KEYS.displayName, generated);
  return generated;
}

export function setLocalDisplayName(name: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEYS.displayName, name);
}

export function getMuteSetting(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(KEYS.muted) === "1";
}

export function setMuteSetting(muted: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEYS.muted, muted ? "1" : "0");
}

export function getTutorialCompleted(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(KEYS.tutorialDone) === "1";
}

export function setTutorialCompleted(done: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEYS.tutorialDone, done ? "1" : "0");
}

export function loadActiveSaveLocal(): GameState | null {
  const saved = safeReadJson<GameState | null>(KEYS.activeSave, null);
  if (!saved || saved.version !== 1) return null;
  return saved;
}

export function saveActiveStateLocal(state: GameState): void {
  safeWriteJson(KEYS.activeSave, state);
}

export function clearActiveSaveLocal(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEYS.activeSave);
}

export function loadLocalRuns(): LocalCompletedRun[] {
  return safeReadJson<LocalCompletedRun[]>(KEYS.localRuns, []);
}

export function hasCompletedOfficialDaily(seed: string): boolean {
  const runs = loadLocalRuns();
  return runs.some((r) => r.mode === "daily" && r.seed === seed && !r.isPractice);
}

export function loadMetaProgress(): MetaProgress {
  const meta = safeReadJson<MetaProgress>(KEYS.meta, DEFAULT_META);
  return {
    ...DEFAULT_META,
    ...meta,
    dailyDatesCompleted: Array.isArray(meta.dailyDatesCompleted) ? meta.dailyDatesCompleted : [],
  };
}

export function recordRunInMeta(run: LocalCompletedRun, unitsSold: number): MetaProgress {
  const prev = loadMetaProgress();
  const dailyDates = new Set(prev.dailyDatesCompleted);
  if (run.mode === "daily") {
    dailyDates.add(run.seed);
  }
  const next: MetaProgress = {
    runsCompleted: prev.runsCompleted + 1,
    dailyDatesCompleted: Array.from(dailyDates).sort(),
    frontierWins: prev.frontierWins + (run.beatFrontier ? 1 : 0),
    goldMedals:
      prev.goldMedals + (run.medal === "gold" || run.medal === "frontier" ? 1 : 0),
    bestNetWorth: Math.max(prev.bestNetWorth, run.finalNetWorth),
    totalUnitsSold: prev.totalUnitsSold + unitsSold,
    fogWins: prev.fogWins + (run.hardMode && run.daysSurvived >= 30 ? 1 : 0),
  };
  safeWriteJson(KEYS.meta, next);
  return next;
}

export function getMetaMilestones(meta: MetaProgress): MetaMilestone[] {
  const defs: Omit<MetaMilestone, "pct" | "unlocked">[] = [
    {
      id: "first_finish",
      title: "30-Day Operator",
      description: "Complete your first VendBench run",
      current: meta.runsCompleted,
      target: 1,
    },
    {
      id: "gold_tier",
      title: "Gold Cabinet Mogul",
      description: "Reach $5,500 Net Worth in a run",
      current: meta.bestNetWorth,
      target: 5500,
    },
    {
      id: "beat_frontier",
      title: "Frontier Slayer",
      description: "Outperform Frontier-V3 on any seed",
      current: meta.frontierWins,
      target: 1,
    },
    {
      id: "daily_veteran",
      title: "5-Day Benchmark Club",
      description: "Complete 5 cumulative Daily Benchmarks",
      current: meta.dailyDatesCompleted.length,
      target: 5,
    },
    {
      id: "volume_king",
      title: "2,500 Units Vended",
      description: "Sell 2,500 cumulative items across all runs",
      current: meta.totalUnitsSold,
      target: 2500,
    },
    {
      id: "fog_master",
      title: "Fog-of-War Specialist",
      description: "Survive 30 days in Hard Mode: AI Fog",
      current: meta.fogWins,
      target: 1,
    },
  ];

  return defs.map((d) => {
    const clamped = Math.min(d.current, d.target);
    const pct = Math.min(100, Math.round((clamped / d.target) * 100));
    return {
      ...d,
      current: clamped,
      pct,
      unlocked: d.current >= d.target,
    };
  });
}

export function getClosestUpcomingMilestone(meta: MetaProgress): MetaMilestone {
  const all = getMetaMilestones(meta);
  const locked = all.filter((m) => !m.unlocked);
  if (locked.length === 0) return all[all.length - 1]!;
  // Sort by highest percentage progress (closest to unlocking!)
  locked.sort((a, b) => b.pct - a.pct);
  return locked[0]!;
}

export async function syncActiveSaveRemote(state: GameState): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  try {
    await fetch("/api/saves", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: state.mode,
        seed: state.seed,
        day: state.day,
        stateJson: state,
      }),
    });
  } catch {
    // offline or unauthenticated; localStorage is source of truth until reconnect
  }
}

export async function fetchActiveSaveRemote(): Promise<GameState | null> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return null;
  try {
    const res = await fetch("/api/saves", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { save?: { state_json?: GameState } | null };
    return data.save?.state_json ?? null;
  } catch {
    return null;
  }
}

export async function recordCompletedRun(
  run: LocalCompletedRun,
  receiptJson: unknown,
): Promise<{ synced: boolean }> {
  const existing = loadLocalRuns();
  const deduped = [run, ...existing.filter((r) => r.id !== run.id)].slice(0, 60);
  safeWriteJson(KEYS.localRuns, deduped);

  const payload = {
    id: run.id,
    guestId: getOrCreateGuestId(),
    displayName: run.displayName,
    mode: run.mode,
    hardMode: run.hardMode,
    isPractice: run.isPractice,
    seed: run.seed,
    finalNetWorth: run.finalNetWorth,
    beatFrontier: run.beatFrontier,
    daysSurvived: run.daysSurvived,
    medal: run.medal,
    receiptJson,
  };

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const queue = safeReadJson<unknown[]>(KEYS.pendingSync, []);
    queue.push(payload);
    safeWriteJson(KEYS.pendingSync, queue.slice(-20));
    return { synced: false };
  }

  try {
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { synced: res.ok };
  } catch {
    const queue = safeReadJson<unknown[]>(KEYS.pendingSync, []);
    queue.push(payload);
    safeWriteJson(KEYS.pendingSync, queue.slice(-20));
    return { synced: false };
  }
}

export async function flushPendingSyncs(): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  const queue = safeReadJson<unknown[]>(KEYS.pendingSync, []);
  if (queue.length === 0) return;

  const remaining: unknown[] = [];
  for (const payload of queue) {
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) remaining.push(payload);
    } catch {
      remaining.push(payload);
    }
  }
  safeWriteJson(KEYS.pendingSync, remaining);
}
