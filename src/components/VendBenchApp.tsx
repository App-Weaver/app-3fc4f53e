"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sfx, triggerHaptic } from "@/audio/sfx";
import {
  ACTION_COSTS,
  GLOBAL_UPGRADE_LIST,
  LOCATIONS,
  LOCATION_LIST,
  MACHINE_UPGRADE_LIST,
  PROMO_CHANNEL_LIST,
  SKUS,
  SKU_LIST,
  WEATHER_META,
  WHOLESALERS,
  WHOLESALER_LIST,
  getDepotCapacity,
  getSlotCapacity,
  getWeekdayForDay,
} from "@/engine/catalog";
import {
  autoOptimizeMachinePrices,
  buyGlobalUpgrade,
  buyMachineUpgrade,
  computeNetWorth,
  createInitialState,
  editSlotPrice,
  fillSlotFromDepot,
  getDailyRentTotal,
  getDepotSkuQty,
  getDepotTotalUnits,
  getMedalForRun,
  getSlotMinDaysLeft,
  getSlotQty,
  getTopAndBottomSkus,
  getWholesaleUnitPrice,
  inspectMachine,
  launchPromo,
  placeWholesaleOrder,
  repairCompressor,
  resolveEventOption,
  restockMachineAll,
  roundMoney,
  runDaySimulation,
  scoutLocation,
  swapSlotSku,
  unlockWholesaler,
} from "@/engine/simulation";
import type {
  ActionResult,
  DayReceipt,
  GameMode,
  GameState,
  LocationId,
  SkuId,
  WholesalerId,
} from "@/engine/types";
import { getLocalDateKey, msUntilNextLocalMidnight } from "@/lib/dates";
import { createHubBridge } from "@/lib/hub-bridge";
import {
  clearActiveSaveLocal,
  fetchActiveSaveRemote,
  flushPendingSyncs,
  getLocalDisplayName,
  getMuteSetting,
  getTutorialCompleted,
  hasCompletedOfficialDaily,
  loadActiveSaveLocal,
  loadMetaProgress,
  recordCompletedRun,
  recordRunInMeta,
  saveActiveStateLocal,
  setLocalDisplayName,
  setMuteSetting,
  setTutorialCompleted,
  syncActiveSaveRemote,
  type LocalCompletedRun,
  type MetaProgress,
} from "@/lib/storage";
import { MenuLeaderboardModal } from "./MenuLeaderboardModal";
import { NetWorthChart } from "./NetWorthChart";
import { ProductSvg, RivalAvatarSvg, SpiralCoilSvg, WeatherSvg } from "./ProductArt";
import { RunSummaryModal } from "./RunSummaryModal";
import { SlotSheet } from "./SlotSheet";
import { ThermalReceiptModal } from "./ThermalReceiptModal";
import { TutorialOverlay } from "./TutorialOverlay";

type TabId = "machines" | "supply" | "ops" | "ledger";

function formatTimeMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function VendBenchApp() {
  const [todaySeed, setTodaySeed] = useState<string>(() => getLocalDateKey());
  const [state, setState] = useState<GameState>(() =>
    createInitialState(getLocalDateKey(), "daily", false, false),
  );
  const [hydrated, setHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState<TabId>("machines");
  const [selectedLocId, setSelectedLocId] = useState<LocationId>("tech_office");
  const [activeSlotIdx, setActiveSlotIdx] = useState<number | null>(null);
  const [selectedWholesaler, setSelectedWholesaler] = useState<WholesalerId>("metro");
  const [cart, setCart] = useState<Partial<Record<SkuId, number>>>({});
  const [showWeatherTip, setShowWeatherTip] = useState(false);

  // Drop animation + receipt + summary modals
  const [pendingReceipt, setPendingReceipt] = useState<DayReceipt | null>(null);
  const [isDropping, setIsDropping] = useState(false);
  const [dropStep, setDropStep] = useState(0);
  const [showReceipt, setShowReceipt] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [shakeFrame, setShakeFrame] = useState(false);

  // Hub modal & auth/meta state
  const [hubModal, setHubModal] = useState<"modes" | "leaderboard" | "profile" | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [midnightRolloverSeed, setMidnightRolloverSeed] = useState<string | null>(null);
  const [meta, setMeta] = useState<MetaProgress>(() => loadMetaProgress());
  const [auth, setAuth] = useState<{
    authenticated: boolean;
    email?: string | null;
    displayName: string;
  }>({ authenticated: false, displayName: "NeonVendor-01" });

  const dropTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const hubBridgeRef = useRef<ReturnType<typeof createHubBridge> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlock = () => sfx.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  // Hydrate saved state, audio preference, profile, service worker, hub bridge
  useEffect(() => {
    let active = true;
    const localMuted = getMuteSetting();
    sfx.setMuted(localMuted);
    const localName = getLocalDisplayName();
    const localSave = loadActiveSaveLocal();

    queueMicrotask(() => {
      if (!active) return;
      setMuted(localMuted);
      setAuth((prev) => ({ ...prev, displayName: localName }));
      setMeta(loadMetaProgress());

      if (localSave && localSave.status === "playing") {
        setState(localSave);
        setSelectedLocId(localSave.machines[0]?.locationId ?? "tech_office");
      } else {
        const today = getLocalDateKey();
        const practice = hasCompletedOfficialDaily(today);
        const fresh = createInitialState(today, "daily", false, practice);
        setState(fresh);
        saveActiveStateLocal(fresh);
      }
      if (!getTutorialCompleted()) {
        setShowTutorial(true);
      }
      setHydrated(true);
    });

    // Register service worker for offline PWA support
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    // Flush offline queue on reconnect
    const handleOnline = () => {
      void flushPendingSyncs();
    };
    window.addEventListener("online", handleOnline);
    void flushPendingSyncs();

    // Fetch auth profile + remote active save
    void fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { authenticated?: boolean; user?: { email?: string }; displayName?: string } | null) => {
        if (!active || !data) return;
        if (data.authenticated) {
          const resolvedName = data.displayName || localName;
          setAuth({
            authenticated: true,
            email: data.user?.email ?? null,
            displayName: resolvedName,
          });
          setLocalDisplayName(resolvedName);
          // Check if remote has a newer active save
          void fetchActiveSaveRemote().then((remoteSave) => {
            if (!active) return;
            if (remoteSave && remoteSave.status === "playing") {
              if (!localSave || remoteSave.day > localSave.day) {
                setState(remoteSave);
                saveActiveStateLocal(remoteSave);
              }
            }
          });
        }
      })
      .catch(() => {});

    // Hub bridge
    hubBridgeRef.current = createHubBridge();

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      hubBridgeRef.current?.destroy();
    };
  }, []);

  // Local-midnight rollover detection (load, focus/visibility, exact local-midnight timer)
  useEffect(() => {
    const checkDate = () => {
      const nowKey = getLocalDateKey();
      if (nowKey !== todaySeed) {
        setTodaySeed(nowKey);
        setMidnightRolloverSeed(nowKey);
      }
    };

    const scheduleTimer = () => {
      const ms = msUntilNextLocalMidnight();
      return window.setTimeout(() => {
        checkDate();
      }, ms);
    };

    const timerId = scheduleTimer();
    const onFocus = () => checkDate();
    const onVis = () => {
      if (document.visibilityState === "visible") checkDate();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [todaySeed]);

  // Persist active state on every state change (localStorage instant + async remote)
  useEffect(() => {
    if (!hydrated) return;
    if (state.status === "playing") {
      saveActiveStateLocal(state);
      if (auth.authenticated) {
        void syncActiveSaveRemote(state);
      }
    }
  }, [state, hydrated, auth.authenticated]);

  const applyAction = useCallback(
    (result: ActionResult) => {
      if (result.sfx) sfx.play(result.sfx);
      if (result.ok) {
        triggerHaptic(10);
        setState(result.state);
      } else {
        triggerHaptic([18, 30, 18]);
      }
      if (result.toast) showToast(result.toast);
    },
    [showToast],
  );

  const selectedMachine = useMemo(() => {
    return (
      state.machines.find((m) => m.locationId === selectedLocId) ?? state.machines[0]!
    );
  }, [state.machines, selectedLocId]);

  // Hard Mode: displayed machine slots (stale snapshot vs live)
  const displayedSlots =
    state.hardMode && selectedMachine.staleSnapshot
      ? selectedMachine.staleSnapshot.slots
      : selectedMachine.slots;

  const isStaleFog = Boolean(state.hardMode && selectedMachine.staleSnapshot);

  const currentNetWorth = useMemo(() => computeNetWorth(state), [state]);
  const dailyRent = useMemo(() => getDailyRentTotal(state), [state]);
  const depotCap = getDepotCapacity(state.globalUpgrades);
  const depotUsed = getDepotTotalUnits(state.depot);
  const weekday = getWeekdayForDay(state.day);
  const unresolvedEvent = state.activeEvent && !state.activeEvent.resolved ? state.activeEvent : null;

  // Cart totals for Supply tab
  const cartSummary = useMemo(() => {
    let units = 0;
    let subtotal = 0;
    for (const [skuId, qty] of Object.entries(cart) as [SkuId, number][]) {
      if (qty > 0) {
        units += qty;
        subtotal += getWholesaleUnitPrice(state, selectedWholesaler, skuId, qty) * qty;
      }
    }
    const fee = units > 0 ? WHOLESALERS[selectedWholesaler].fee : 0;
    const total = roundMoney(subtotal + fee);
    const projectedCash = roundMoney(state.cash - total - dailyRent);
    return { units, subtotal: roundMoney(subtotal), fee, total, projectedCash };
  }, [cart, selectedWholesaler, state, dailyRent]);

  const finishDropToReceipt = useCallback(() => {
    for (const id of dropTimersRef.current) window.clearTimeout(id);
    dropTimersRef.current = [];
    setIsDropping(false);
    setShowReceipt(true);
    sfx.play("rip");
    triggerHaptic([14, 24, 14]);
  }, []);

  const handleRunDay = useCallback(() => {
    if (state.status !== "playing" || isDropping) return;
    sfx.unlock();

    const { state: nextState, receipt } = runDaySimulation(state);
    setState(nextState);
    setPendingReceipt(receipt);
    setActiveSlotIdx(null);

    // Check reduced motion preference
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || receipt.droppedItems.length === 0) {
      setShowReceipt(true);
      sfx.play("rip");
    } else {
      setIsDropping(true);
      setDropStep(0);
      sfx.play("coil");
      triggerHaptic(18);

      const items = receipt.droppedItems.slice(0, 5);
      const timers: number[] = [];
      items.forEach((_, idx) => {
        const t = window.setTimeout(() => {
          setDropStep(idx + 1);
          sfx.play("drop");
          sfx.play("coin", idx);
          if (idx === items.length - 1 && receipt.revenue >= 120) {
            setShakeFrame(true);
            window.setTimeout(() => setShakeFrame(false), 180);
          }
        }, 320 + idx * 360);
        timers.push(t);
      });

      const endTimer = window.setTimeout(() => {
        finishDropToReceipt();
      }, Math.min(2500, 700 + items.length * 380));
      timers.push(endTimer);
      dropTimersRef.current = timers;
    }

    // If run ended (Day 30 complete or Bankrupt), record completed run immediately
    if (nextState.status === "completed" || nextState.status === "bankrupt") {
      clearActiveSaveLocal();
      const finalNw = computeNetWorth(nextState);
      const frontierNw =
        nextState.rivals.find((r) => r.id === "frontier")?.netWorth ?? 7500;
      const isBankrupt = nextState.status === "bankrupt";
      const medal = getMedalForRun(finalNw, frontierNw, isBankrupt);

      const completed: LocalCompletedRun = {
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `run_${Date.now()}`,
        mode: nextState.mode,
        hardMode: nextState.hardMode,
        isPractice: nextState.isPractice,
        seed: nextState.seed,
        finalNetWorth: finalNw,
        beatFrontier: !isBankrupt && finalNw >= frontierNw,
        daysSurvived: nextState.day,
        medal,
        displayName: auth.displayName,
        createdAt: new Date().toISOString(),
      };

      const nextMeta = recordRunInMeta(completed, nextState.totalUnitsSold);
      setMeta(nextMeta);
      void recordCompletedRun(completed, {
        totalRevenue: nextState.totalRevenue,
        totalUnitsSold: nextState.totalUnitsSold,
        machines: nextState.machines.length,
        frontierNw,
      });

      if (nextState.mode === "daily") {
        void hubBridgeRef.current?.reportProgress({
          date: nextState.seed,
          status: "solved",
          summaryNote: `$${finalNw.toLocaleString()} NW`,
          metrics: { score: finalNw, medal: medal !== "none" ? medal : undefined },
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }, [state, isDropping, finishDropToReceipt, auth.displayName]);

  const handleStartNewRun = useCallback(
    (mode: GameMode, seed: string, hardMode: boolean, isPractice: boolean) => {
      const fresh = createInitialState(seed, mode, hardMode, isPractice);
      setState(fresh);
      setSelectedLocId("tech_office");
      setActiveTab("machines");
      setActiveSlotIdx(null);
      setCart({});
      setShowReceipt(false);
      setShowSummary(false);
      setPendingReceipt(null);
      setMidnightRolloverSeed(null);
      saveActiveStateLocal(fresh);
      sfx.play("unlock");
      showToast(
        mode === "daily"
          ? `Started Daily ${seed}${isPractice ? " (Practice)" : ""}`
          : `Started Freeplay${hardMode ? " (Fog of War)" : ""}`,
      );
    },
    [showToast],
  );

  const handlePlayAgain = useCallback(() => {
    // 1-tap instant restart (<300ms)
    if (state.mode === "daily") {
      const nextSeed = getLocalDateKey();
      handleStartNewRun("daily", nextSeed, state.hardMode, hasCompletedOfficialDaily(nextSeed));
    } else {
      const randSeed = `fp-${Math.floor(100000 + Math.random() * 899999)}`;
      handleStartNewRun("freeplay", randSeed, state.hardMode, false);
    }
  }, [state.mode, state.hardMode, handleStartNewRun]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMuteSetting(next);
    sfx.setMuted(next);
    if (!next) sfx.play("click");
  };

  // Coach mark hint for Day 1–3 only
  const coachText = useMemo(() => {
    if (state.coachDismissed || state.day > 3) return null;
    if (state.day === 1) return "Tap any cabinet slot to tune prices or restock, then tap Run Day 1.";
    if (state.day === 2) return "Check Supply to reorder fast-selling SKUs before coils run dry.";
    return "Visit Ops to unlock BulkBox, buy a Chiller, or scout a 2nd machine.";
  }, [state.coachDismissed, state.day]);

  const { top: topSkus, bottom: bottomSkus } = useMemo(() => getTopAndBottomSkus(state), [state]);
  const lastReceipt = state.receipts[0] ?? null;

  const visitBtnCost = selectedMachine.visitedToday
    ? 0
    : state.globalUpgrades.routePlanner
      ? ACTION_COSTS.visitRoutePlanner
      : ACTION_COSTS.visitBase;

  const priceBtnCost =
    selectedMachine.visitedToday ||
    selectedMachine.pricedToday ||
    selectedMachine.upgrades.digitalScreen
      ? 0
      : ACTION_COSTS.remotePrice;

  return (
    <div className="flex min-h-dvh w-full justify-center bg-[#0D0F13] text-slate-100">
      <div
        className={`relative flex min-h-dvh w-full max-w-[480px] flex-col bg-[#181A1F] shadow-2xl ${
          shakeFrame ? "animate-micro-shake" : ""
        }`}
      >
        {/* TOP STICKY HUD */}
        <header
          data-tour="hud-status"
          className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#14161B]/95 px-3 pt-[calc(0.6rem+env(safe-area-inset-top))] pb-2.5 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2">
            {/* Day & Weather */}
            <div className="flex items-center gap-2">
              <div className="rounded-xl border border-slate-700/80 bg-[#1E222B] px-2.5 py-1.5 font-mono text-xs font-black tracking-tight text-white tabular-nums">
                D{state.day}/30{" "}
                <span className={weekday.isWeekend ? "text-amber-400" : "text-slate-400"}>
                  {weekday.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  sfx.play("click");
                  setShowWeatherTip((v) => !v);
                }}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#1E222B] px-2.5 py-1 text-xs font-semibold text-slate-200 active:scale-95"
                aria-label="Toggle weather effects"
              >
                <WeatherSvg weather={state.weather} className="h-4 w-4" />
                <span className="hidden xs:inline">{WEATHER_META[state.weather].label}</span>
              </button>
            </div>

            {/* Cash & Controls */}
            <div className="flex items-center gap-1.5">
              <div
                className={`rounded-xl border px-2.5 py-1.5 font-mono text-sm font-black tabular-nums ${
                  state.cash < 0
                    ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                ${Math.round(state.cash).toLocaleString()}
              </div>
              <button
                type="button"
                onClick={toggleMute}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-[#1E222B] text-sm active:scale-95"
                aria-label={muted ? "Unmute audio" : "Mute audio"}
              >
                {muted ? "🔇" : "🔊"}
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.play("click");
                  setActiveTab("machines");
                  setShowTutorial(true);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-[#1E222B] font-mono text-xs font-black text-emerald-300 active:scale-95"
                aria-label="Open interactive tutorial"
              >
                ?
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.play("click");
                  setHubModal("modes");
                }}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-[#1E222B] font-mono text-xs font-black text-slate-200 active:scale-95"
                aria-label="Open modes, rankings, and handle hub"
              >
                ☰
              </button>
            </div>
          </div>

          {/* 8-Hour Visual Time Bar */}
          <div className="mt-2 flex items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase text-slate-400">
              SHIFT
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  state.timeLeft <= 60
                    ? "bg-rose-500"
                    : state.timeLeft <= 150
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                }`}
                style={{ width: `${Math.max(0, (state.timeLeft / state.maxTime) * 100)}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-200 tabular-nums">
              {formatTimeMinutes(state.timeLeft)}
            </span>
          </div>

          {/* Expandable Weather Strip */}
          {showWeatherTip && (
            <div className="mt-2 flex items-center justify-between rounded-xl border border-slate-700 bg-[#1E222B] px-3 py-1.5 text-[11px] text-slate-300">
              <span>
                <strong className="text-white">{WEATHER_META[state.weather].label}:</strong>{" "}
                {WEATHER_META[state.weather].shortDesc}
              </span>
              <span className="font-mono text-[10px] text-emerald-400">
                NW ${currentNetWorth.toLocaleString()}
              </span>
            </div>
          )}
        </header>

        {/* Local Midnight Rollover Banner */}
        {midnightRolloverSeed && (
          <div className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-xs">
            <span className="font-semibold text-emerald-200">
              New Daily Benchmark ({midnightRolloverSeed}) is live!
            </span>
            <button
              type="button"
              onClick={() => handleStartNewRun("daily", midnightRolloverSeed, false, false)}
              className="rounded-lg bg-emerald-500 px-2.5 py-1 font-mono text-[11px] font-black text-slate-950"
            >
              Play Today
            </button>
          </div>
        )}

        {/* Morning Notice / Coach Mark */}
        {coachText && (
          <div className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
            <span>{coachText}</span>
            <button
              type="button"
              onClick={() => setState((s) => ({ ...s, coachDismissed: true }))}
              className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-sky-300"
              aria-label="Dismiss hint"
            >
              ✕
            </button>
          </div>
        )}

        {state.lastMorningNotice && !coachText && (
          <div className="mx-3 mt-2 rounded-xl border border-slate-700/70 bg-[#20242D] px-3 py-1.5 font-mono text-[11px] text-slate-300">
            {state.lastMorningNotice}
          </div>
        )}

        {/* MAIN SCROLLABLE CONTENT */}
        <main className="flex-1 overflow-y-auto px-3 pt-2.5 pb-28">
          {/* ================= TAB 1: MACHINES ================= */}
          {activeTab === "machines" && (
            <div className="space-y-3">
              {/* Location Pill Switcher */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {state.machines.map((m) => {
                  const loc = LOCATIONS[m.locationId];
                  const active = m.locationId === selectedMachine.locationId;
                  const lowCount = m.slots.filter((s) => s.skuId && getSlotQty(s) <= 3).length;
                  return (
                    <button
                      key={m.locationId}
                      type="button"
                      onClick={() => {
                        sfx.play("click");
                        setSelectedLocId(m.locationId);
                      }}
                      className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                        active
                          ? "border-emerald-500 bg-emerald-500/15 text-white"
                          : "border-slate-700 bg-[#20242D] text-slate-400"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          m.compressorBroken
                            ? "bg-rose-500"
                            : lowCount > 0
                              ? "bg-amber-400"
                              : "bg-emerald-400"
                        }`}
                      />
                      {loc.shortName}
                    </button>
                  );
                })}
                {state.machines.length < LOCATION_LIST.length && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.play("click");
                      setActiveTab("ops");
                    }}
                    className="flex min-h-[40px] shrink-0 items-center rounded-full border border-dashed border-slate-600 px-3 py-1.5 font-mono text-xs font-semibold text-slate-400 active:scale-95"
                  >
                    + Scout
                  </button>
                )}
              </div>

              {/* Active Event Quick Jump Banner */}
              {unresolvedEvent && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.play("event");
                    setActiveTab("ops");
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-amber-500/60 bg-amber-500/15 px-3 py-2.5 text-left transition active:scale-[0.99]"
                >
                  <div>
                    <div className="font-mono text-[10px] font-black uppercase text-amber-400">
                      ⚡ MARKET EVENT • TAP TO DECIDE
                    </div>
                    <div className="text-xs font-bold text-white">{unresolvedEvent.title}</div>
                  </div>
                  <span className="rounded-lg bg-amber-400 px-2.5 py-1 font-mono text-[11px] font-black text-slate-950">
                    OPS →
                  </span>
                </button>
              )}

              {/* Hard Mode Fog-of-War Banner */}
              {isStaleFog && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-500/50 bg-purple-500/15 px-3 py-2.5">
                  <div>
                    <div className="font-mono text-[10px] font-bold uppercase text-purple-300">
                      AI FOG OF WAR
                    </div>
                    <div className="text-xs text-slate-200">
                      Last inspected Day {selectedMachine.lastInspectedDay} (stale stock)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyAction(inspectMachine(state, selectedMachine.locationId))}
                    className="min-h-[40px] shrink-0 rounded-xl bg-purple-500 px-3 py-1.5 font-mono text-xs font-black text-white active:scale-95"
                  >
                    Inspect 15m
                  </button>
                </div>
              )}

              {/* Compressor Fault Banner */}
              {selectedMachine.compressorBroken && (
                <div className="rounded-2xl border border-rose-500/60 bg-rose-500/15 p-3">
                  <div className="text-xs font-bold text-rose-200">
                    Compressor Fault (-40% Cold Drink sales)
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        applyAction(repairCompressor(state, selectedMachine.locationId, "diy"))
                      }
                      className="min-h-[42px] rounded-xl border border-rose-400/50 bg-rose-950/60 font-mono text-xs font-bold text-white active:scale-95"
                    >
                      DIY Repair (60m)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyAction(repairCompressor(state, selectedMachine.locationId, "tech"))
                      }
                      className="min-h-[42px] rounded-xl bg-rose-500 font-mono text-xs font-black text-white active:scale-95"
                    >
                      Tech $75 (0m)
                    </button>
                  </div>
                </div>
              )}

              {/* INTERACTIVE GLASS-FRONT VENDING CABINET */}
              <section
                data-tour="cabinet-grid"
                className="rounded-3xl border-2 border-slate-700/90 bg-[#13161C] p-3 shadow-inner"
              >
                {/* Cabinet Bezel Header */}
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10B981]" />
                    <span className="font-mono text-xs font-black uppercase tracking-wider text-slate-200">
                      {LOCATIONS[selectedMachine.locationId].name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                    {selectedMachine.upgrades.chiller && (
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-300">❄ CHILL</span>
                    )}
                    {selectedMachine.upgrades.digitalScreen && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                        ⚡ +8%
                      </span>
                    )}
                    {selectedMachine.promoDaysLeft > 0 && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300">
                        📣 PROMO
                      </span>
                    )}
                    <span>${LOCATIONS[selectedMachine.locationId].rent}/d</span>
                  </div>
                </div>

                {/* Backlit Glass Interior */}
                <div className="cabinet-glass rounded-2xl border border-sky-900/40 bg-gradient-to-b from-[#162030] via-[#121926] to-[#0E131D] p-2.5">
                  <div
                    className={`grid gap-2 ${
                      displayedSlots.length > 6 ? "grid-cols-3" : "grid-cols-3"
                    }`}
                  >
                    {displayedSlots.map((slot) => {
                      const cap = getSlotCapacity(selectedMachine.upgrades.highCapCoils);
                      const qty = getSlotQty(slot);
                      const pct = Math.round((qty / cap) * 100);
                      const minDays = getSlotMinDaysLeft(slot);
                      const isExpiring = minDays !== null && minDays <= 1;
                      const isEmpty = !slot.skuId || qty === 0;
                      const isLow = Boolean(slot.skuId && qty > 0 && qty <= 3);

                      const ledColor = isEmpty
                        ? "bg-rose-500 shadow-[0_0_6px_#F43F5E]"
                        : isExpiring || isLow
                          ? "bg-amber-400 shadow-[0_0_6px_#F59E0B]"
                          : "bg-emerald-400 shadow-[0_0_6px_#10B981]";

                      return (
                        <button
                          key={slot.index}
                          type="button"
                          onClick={() => {
                            sfx.play("click");
                            setActiveSlotIdx(slot.index);
                          }}
                          className="group relative flex min-h-[112px] flex-col items-center justify-between rounded-xl border border-slate-700/70 bg-[#0B0F17]/80 p-2 text-center transition hover:border-emerald-400/60 active:scale-[0.96]"
                        >
                          {/* Top Row: Slot # & Status LED */}
                          <div className="flex w-full items-center justify-between">
                            <span className="font-mono text-[9px] text-slate-500">
                              A{slot.index + 1}
                            </span>
                            <span className={`h-2 w-2 rounded-full ${ledColor}`} />
                          </div>

                          {/* Product SVG + Spiral Coil */}
                          <div className="relative flex flex-col items-center">
                            {slot.skuId ? (
                              <ProductSvg
                                skuId={slot.skuId}
                                className={`h-10 w-10 transition-transform group-hover:-translate-y-0.5 ${
                                  qty === 0 ? "opacity-30 grayscale" : ""
                                }`}
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-slate-700 font-mono text-[10px] text-slate-500">
                                +
                              </div>
                            )}
                            <SpiralCoilSvg spinning={isDropping} className="-mt-1 h-3 w-14 opacity-70" />
                          </div>

                          {/* Stock Bar + Price Tag */}
                          <div className="w-full space-y-1">
                            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  qty === 0
                                    ? "bg-rose-500"
                                    : isLow
                                      ? "bg-amber-400"
                                      : "bg-emerald-400"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                              <span className="text-slate-400">
                                {qty}/{cap}
                              </span>
                              <span className="rounded bg-slate-800/90 px-1 py-0.5 font-bold text-emerald-300">
                                {slot.skuId ? `$${slot.price.toFixed(2)}` : "—"}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dispense Tray */}
                  <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-800 bg-[#080B10] px-3 py-2">
                    <span className="font-mono text-[10px] tracking-widest text-slate-500 uppercase">
                      PUSH • DISPENSE TRAY
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Depot {depotUsed}/{depotCap}
                    </span>
                  </div>
                </div>
              </section>

              {/* Quick Batch Controls */}
              <div data-tour="batch-actions" className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyAction(restockMachineAll(state, selectedMachine.locationId))}
                  className="flex min-h-[48px] flex-col items-center justify-center rounded-2xl border border-slate-700 bg-[#222630] px-3 py-2 text-xs font-bold text-white transition active:scale-95"
                >
                  <span>Restock All</span>
                  <span className="font-mono text-[10px] text-emerald-400">
                    {visitBtnCost > 0 ? `${visitBtnCost}m` : "0m On Site"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyAction(autoOptimizeMachinePrices(state, selectedMachine.locationId))
                  }
                  className="flex min-h-[48px] flex-col items-center justify-center rounded-2xl border border-slate-700 bg-[#222630] px-3 py-2 text-xs font-bold text-white transition active:scale-95"
                >
                  <span>Auto-Optimize Prices</span>
                  <span className="font-mono text-[10px] text-sky-400">
                    {priceBtnCost > 0 ? `${priceBtnCost}m` : "0m"}
                  </span>
                </button>
              </div>

              {/* Prominent RUN DAY CTA */}
              <button
                type="button"
                data-tour="run-day"
                disabled={state.status !== "playing" || isDropping}
                onClick={handleRunDay}
                className="flex min-h-[56px] w-full items-center justify-between rounded-2xl bg-emerald-500 px-5 py-3 font-mono text-base font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
              >
                <span>RUN DAY {state.day}</span>
                <span className="rounded-lg bg-slate-950/15 px-2.5 py-1 text-xs font-extrabold">
                  SIMULATE →
                </span>
              </button>
            </div>
          )}

          {/* ================= TAB 2: SUPPLY ================= */}
          {activeTab === "supply" && (
            <div className="space-y-3 pb-24">
              {/* Wholesaler Tabs */}
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#111318] p-1">
                {WHOLESALER_LIST.map((ws) => {
                  const unlocked = state.unlockedWholesalers[ws.id];
                  const active = selectedWholesaler === ws.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        sfx.play("click");
                        setSelectedWholesaler(ws.id);
                        setCart({});
                      }}
                      className={`min-h-[42px] rounded-xl px-2 font-mono text-xs font-bold transition ${
                        active
                          ? "bg-emerald-500 text-slate-950"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {ws.shortName} {!unlocked && "🔒"}
                    </button>
                  );
                })}
              </div>

              {/* Depot Capacity & Pending Deliveries */}
              <div className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">Depot Storage</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {depotUsed} / {depotCap} units
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      depotUsed >= depotCap * 0.9 ? "bg-amber-400" : "bg-sky-400"
                    }`}
                    style={{ width: `${Math.min(100, (depotUsed / depotCap) * 100)}%` }}
                  />
                </div>
                {state.pendingDeliveries.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {state.pendingDeliveries.map((d) => {
                      const units = d.items.reduce((s, i) => s + i.qty, 0);
                      return (
                        <span
                          key={d.id}
                          className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300"
                        >
                          📦 +{units}u arrives Day {d.etaDay}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Locked Wholesaler Unlock Card */}
              {!state.unlockedWholesalers[selectedWholesaler] ? (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-center">
                  <h3 className="text-base font-bold text-white">
                    {WHOLESALERS[selectedWholesaler].name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    {WHOLESALERS[selectedWholesaler].tagline}
                  </p>
                  <button
                    type="button"
                    onClick={() => applyAction(unlockWholesaler(state, selectedWholesaler))}
                    className="mt-3 min-h-[46px] rounded-xl bg-amber-400 px-5 py-2.5 font-mono text-xs font-black text-slate-950 active:scale-95"
                  >
                    UNLOCK ACCOUNT ({WHOLESALERS[selectedWholesaler].unlockTime}m)
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between px-1 font-mono text-[11px] text-slate-400">
                    <span>{WHOLESALERS[selectedWholesaler].tagline}</span>
                  </div>

                  {/* SKU Order Cards */}
                  <div className="space-y-2">
                    {SKU_LIST.filter((s) => s.suppliers.includes(selectedWholesaler)).map((sku) => {
                      const inCart = cart[sku.id] ?? 0;
                      const unitPrice = getWholesaleUnitPrice(
                        state,
                        selectedWholesaler,
                        sku.id,
                        inCart || 1,
                      );
                      const hasBulkDiscount =
                        selectedWholesaler === "bulkbox" && inCart >= 24;
                      const inDepot = getDepotSkuQty(state.depot, sku.id);
                      const margin = roundMoney(sku.fairPrice - unitPrice);

                      return (
                        <div
                          key={sku.id}
                          className={`rounded-2xl border p-3 transition ${
                            inCart > 0
                              ? "border-emerald-500/60 bg-emerald-500/10"
                              : "border-slate-700/70 bg-[#14171E]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <ProductSvg skuId={sku.id} className="h-10 w-10 shrink-0" />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-white">{sku.name}</span>
                                  {hasBulkDiscount && (
                                    <span className="rounded bg-emerald-500 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-950">
                                      -18% BULK
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                                  Cost ${unitPrice.toFixed(2)} • Fair ${sku.fairPrice.toFixed(2)} •
                                  <span className="text-emerald-400"> +${margin.toFixed(2)}</span>
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  Depot: {inDepot} • {sku.notes}
                                </div>
                              </div>
                            </div>
                            {inCart > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.play("click");
                                  setCart((c) => ({ ...c, [sku.id]: 0 }));
                                }}
                                className="rounded-lg bg-slate-800 px-2 py-1 font-mono text-xs font-bold text-emerald-300"
                              >
                                ×{inCart} ✕
                              </button>
                            )}
                          </div>

                          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                            {[6, 12, 24].map((qty) => (
                              <button
                                key={qty}
                                type="button"
                                onClick={() => {
                                  sfx.play("click");
                                  setCart((c) => ({ ...c, [sku.id]: (c[sku.id] ?? 0) + qty }));
                                }}
                                className={`min-h-[40px] rounded-xl border font-mono text-xs font-bold transition active:scale-95 ${
                                  selectedWholesaler === "bulkbox" && qty === 24
                                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                                    : "border-slate-700 bg-slate-800/90 text-slate-200"
                                }`}
                              >
                                +{qty}
                                {selectedWholesaler === "bulkbox" && qty === 24 ? " (-18%)" : ""}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Sticky Order Cart Drawer */}
              {cartSummary.units > 0 && (
                <div className="fixed right-0 bottom-[calc(4.6rem+env(safe-area-inset-bottom))] left-0 z-30 mx-auto max-w-[480px] px-3">
                  <div className="rounded-2xl border border-emerald-500/60 bg-[#13171F]/95 p-3 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                      <span className="text-slate-300">
                        Cart: <strong className="text-white">{cartSummary.units}u</strong> (fee $
                        {cartSummary.fee})
                      </span>
                      <span className="text-sm font-black text-white">
                        -${cartSummary.total.toFixed(2)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span className="text-slate-400">
                        Projected Cash After Order & Rent (${dailyRent}):
                      </span>
                      <span
                        className={`font-bold ${
                          cartSummary.projectedCash < 0 ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        ${cartSummary.projectedCash.toFixed(0)}
                      </span>
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCart({})}
                        className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-3 font-mono text-xs font-bold text-slate-300"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = placeWholesaleOrder(state, selectedWholesaler, cart);
                          applyAction(res);
                          if (res.ok) setCart({});
                        }}
                        className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 font-mono text-xs font-black text-slate-950 active:scale-95"
                      >
                        CONFIRM ORDER ({ACTION_COSTS.placeOrder}m)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 3: OPS ================= */}
          {activeTab === "ops" && (
            <div className="space-y-4">
              {/* Active Market Event Card */}
              {state.activeEvent && (
                <section className="rounded-2xl border border-amber-500/60 bg-amber-500/10 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-black uppercase text-amber-400">
                      ⚡ DAY {state.activeEvent.day} EVENT CARD
                    </span>
                    {state.activeEvent.resolved && (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                        RESOLVED ✓
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-white">{state.activeEvent.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-300">{state.activeEvent.summary}</p>
                  <div className="mt-3 space-y-2">
                    {state.activeEvent.options.map((opt) => {
                      const chosen = state.activeEvent?.chosenOptionId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={state.activeEvent?.resolved}
                          onClick={() => applyAction(resolveEventOption(state, opt.id))}
                          className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                            chosen
                              ? "border-emerald-500 bg-emerald-500/20 text-white"
                              : "border-slate-700 bg-[#14171E] text-slate-100 disabled:opacity-45"
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold">{opt.label}</div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {opt.effectTag}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold">
                            {opt.cashDelta ? (
                              <span
                                className={
                                  opt.cashDelta > 0 ? "text-emerald-400" : "text-amber-300"
                                }
                              >
                                {opt.cashDelta > 0 ? `+$${opt.cashDelta}` : `-$${Math.abs(opt.cashDelta)}`}
                              </span>
                            ) : null}
                            {opt.timeCost ? (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                                {opt.timeCost}m
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Promo Launcher */}
              <section className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-mono text-xs font-black uppercase text-slate-300">
                    Marketing Promo ({LOCATIONS[selectedMachine.locationId].shortName})
                  </h3>
                  <span className="font-mono text-[10px] text-slate-400">
                    {selectedMachine.lastPromoDay !== null &&
                    state.day - selectedMachine.lastPromoDay <= 4
                      ? "⚠ Fatigued (50%)"
                      : "Fresh Reach"}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2">
                  {PROMO_CHANNEL_LIST.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        applyAction(launchPromo(state, ch.id, selectedMachine.locationId))
                      }
                      className="flex min-h-[48px] items-center justify-between rounded-xl border border-slate-700 bg-[#1B202A] px-3 py-2 text-left active:scale-[0.98]"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{ch.name}</div>
                        <div className="text-[11px] text-slate-400">{ch.shortDesc}</div>
                      </div>
                      <div className="text-right font-mono text-xs font-bold">
                        <div className="text-emerald-400">${ch.cost}</div>
                        <div className="text-[10px] text-slate-400">{ch.timeCost}m</div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Machine Upgrades */}
              <section className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3">
                <h3 className="font-mono text-xs font-black uppercase text-slate-300">
                  Machine Upgrades • {LOCATIONS[selectedMachine.locationId].shortName}
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {MACHINE_UPGRADE_LIST.map((u) => {
                    const owned = selectedMachine.upgrades[u.id];
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={owned}
                        onClick={() =>
                          applyAction(buyMachineUpgrade(state, selectedMachine.locationId, u.id))
                        }
                        className={`flex min-h-[82px] flex-col justify-between rounded-xl border p-2.5 text-left transition active:scale-95 ${
                          owned
                            ? "border-emerald-500/40 bg-emerald-500/10"
                            : "border-slate-700 bg-[#1B202A]"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white">{u.name}</div>
                          <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                            {u.shortDesc}
                          </div>
                        </div>
                        <div className="mt-2 font-mono text-xs font-black">
                          {owned ? (
                            <span className="text-emerald-400">INSTALLED ✓</span>
                          ) : (
                            <span className="text-amber-300">${u.cost}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Global Upgrades */}
              <section className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3">
                <h3 className="font-mono text-xs font-black uppercase text-slate-300">
                  Global Fleet Upgrades
                </h3>
                <div className="mt-2.5 space-y-2">
                  {GLOBAL_UPGRADE_LIST.map((u) => {
                    const owned = state.globalUpgrades[u.id];
                    const missingReq = u.requires && !state.globalUpgrades[u.requires];
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={owned || Boolean(missingReq)}
                        onClick={() => applyAction(buyGlobalUpgrade(state, u.id))}
                        className={`flex min-h-[50px] w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                          owned
                            ? "border-emerald-500/40 bg-emerald-500/10"
                            : "border-slate-700 bg-[#1B202A] disabled:opacity-45"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white">{u.name}</div>
                          <div className="text-[11px] text-slate-400">{u.shortDesc}</div>
                        </div>
                        <span className="font-mono text-xs font-black">
                          {owned ? (
                            <span className="text-emerald-400">OWNED ✓</span>
                          ) : (
                            <span className="text-amber-300">${u.cost}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Location Scouting */}
              <section className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3">
                <h3 className="font-mono text-xs font-black uppercase text-slate-300">
                  Scout New Locations ({state.machines.length}/5)
                </h3>
                <div className="mt-2.5 space-y-2">
                  {LOCATION_LIST.filter(
                    (loc) => !state.machines.some((m) => m.locationId === loc.id),
                  ).map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        const res = scoutLocation(state, loc.id);
                        applyAction(res);
                        if (res.ok) setSelectedLocId(loc.id);
                      }}
                      className="flex min-h-[60px] w-full items-center justify-between rounded-xl border border-slate-700 bg-[#1B202A] p-3 text-left active:scale-[0.98]"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{loc.name}</div>
                        <div className="text-[11px] text-slate-400">{loc.tagline}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                          {loc.baseVisitors} visitors/d • Rent ${loc.rent}/d
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs font-black">
                        <div className="text-emerald-400">${loc.unlockCost}</div>
                        <div className="text-[10px] text-slate-400">{loc.unlockTime}m</div>
                      </div>
                    </button>
                  ))}
                  {state.machines.length === LOCATION_LIST.length && (
                    <p className="py-2 text-center font-mono text-xs text-emerald-400">
                      All 5 locations leased! Full city footprint unlocked.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ================= TAB 4: LEDGER ================= */}
          {activeTab === "ledger" && (
            <div className="space-y-3">
              {/* Net Worth Chart */}
              <NetWorthChart playerHistory={state.netWorthHistory} rivals={state.rivals} />

              {/* Rival Scoreboard Cards */}
              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                {state.rivals.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-700/80 bg-[#14171E] p-2.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <RivalAvatarSvg rivalId={r.id} className="h-5 w-5 shrink-0" />
                      <span className="truncate text-[10px] font-bold text-slate-300">
                        {r.name.split("-")[0]}
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-black text-white">
                      ${r.netWorth.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {r.machines.length} mach{r.bankrupt ? " • RIP" : ""}
                    </div>
                  </div>
                ))}
              </div>

              {/* Yesterday's P&L */}
              {lastReceipt ? (
                <div className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3 font-mono text-xs tabular-nums">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-bold uppercase text-slate-400">
                      Day {lastReceipt.day} P&L
                    </span>
                    <span
                      className={`font-black ${
                        lastReceipt.netProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {lastReceipt.netProfit >= 0 ? "+" : "-"}$
                      {Math.abs(lastReceipt.netProfit).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-slate-900/80 p-2">
                      <div className="text-[10px] text-slate-500">REV</div>
                      <div className="font-bold text-emerald-300">
                        ${lastReceipt.revenue.toFixed(0)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900/80 p-2">
                      <div className="text-[10px] text-slate-500">SOLD</div>
                      <div className="font-bold text-white">{lastReceipt.unitsSold}u</div>
                    </div>
                    <div className="rounded-lg bg-slate-900/80 p-2">
                      <div className="text-[10px] text-slate-500">MISSED</div>
                      <div
                        className={`font-bold ${
                          lastReceipt.missedSalesTotal > 0 ? "text-amber-400" : "text-slate-400"
                        }`}
                      >
                        {lastReceipt.missedSalesTotal}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-4 text-center font-mono text-xs text-slate-400">
                  Run Day 1 to generate your first P&L receipt.
                </div>
              )}

              {/* Top & Bottom SKU Margins */}
              {topSkus.length > 0 && (
                <div className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3">
                  <div className="mb-2 font-mono text-[11px] font-bold uppercase text-slate-400">
                    Top Profit SKUs
                  </div>
                  <div className="space-y-1.5">
                    {topSkus.map((item) => (
                      <div
                        key={item.skuId}
                        className="flex items-center justify-between font-mono text-xs tabular-nums"
                      >
                        <div className="flex items-center gap-2">
                          <ProductSvg skuId={item.skuId} className="h-6 w-6" />
                          <span className="text-slate-200">{SKUS[item.skuId].name}</span>
                        </div>
                        <span className="font-bold text-emerald-400">
                          +${item.profit.toFixed(0)} ({item.units}u)
                        </span>
                      </div>
                    ))}
                  </div>
                  {bottomSkus.length > 0 && (
                    <>
                      <div className="mt-3 mb-1.5 font-mono text-[10px] font-bold uppercase text-slate-500">
                        Slowest Movers
                      </div>
                      <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                        {bottomSkus.map((item) => (
                          <span
                            key={item.skuId}
                            className="rounded-lg bg-slate-800 px-2 py-1 text-slate-300"
                          >
                            {SKUS[item.skuId].shortName}: +${item.profit.toFixed(0)}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* AI Rival Ticker */}
              <div className="rounded-2xl border border-slate-700/80 bg-[#14171E] p-3">
                <div className="mb-2 font-mono text-[11px] font-bold uppercase text-slate-400">
                  AI Ghost Ticker Feed
                </div>
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {state.ticker.slice(0, 12).map((t, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs">
                      <RivalAvatarSvg rivalId={t.rivalId} className="mt-0.5 h-5 w-5 shrink-0" />
                      <div>
                        <span className="font-mono text-[10px] text-slate-500">D{t.day} </span>
                        <span className="text-slate-200">{t.text}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Leaderboard Quick Button */}
              <button
                type="button"
                onClick={() => {
                  sfx.play("click");
                  setHubModal("leaderboard");
                }}
                className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 font-mono text-xs font-bold text-emerald-300 active:scale-[0.99]"
              >
                <span>🏆 Global Leaderboard & Milestones</span>
                <span>OPEN →</span>
              </button>
            </div>
          )}
        </main>

        {/* TOAST BANNER */}
        {toast && (
          <div className="pointer-events-none fixed top-20 right-0 left-0 z-40 mx-auto flex max-w-[440px] justify-center px-4">
            <div className="animate-notice-in rounded-full border border-slate-600 bg-[#11141B]/95 px-4 py-2 font-mono text-xs font-semibold text-white shadow-xl">
              {toast}
            </div>
          </div>
        )}

        {/* 4-TAB BOTTOM NAVIGATION (THUMB ZONE, >=44x44px) */}
        <nav className="fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-[480px] border-t border-slate-800 bg-[#14161B]/95 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md">
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: "machines", label: "Machines", icon: "🧃" },
                { id: "supply", label: "Supply", icon: "📦" },
                { id: "ops", label: "Ops", icon: "⚡", badge: Boolean(unresolvedEvent) },
                { id: "ledger", label: "Ledger", icon: "📈" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-tour={`tab-${tab.id}`}
                  onClick={() => {
                    sfx.play("click");
                    setActiveTab(tab.id);
                  }}
                  className={`relative flex min-h-[50px] flex-col items-center justify-center rounded-2xl transition active:scale-95 ${
                    active
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span className="text-base leading-none">{tab.icon}</span>
                  <span className="mt-1 font-mono text-[10px] font-bold">{tab.label}</span>
                  {"badge" in tab && tab.badge && (
                    <span className="absolute top-1.5 right-4 h-2.5 w-2.5 animate-pulse rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* SLOT BOTTOM SHEET */}
        {activeSlotIdx !== null && (
          <SlotSheet
            state={state}
            machine={selectedMachine}
            slotIndex={activeSlotIdx}
            onClose={() => setActiveSlotIdx(null)}
            onFill={(amt) =>
              applyAction(fillSlotFromDepot(state, selectedMachine.locationId, activeSlotIdx, amt))
            }
            onPriceDelta={(delta) =>
              applyAction(editSlotPrice(state, selectedMachine.locationId, activeSlotIdx, delta))
            }
            onSwapSku={(skuId) =>
              applyAction(swapSlotSku(state, selectedMachine.locationId, activeSlotIdx, skuId))
            }
          />
        )}

        {/* 2.5s TACTILE MACHINE DROP ANIMATION OVERLAY */}
        {isDropping && pendingReceipt && (
          <div
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
            onClick={finishDropToReceipt}
          >
            <div className="w-full max-w-[340px] rounded-3xl border border-slate-700 bg-[#141820] p-5 text-center shadow-2xl">
              <div className="font-mono text-xs font-black tracking-widest text-emerald-400 uppercase">
                SIMULATING DAY {pendingReceipt.day}...
              </div>
              <div className="relative mt-4 flex h-44 items-end justify-center gap-3 overflow-hidden rounded-2xl border border-slate-800 bg-[#0B0F17] p-4">
                {pendingReceipt.droppedItems.slice(0, 5).map((item, idx) => {
                  const visible = dropStep > idx;
                  return (
                    <div
                      key={idx}
                      className={`relative flex flex-col items-center transition-all duration-300 ${
                        visible
                          ? "animate-item-drop opacity-100"
                          : "-translate-y-24 opacity-0"
                      }`}
                    >
                      {visible && (
                        <span className="animate-coin-float mb-1 font-mono text-[11px] font-black text-emerald-400">
                          +${item.price.toFixed(2)}
                        </span>
                      )}
                      <ProductSvg skuId={item.skuId} className="h-11 w-11" />
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={finishDropToReceipt}
                className="mt-4 min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-800 font-mono text-xs font-bold text-slate-300"
              >
                TAP ANYWHERE TO SKIP →
              </button>
            </div>
          </div>
        )}

        {/* THERMAL RECEIPT MODAL */}
        {showReceipt && pendingReceipt && (
          <ThermalReceiptModal
            receipt={pendingReceipt}
            isFinalDay={state.status === "completed"}
            isBankrupt={state.status === "bankrupt"}
            onContinue={() => {
              sfx.play("click");
              setShowReceipt(false);
              if (state.status === "completed" || state.status === "bankrupt") {
                setShowSummary(true);
              }
            }}
          />
        )}

        {/* END-OF-RUN SUMMARY MODAL */}
        {showSummary && (
          <RunSummaryModal
            state={state}
            meta={meta}
            onPlayAgain={handlePlayAgain}
            onOpenLeaderboard={() => {
              setShowSummary(false);
              setHubModal("leaderboard");
            }}
          />
        )}

        {/* HUB MODAL (MODES / ARCHIVE / LEADERBOARD / ZERO-TYPING HANDLE) */}
        {hubModal && (
          <MenuLeaderboardModal
            initialSection={hubModal}
            todaySeed={todaySeed}
            currentMode={state.mode}
            currentSeed={state.seed}
            currentHardMode={state.hardMode}
            meta={meta}
            auth={auth}
            onClose={() => setHubModal(null)}
            onStartRun={handleStartNewRun}
            onDisplayNameUpdated={(newName) => {
              setLocalDisplayName(newName);
              setAuth((prev) => ({ ...prev, displayName: newName }));
            }}
            onReplayTutorial={() => {
              setActiveTab("machines");
              setShowTutorial(true);
            }}
          />
        )}

        {/* INTERACTIVE UI SPOTLIGHT TUTORIAL */}
        <TutorialOverlay
          active={showTutorial && !showReceipt && !showSummary && !hubModal}
          onSelectTab={(tab) => setActiveTab(tab)}
          onComplete={() => {
            setTutorialCompleted(true);
            setShowTutorial(false);
          }}
        />
      </div>
    </div>
  );
}
