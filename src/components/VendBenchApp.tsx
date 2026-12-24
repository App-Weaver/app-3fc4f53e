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

type ActiveView = "day" | "stock" | "supply" | "upgrades" | "lease" | "marketing" | "ledger";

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

  const [activeView, setActiveView] = useState<ActiveView>("day");
  const [selectedLocId, setSelectedLocId] = useState<LocationId>("tech_office");
  const [activeSlotIdx, setActiveSlotIdx] = useState<number | null>(null);
  const [orderingWholesaler, setOrderingWholesaler] = useState<WholesalerId | null>(null);
  const [cart, setCart] = useState<Partial<Record<SkuId, number>>>({});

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

  const ensureDayView = useCallback(() => {
    setActiveView("day");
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

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const handleOnline = () => {
      void flushPendingSyncs();
    };
    window.addEventListener("online", handleOnline);
    void flushPendingSyncs();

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

    hubBridgeRef.current = createHubBridge();

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      hubBridgeRef.current?.destroy();
    };
  }, []);

  // Local-midnight rollover detection
  useEffect(() => {
    const checkDate = () => {
      const nowKey = getLocalDateKey();
      if (nowKey !== todaySeed) {
        setTodaySeed(nowKey);
        setMidnightRolloverSeed(nowKey);
      }
    };

    const timerId = window.setTimeout(() => {
      checkDate();
    }, msUntilNextLocalMidnight());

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

  // Persist active state on every state change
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
  const minsWorked = state.maxTime - state.timeLeft;
  const shiftWorkedPct = Math.min(100, Math.max(0, (minsWorked / state.maxTime) * 100));

  // Fleet metrics for Day View task badges
  const lowOrEmptyCoils = useMemo(() => {
    let count = 0;
    for (const m of state.machines) {
      for (const s of m.slots) {
        if (!s.skuId || getSlotQty(s) <= 3) count += 1;
      }
    }
    return count;
  }, [state.machines]);

  const brokenMachines = useMemo(
    () => state.machines.filter((m) => m.compressorBroken),
    [state.machines],
  );

  const unownedLocations = useMemo(
    () => LOCATION_LIST.filter((loc) => !state.machines.some((m) => m.locationId === loc.id)),
    [state.machines],
  );

  const activePromoCount = useMemo(
    () => state.machines.filter((m) => m.promoDaysLeft > 0).length,
    [state.machines],
  );

  const installedUpgradesCount = useMemo(() => {
    let total = 0;
    for (const m of state.machines) {
      total += Object.values(m.upgrades).filter(Boolean).length;
    }
    total += Object.values(state.globalUpgrades).filter(Boolean).length;
    return total;
  }, [state.machines, state.globalUpgrades]);

  const cartSummary = useMemo(() => {
    if (!orderingWholesaler) {
      return { units: 0, subtotal: 0, fee: 0, total: 0, projectedCash: roundMoney(state.cash - dailyRent) };
    }
    let units = 0;
    let subtotal = 0;
    for (const [skuId, qty] of Object.entries(cart) as [SkuId, number][]) {
      if (qty > 0) {
        units += qty;
        subtotal += getWholesaleUnitPrice(state, orderingWholesaler, skuId, qty) * qty;
      }
    }
    const fee = units > 0 ? WHOLESALERS[orderingWholesaler].fee : 0;
    const total = roundMoney(subtotal + fee);
    const projectedCash = roundMoney(state.cash - total - dailyRent);
    return { units, subtotal: roundMoney(subtotal), fee, total, projectedCash };
  }, [cart, orderingWholesaler, state, dailyRent]);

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
    setActiveView("day");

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
      setActiveView("day");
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

  const openView = (view: ActiveView) => {
    sfx.play("click");
    setActiveView(view);
    if (view !== "supply") {
      setOrderingWholesaler(null);
      setCart({});
    }
  };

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

  const subViewTitle: Record<Exclude<ActiveView, "day">, string> = {
    stock: "Stock & Price Machines",
    supply: "Order Wholesale Supplies",
    upgrades: "Machine & Fleet Upgrades",
    lease: "Lease New Locations",
    marketing: "Marketing & Promos",
    ledger: "Ledger & AI Ghosts",
  };

  return (
    <div className="flex min-h-dvh w-full justify-center bg-[#B8C7D9] text-[#182433]">
      <div
        className={`relative flex min-h-dvh w-full max-w-[480px] flex-col bg-[#CBD7E6] sm:border-x-2 sm:border-[#182433] ${
          shakeFrame ? "animate-micro-shake" : ""
        }`}
      >
        {/* SIMPLIFIED HEADER (No daily info; Ledger button moved here) */}
        <header className="sticky top-0 z-30 border-b-2 border-[#182433] bg-[#F6FAFD]/95 px-3 pt-[calc(0.6rem+env(safe-area-inset-top))] pb-2.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            {/* Brand + Cash */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openView("day")}
                className="flex items-center gap-1.5 rounded-xl px-1 py-1 text-left transition active:translate-y-0.5"
              >
                <span className="h-3 w-3 rounded-full border-2 border-[#182433] bg-[#3B82C4]" />
                <span className="font-mono text-sm font-black tracking-tight text-[#182433]">
                  VENDBENCH
                </span>
              </button>
              <div
                className={`rounded-xl border-2 border-[#182433] px-2.5 py-1 font-mono text-xs font-black tabular-nums ${
                  state.cash < 0
                    ? "bg-[#FADCE3] text-[#D64560]"
                    : "bg-[#D5F2EA] text-[#182433]"
                }`}
              >
                ${Math.round(state.cash).toLocaleString()}
              </div>
            </div>

            {/* Header Actions: Ledger + Audio + Tutorial + Hub */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-tour="header-ledger"
                onClick={() => openView(activeView === "ledger" ? "day" : "ledger")}
                className={`cozy-btn flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 font-mono text-xs font-black text-[#182433] ${
                  activeView === "ledger" ? "bg-[#EBC351]" : "bg-[#DDE7F2] hover:bg-[#F7F0CE]"
                }`}
                aria-label="Open Ledger and AI Ghost Rivals"
              >
                <span aria-hidden="true">📈</span>
                <span>Ledger</span>
              </button>
              <button
                type="button"
                onClick={toggleMute}
                className="cozy-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#DDE7F2] text-sm hover:bg-[#F7F0CE]"
                aria-label={muted ? "Unmute audio" : "Mute audio"}
              >
                {muted ? "🔇" : "🔊"}
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.play("click");
                  setActiveView("day");
                  setShowTutorial(true);
                }}
                className="cozy-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4ECF5] font-mono text-xs font-black text-[#182433]"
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
                className="cozy-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#DDE7F2] font-mono text-xs font-black text-[#182433] hover:bg-[#F7F0CE]"
                aria-label="Open modes, rankings, and handle hub"
              >
                ☰
              </button>
            </div>
          </div>
        </header>

        {/* Local Midnight Rollover Banner */}
        {midnightRolloverSeed && (
          <div className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-2xl border-2 border-[#182433] bg-[#D5F2EA] px-3 py-2 text-xs">
            <span className="font-bold text-[#182433]">
              New Daily Benchmark ({midnightRolloverSeed}) is live!
            </span>
            <button
              type="button"
              onClick={() => handleStartNewRun("daily", midnightRolloverSeed, false, false)}
              className="cozy-btn rounded-xl bg-[#3AA886] px-2.5 py-1 font-mono text-[11px] font-black text-[#F6FAFD]"
            >
              Play Today
            </button>
          </div>
        )}

        {/* Sub-view Navigation Bar (Back to Day X + Shift Time Pill) */}
        {activeView !== "day" && (
          <div className="flex items-center justify-between border-b-2 border-[#182433] bg-[#DDE7F2] px-3 py-2">
            <button
              type="button"
              onClick={() => {
                if (activeView === "supply" && orderingWholesaler) {
                  sfx.play("click");
                  setOrderingWholesaler(null);
                  setCart({});
                } else {
                  openView("day");
                }
              }}
              className="cozy-btn flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F6FAFD] px-3 font-mono text-xs font-black text-[#182433]"
            >
              <span>←</span>
              <span>
                {activeView === "supply" && orderingWholesaler ? "Vendors" : `Day ${state.day}`}
              </span>
            </button>
            <span className="truncate px-2 font-mono text-xs font-black uppercase tracking-wide text-[#182433]">
              {activeView === "supply" && orderingWholesaler
                ? WHOLESALERS[orderingWholesaler].name
                : subViewTitle[activeView]}
            </span>
            <span
              className={`rounded-xl border-2 border-[#182433] px-2 py-1 font-mono text-[11px] font-black tabular-nums ${
                state.timeLeft <= 60
                  ? "bg-[#FADCE3] text-[#D64560]"
                  : "bg-[#D5F2EA] text-[#182433]"
              }`}
            >
              {formatTimeMinutes(state.timeLeft)}
            </span>
          </div>
        )}

        {/* MAIN SCROLLABLE CONTENT */}
        <main
          className={`flex-1 overflow-y-auto px-3 pt-3 ${
            activeView === "day" ? "pb-28" : "pb-8"
          }`}
        >
          {/* ================= PRIMARY VIEW: DAY OVERVIEW ================= */}
          {activeView === "day" && (
            <div className="animate-view-in space-y-3.5">
              {/* DAY BRIEFING CARD: Day/Weekday, Weather, Hours Worked, Net Worth */}
              <section
                data-tour="day-briefing"
                className="cozy-card-lg rounded-[22px] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-baseline gap-1.5 font-mono text-xl font-black tracking-tight text-[#182433] tabular-nums">
                        <span>DAY {state.day}</span>
                        <span className="text-sm font-bold text-[#7D90A6]">/30</span>
                      </span>
                      <span
                        className={`rounded-full border-2 border-[#182433] px-2.5 py-0.5 font-mono text-[11px] font-black ${
                          weekday.isWeekend
                            ? "bg-[#EBC351] text-[#182433]"
                            : "bg-[#DDE7F2] text-[#182433]"
                        }`}
                      >
                        {weekday.label}
                        {weekday.isWeekend ? " • Weekend" : ""}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] font-medium text-[#4A5D73]">
                      {state.mode === "daily" ? `Daily Seed ${state.seed}` : "Freeplay Run"}
                      {state.hardMode ? " • Fog of War" : ""}
                    </p>
                  </div>
                  <div className="rounded-2xl border-2 border-[#182433] bg-[#D5F2EA] px-2.5 py-1 text-right font-mono tabular-nums">
                    <div className="text-[9px] font-black uppercase text-[#4A5D73]">Net Worth</div>
                    <div className="text-base font-black text-[#182433]">
                      ${currentNetWorth.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Weather Row */}
                <div className="cozy-card-alt mt-3 flex items-center gap-2.5 rounded-2xl px-3 py-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#F6FAFD]">
                    <WeatherSvg weather={state.weather} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#182433]">
                        {WEATHER_META[state.weather].label} Forecast
                      </span>
                      <span className="rounded-full bg-[#F6FAFD] px-2 py-0.5 font-mono text-[10px] font-bold text-[#4A5D73]">
                        Rent ${dailyRent}/d
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#4A5D73]">
                      {WEATHER_META[state.weather].shortDesc}
                    </p>
                  </div>
                </div>

                {/* Hours Worked Progress Bar */}
                <div className="mt-3">
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="font-bold text-[#4A5D73]">
                      Worked: <span className="font-black text-[#182433]">{formatTimeMinutes(minsWorked)}</span> / 8h 00m
                    </span>
                    <span
                      className={`font-black ${
                        state.timeLeft <= 60
                          ? "text-[#D64560]"
                          : state.timeLeft <= 150
                            ? "text-[#9C7316]"
                            : "text-[#247A61]"
                      }`}
                    >
                      {formatTimeMinutes(state.timeLeft)} left
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full border-2 border-[#182433] bg-[#DDE7F2]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        state.timeLeft <= 60
                          ? "bg-[#D64560]"
                          : state.timeLeft <= 150
                            ? "bg-[#E5B33C]"
                            : "bg-[#3AA886]"
                      }`}
                      style={{ width: `${shiftWorkedPct}%` }}
                    />
                  </div>
                </div>

                {/* Morning Notice */}
                {state.lastMorningNotice && (
                  <div className="mt-3 rounded-xl border-2 border-[#182433] bg-[#D4ECF5] px-3 py-2 font-mono text-[11px] font-semibold text-[#182433]">
                    {state.lastMorningNotice}
                  </div>
                )}
              </section>

              {/* INLINE MARKET EVENT CARD */}
              {state.activeEvent && (
                <section
                  data-tour="day-event"
                  className={`rounded-[20px] border-2 border-[#182433] p-3.5 transition ${
                    state.activeEvent.resolved ? "bg-[#D5F2EA]" : "bg-[#F7F0CE]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-black uppercase text-[#182433]">
                      ⚡ DAY {state.activeEvent.day} EVENT
                    </span>
                    {state.activeEvent.resolved && (
                      <span className="rounded-full border-2 border-[#182433] bg-[#3AA886] px-2 py-0.5 font-mono text-[10px] font-black text-[#F6FAFD]">
                        RESOLVED ✓
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-black text-[#182433]">{state.activeEvent.title}</h3>
                  <p className="mt-0.5 text-xs font-medium text-[#4A5D73]">{state.activeEvent.summary}</p>

                  {!state.activeEvent.resolved && (
                    <div className="mt-3 space-y-2">
                      {state.activeEvent.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => applyAction(resolveEventOption(state, opt.id))}
                          className={`cozy-btn flex min-h-[48px] w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-[#182433] ${
                            opt.cashDelta && opt.cashDelta > 0
                              ? "bg-[#D5F2EA] hover:bg-[#BFE9DD]"
                              : opt.cashDelta && opt.cashDelta < 0
                                ? "bg-[#FADCE3] hover:bg-[#F4C4D0]"
                                : "bg-[#EBC351] hover:bg-[#F2D06B]"
                          }`}
                        >
                          <div>
                            <div className="text-xs font-black">{opt.label}</div>
                            <div className="font-mono text-[10px] font-medium text-[#4A5D73]">
                              {opt.effectTag}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-black">
                            {opt.cashDelta ? (
                              <span
                                className={
                                  opt.cashDelta > 0 ? "text-[#247A61]" : "text-[#D64560]"
                                }
                              >
                                {opt.cashDelta > 0
                                  ? `+$${opt.cashDelta}`
                                  : `-$${Math.abs(opt.cashDelta)}`}
                              </span>
                            ) : null}
                            {opt.timeCost ? (
                              <span className="rounded-lg border border-[#182433] bg-[#DDE7F2] px-1.5 py-0.5 text-[#182433]">
                                {opt.timeCost}m
                              </span>
                            ) : null}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* INLINE BROKEN COMPRESSOR ALERTS */}
              {brokenMachines.map((bm) => (
                <div
                  key={bm.locationId}
                  className="rounded-[20px] border-2 border-[#182433] bg-[#FADCE3] p-3.5"
                >
                  <div className="text-xs font-black text-[#182433]">
                    ⚠ {LOCATIONS[bm.locationId].name} Compressor Fault (-40% Cold sales)
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => applyAction(repairCompressor(state, bm.locationId, "diy"))}
                      className="cozy-btn min-h-[44px] rounded-xl bg-[#EBC351] font-mono text-xs font-black text-[#182433] hover:bg-[#F2D06B]"
                    >
                      DIY Repair (60m)
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAction(repairCompressor(state, bm.locationId, "tech"))}
                      className="cozy-btn min-h-[44px] rounded-xl bg-[#D64560] font-mono text-xs font-black text-[#F6FAFD]"
                    >
                      Tech $75 (0m)
                    </button>
                  </div>
                </div>
              ))}

              {/* DAILY TASKS LIST */}
              <section data-tour="task-list" className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-mono text-[11px] font-black uppercase tracking-wider text-[#4A5D73]">
                    Today&apos;s Tasks
                  </h2>
                  <span className="font-mono text-[10px] font-semibold text-[#7D90A6]">
                    Tap any task to act
                  </span>
                </div>

                {/* Task 1: Stock & Price Machines */}
                <button
                  type="button"
                  data-tour="task-stock"
                  onClick={() => openView("stock")}
                  className="cozy-btn flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl bg-[#F6FAFD] p-3.5 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#D5F2EA] text-lg">
                      🧃
                    </div>
                    <div>
                      <div className="text-sm font-black text-[#182433]">Stock & Price Machines</div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#4A5D73]">
                        {state.machines.length} cabinet{state.machines.length > 1 ? "s" : ""} •{" "}
                        {lowOrEmptyCoils > 0 ? (
                          <span className="font-black text-[#9C7316]">{lowOrEmptyCoils} low/empty coils</span>
                        ) : (
                          <span className="font-black text-[#247A61]">All coils stocked</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-black text-[#182433]">→</span>
                </button>

                {/* Task 2: Order Supplies */}
                <button
                  type="button"
                  data-tour="task-supply"
                  onClick={() => openView("supply")}
                  className="cozy-btn flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl bg-[#F6FAFD] p-3.5 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#D4ECF5] text-lg">
                      📦
                    </div>
                    <div>
                      <div className="text-sm font-black text-[#182433]">Order Supplies</div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#4A5D73] tabular-nums">
                        Depot {depotUsed}/{depotCap}u
                        {state.pendingDeliveries.length > 0 && (
                          <span className="font-black text-[#1F6D88]">
                            {" "}
                            • {state.pendingDeliveries.length} in transit
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-black text-[#182433]">→</span>
                </button>

                {/* Task 3: Make Upgrades */}
                <button
                  type="button"
                  data-tour="task-upgrades"
                  onClick={() => openView("upgrades")}
                  className="cozy-btn flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl bg-[#F6FAFD] p-3.5 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#E6E2F5] text-lg">
                      ⚙️
                    </div>
                    <div>
                      <div className="text-sm font-black text-[#182433]">Make Upgrades</div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#4A5D73]">
                        Chillers, 12-Slot, Screens • {installedUpgradesCount} installed
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-black text-[#182433]">→</span>
                </button>

                {/* Task 4: Lease New Machines */}
                <button
                  type="button"
                  data-tour="task-lease"
                  onClick={() => openView("lease")}
                  className="cozy-btn flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl bg-[#F6FAFD] p-3.5 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#F7F0CE] text-lg">
                      📍
                    </div>
                    <div>
                      <div className="text-sm font-black text-[#182433]">Lease New Machines</div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#4A5D73]">
                        {state.machines.length}/5 locations
                        {unownedLocations[0]
                          ? ` • Next: ${unownedLocations[0].shortName} ($${unownedLocations[0].unlockCost})`
                          : " • City maxed ✓"}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-black text-[#182433]">→</span>
                </button>

                {/* Task 5: Marketing & Promos */}
                <button
                  type="button"
                  data-tour="task-marketing"
                  onClick={() => openView("marketing")}
                  className="cozy-btn flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl bg-[#F6FAFD] p-3.5 text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#FADCE3] text-lg">
                      📣
                    </div>
                    <div>
                      <div className="text-sm font-black text-[#182433]">Marketing & Promos</div>
                      <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#4A5D73]">
                        {activePromoCount > 0 ? (
                          <span className="font-black text-[#247A61]">
                            {activePromoCount} active promo{activePromoCount > 1 ? "s" : ""}
                          </span>
                        ) : (
                          "Boost machine or fleet traffic (45m)"
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-black text-[#182433]">→</span>
                </button>
              </section>
            </div>
          )}

          {/* ================= SUB-VIEW: STOCK & PRICE MACHINES ================= */}
          {activeView === "stock" && (
            <div className="animate-view-in space-y-3">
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
                      className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                        active
                          ? "border-[#182433] bg-[#D5F2EA] text-[#182433]"
                          : "border-[#182433] bg-[#DDE7F2] text-[#4A5D73]"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          m.compressorBroken
                            ? "bg-[#D64560]"
                            : lowCount > 0
                              ? "bg-[#EBC351]"
                              : "bg-[#3AA886]"
                        }`}
                      />
                      {loc.shortName}
                    </button>
                  );
                })}
              </div>

              {/* Hard Mode Fog Banner */}
              {isStaleFog && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#182433] bg-[#E6E2F5] px-3 py-2.5">
                  <div>
                    <div className="font-mono text-[10px] font-bold uppercase text-[#7C6BA8]">
                      AI FOG OF WAR
                    </div>
                    <div className="text-xs text-[#182433]">
                      Last inspected Day {selectedMachine.lastInspectedDay} (stale stock)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyAction(inspectMachine(state, selectedMachine.locationId))}
                    className="min-h-[40px] shrink-0 rounded-xl bg-[#7C6BA8] px-3 py-1.5 font-mono text-xs font-black text-[#182433] active:scale-95"
                  >
                    Inspect 15m
                  </button>
                </div>
              )}

              {/* Interactive Glass-Front Cabinet */}
              <section className="rounded-[24px] border-[2.5px] border-[#182433] bg-[#3B82C4] p-3">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full border-2 border-[#182433] bg-[#3AA886]" />
                    <span className="font-mono text-xs font-black uppercase tracking-wider text-[#F6FAFD]">
                      {LOCATIONS[selectedMachine.locationId].name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#F6FAFD]">
                    {selectedMachine.upgrades.chiller && (
                      <span className="rounded-md border border-[#182433] bg-[#D4ECF5] px-1.5 py-0.5 text-[#182433]">
                        ❄ CHILL
                      </span>
                    )}
                    {selectedMachine.upgrades.digitalScreen && (
                      <span className="rounded-md border border-[#182433] bg-[#D5F2EA] px-1.5 py-0.5 text-[#182433]">
                        ⚡ +8%
                      </span>
                    )}
                    {selectedMachine.promoDaysLeft > 0 && (
                      <span className="rounded-md border border-[#182433] bg-[#EBC351] px-1.5 py-0.5 text-[#182433]">
                        📣 PROMO
                      </span>
                    )}
                    <span className="rounded-md bg-[#182433]/20 px-1.5 py-0.5">${LOCATIONS[selectedMachine.locationId].rent}/d</span>
                  </div>
                </div>

                <div className="cabinet-glass rounded-2xl p-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    {displayedSlots.map((slot) => {
                      const cap = getSlotCapacity(selectedMachine.upgrades.highCapCoils);
                      const qty = getSlotQty(slot);
                      const pct = Math.round((qty / cap) * 100);
                      const minDays = getSlotMinDaysLeft(slot);
                      const isExpiring = minDays !== null && minDays <= 1;
                      const isEmpty = !slot.skuId || qty === 0;
                      const isLow = Boolean(slot.skuId && qty > 0 && qty <= 3);

                      const ledColor = isEmpty
                        ? "border border-[#182433] bg-[#D64560]"
                        : isExpiring || isLow
                          ? "border border-[#182433] bg-[#E5B33C]"
                          : "border border-[#182433] bg-[#3AA886]";

                      return (
                        <button
                          key={slot.index}
                          type="button"
                          onClick={() => {
                            sfx.play("click");
                            setActiveSlotIdx(slot.index);
                          }}
                          className="group relative flex min-h-[112px] flex-col items-center justify-between rounded-xl border-2 border-[#182433] bg-[#F6FAFD]/90 p-2 text-center transition hover:border-[#182433] active:scale-[0.96]"
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className="font-mono text-[9px] text-[#7D90A6]">
                              A{slot.index + 1}
                            </span>
                            <span className={`h-2 w-2 rounded-full ${ledColor}`} />
                          </div>

                          <div className="relative flex flex-col items-center">
                            {slot.skuId ? (
                              <ProductSvg
                                skuId={slot.skuId}
                                className={`h-10 w-10 transition-transform group-hover:-translate-y-0.5 ${
                                  qty === 0 ? "opacity-30 grayscale" : ""
                                }`}
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-dashed border-[#182433] font-mono text-[10px] text-[#7D90A6]">
                                +
                              </div>
                            )}
                            <SpiralCoilSvg
                              spinning={isDropping}
                              className="-mt-1 h-3 w-14 opacity-70"
                            />
                          </div>

                          <div className="w-full space-y-1">
                            <div className="h-1 w-full overflow-hidden rounded-full bg-[#DDE7F2]">
                              <div
                                className={`h-full rounded-full ${
                                  qty === 0
                                    ? "bg-[#D64560]"
                                    : isLow
                                      ? "bg-[#EBC351]"
                                      : "bg-[#3AA886]"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                              <span className="text-[#4A5D73]">
                                {qty}/{cap}
                              </span>
                              <span className="rounded bg-[#DDE7F2] px-1 py-0.5 font-bold text-[#247A61]">
                                {slot.skuId ? `$${slot.price.toFixed(2)}` : "—"}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between rounded-xl border-2 border-[#182433] bg-[#DDE7F2] px-3 py-2">
                    <span className="font-mono text-[10px] tracking-widest text-[#7D90A6] uppercase">
                      TAP ANY COIL TO EDIT
                    </span>
                    <span className="font-mono text-[10px] text-[#4A5D73] tabular-nums">
                      Depot {depotUsed}/{depotCap}
                    </span>
                  </div>
                </div>
              </section>

              {/* Quick Batch Controls */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyAction(restockMachineAll(state, selectedMachine.locationId))}
                  className="flex min-h-[48px] flex-col items-center justify-center rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] px-3 py-2 text-xs font-bold text-[#182433] transition active:scale-95"
                >
                  <span>Restock All</span>
                  <span className="font-mono text-[10px] text-[#247A61]">
                    {visitBtnCost > 0 ? `${visitBtnCost}m` : "0m On Site"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyAction(autoOptimizeMachinePrices(state, selectedMachine.locationId))
                  }
                  className="flex min-h-[48px] flex-col items-center justify-center rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] px-3 py-2 text-xs font-bold text-[#182433] transition active:scale-95"
                >
                  <span>Auto-Optimize Prices</span>
                  <span className="font-mono text-[10px] text-[#1F6D88]">
                    {priceBtnCost > 0 ? `${priceBtnCost}m` : "0m"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ================= SUB-VIEW: ORDER SUPPLIES ================= */}
          {activeView === "supply" && (
            <div className="animate-view-in space-y-3 pb-32">
              {/* Depot Storage at Top */}
              <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3.5 shadow-[inset_0_2px_0_rgba(45,30,23,0.12)]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#182433]">Depot Storage</span>
                  <span className="font-mono font-bold text-[#182433] tabular-nums">
                    {depotUsed} / {depotCap} units
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#DDE7F2]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      depotUsed >= depotCap * 0.9 ? "bg-[#EBC351]" : "bg-[#3898B8]"
                    }`}
                    style={{ width: `${Math.min(100, (depotUsed / depotCap) * 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#4A5D73] tabular-nums">
                  <span>{Math.max(0, depotCap - depotUsed)}u available capacity</span>
                  {cartSummary.units > 0 && (
                    <span className="font-bold text-[#247A61]">
                      +{cartSummary.units}u in cart
                    </span>
                  )}
                </div>
                {state.pendingDeliveries.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {state.pendingDeliveries.map((d) => {
                      const units = d.items.reduce((s, i) => s + i.qty, 0);
                      return (
                        <span
                          key={d.id}
                          className="rounded-full border-2 border-[#182433] bg-[#D4ECF5] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1F6D88]"
                        >
                          📦 +{units}u arrives Day {d.etaDay}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Vendor List or Active Vendor Order Catalog */}
              {!orderingWholesaler ? (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="font-mono text-[11px] font-black uppercase tracking-wider text-[#4A5D73]">
                      Wholesale Vendors
                    </h2>
                    <span className="font-mono text-[10px] text-[#7D90A6]">
                      {ACTION_COSTS.placeOrder}m per order
                    </span>
                  </div>

                  {WHOLESALER_LIST.map((ws) => {
                    const unlocked = state.unlockedWholesalers[ws.id];
                    const skuCount = SKU_LIST.filter((s) => s.suppliers.includes(ws.id)).length;
                    return (
                      <div
                        key={ws.id}
                        className={`rounded-2xl border-2 p-3.5 transition ${
                          unlocked
                            ? "border-[#182433] bg-[#F6FAFD] hover:border-[#182433]"
                            : "border-[#182433] bg-[#F7F0CE]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-bold text-[#182433]">{ws.name}</h3>
                              {!unlocked && (
                                <span className="rounded-full bg-[#F7F0CE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#9C7316]">
                                  🔒 Locked
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#4A5D73]">{ws.tagline}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                              <span className="rounded-md bg-[#DDE7F2] px-2 py-0.5 text-[#4A5D73]">
                                {ws.deliveryDays}d delivery
                              </span>
                              <span className="rounded-md bg-[#DDE7F2] px-2 py-0.5 text-[#4A5D73]">
                                ${ws.fee} fee
                              </span>
                              <span className="rounded-md bg-[#DDE7F2] px-2 py-0.5 text-[#4A5D73]">
                                {skuCount} SKUs
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3">
                          {unlocked ? (
                            <button
                              type="button"
                              onClick={() => {
                                sfx.play("click");
                                setOrderingWholesaler(ws.id);
                                setCart({});
                              }}
                              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#182433] bg-[#3AA886] px-4 py-2.5 font-mono text-xs font-black text-[#182433] transition hover:bg-[#4BB997] active:scale-[0.98]"
                            >
                              <span>Place order</span>
                              <span className="rounded-md bg-[#182433]/10 px-1.5 py-0.5 text-[10px]">
                                {ACTION_COSTS.placeOrder}m
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => applyAction(unlockWholesaler(state, ws.id))}
                              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#182433] bg-[#EBC351] px-4 py-2.5 font-mono text-xs font-black text-[#182433] transition hover:bg-[#F2D06B] active:scale-[0.98]"
                            >
                              <span>Unlock Vendor</span>
                              <span className="rounded-md bg-[#182433]/10 px-1.5 py-0.5 text-[10px]">
                                {ws.unlockTime}m
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </section>
              ) : (
                <div className="animate-view-in space-y-2.5">
                  <div className="flex items-center justify-between px-1 font-mono text-[11px] text-[#4A5D73]">
                    <span>{WHOLESALERS[orderingWholesaler].tagline}</span>
                  </div>
                  <div className="space-y-2">
                    {SKU_LIST.filter((s) => s.suppliers.includes(orderingWholesaler)).map((sku) => {
                      const inCart = cart[sku.id] ?? 0;
                      const unitPrice = getWholesaleUnitPrice(
                        state,
                        orderingWholesaler,
                        sku.id,
                        inCart || 1,
                      );
                      const hasBulkDiscount =
                        orderingWholesaler === "bulkbox" && inCart >= 24;
                      const inDepot = getDepotSkuQty(state.depot, sku.id);
                      const margin = roundMoney(sku.fairPrice - unitPrice);

                      return (
                        <div
                          key={sku.id}
                          className={`rounded-2xl border-2 p-3 transition ${
                            inCart > 0
                              ? "border-[#182433] bg-[#D5F2EA]"
                              : "border-[#182433] bg-[#F6FAFD]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <ProductSvg skuId={sku.id} className="h-10 w-10 shrink-0" />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-[#182433]">{sku.name}</span>
                                  {hasBulkDiscount && (
                                    <span className="rounded bg-[#3AA886] px-1.5 py-0.5 font-mono text-[9px] font-black text-[#182433]">
                                      -18% BULK
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-[10px] text-[#4A5D73] tabular-nums">
                                  Cost ${unitPrice.toFixed(2)} • Fair ${sku.fairPrice.toFixed(2)} •
                                  <span className="text-[#247A61]"> +${margin.toFixed(2)}</span>
                                </div>
                                <div className="text-[10px] text-[#7D90A6]">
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
                                className="rounded-lg border-2 border-[#182433] bg-[#FADCE3] px-2 py-1 font-mono text-xs font-bold text-[#D64560] transition hover:bg-[#F4C4D0] active:scale-95"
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
                                className={`min-h-[40px] rounded-xl border-2 font-mono text-xs font-bold transition active:scale-95 ${
                                  orderingWholesaler === "bulkbox" && qty === 24
                                    ? "border-[#182433] bg-[#3AA886] text-[#182433] hover:bg-[#4BB997]"
                                    : "border-[#182433] bg-[#F7F0CE] text-[#182433] hover:bg-[#EFE4B0]"
                                }`}
                              >
                                +{qty}
                                {orderingWholesaler === "bulkbox" && qty === 24 ? " (-18%)" : ""}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sticky Order Cart Drawer */}
              {orderingWholesaler && cartSummary.units > 0 && (
                <div className="fixed right-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-0 z-30 mx-auto max-w-[480px] px-3">
                  <div className="animate-view-in rounded-2xl border-2 border-[#182433] bg-[#F6FAFD]/95 p-3 backdrop-blur-md">
                    <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                      <span className="text-[#4A5D73]">
                        Cart: <strong className="text-[#182433]">{cartSummary.units}u</strong> (fee $
                        {cartSummary.fee})
                      </span>
                      <span className="text-sm font-black text-[#182433]">
                        -${cartSummary.total.toFixed(2)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span className="text-[#4A5D73]">
                        Projected Cash After Order & Rent (${dailyRent}):
                      </span>
                      <span
                        className={`font-bold ${
                          cartSummary.projectedCash < 0 ? "text-[#D64560]" : "text-[#247A61]"
                        }`}
                      >
                        ${cartSummary.projectedCash.toFixed(0)}
                      </span>
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCart({})}
                        className="min-h-[44px] rounded-xl border-2 border-[#182433] bg-[#FADCE3] px-3 font-mono text-xs font-bold text-[#D64560] transition hover:bg-[#F4C4D0] active:scale-95"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = placeWholesaleOrder(state, orderingWholesaler, cart);
                          applyAction(res);
                          if (res.ok) {
                            setCart({});
                            setOrderingWholesaler(null);
                          }
                        }}
                        className="min-h-[44px] flex-1 rounded-xl border-2 border-[#182433] bg-[#3AA886] font-mono text-xs font-black text-[#182433] transition hover:bg-[#4BB997] active:scale-95"
                      >
                        CONFIRM ORDER ({ACTION_COSTS.placeOrder}m)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= SUB-VIEW: UPGRADES ================= */}
          {activeView === "upgrades" && (
            <div className="animate-view-in space-y-4">
              {/* Machine selector */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {state.machines.map((m) => (
                  <button
                    key={m.locationId}
                    type="button"
                    onClick={() => {
                      sfx.play("click");
                      setSelectedLocId(m.locationId);
                    }}
                    className={`min-h-[40px] shrink-0 rounded-full border-2 px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                      m.locationId === selectedMachine.locationId
                        ? "border-[#182433] bg-[#D5F2EA] text-[#182433]"
                        : "border-[#182433] bg-[#DDE7F2] text-[#4A5D73]"
                    }`}
                  >
                    {LOCATIONS[m.locationId].shortName}
                  </button>
                ))}
              </div>

              <section className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
                <h3 className="font-mono text-xs font-black uppercase text-[#4A5D73]">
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
                        className={`flex min-h-[86px] flex-col justify-between rounded-xl border-2 p-2.5 text-left transition active:scale-95 ${
                          owned
                            ? "border-[#182433] bg-[#DDE7F2] opacity-75"
                            : "border-[#182433] bg-[#EBC351] hover:bg-[#F2D06B]"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-[#182433]">{u.name}</div>
                          <div className="mt-0.5 text-[10px] leading-snug text-[#182433]/80">
                            {u.shortDesc}
                          </div>
                        </div>
                        <div className="mt-2 font-mono text-xs font-black">
                          {owned ? (
                            <span className="text-[#247A61]">INSTALLED ✓</span>
                          ) : (
                            <span className="text-[#182433]">${u.cost}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
                <h3 className="font-mono text-xs font-black uppercase text-[#4A5D73]">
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
                        className={`flex min-h-[54px] w-full items-center justify-between rounded-xl border-2 px-3 py-2 text-left transition active:scale-[0.98] ${
                          owned || missingReq
                            ? "border-[#182433] bg-[#DDE7F2] disabled:opacity-55"
                            : "border-[#182433] bg-[#EBC351] hover:bg-[#F2D06B]"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-[#182433]">{u.name}</div>
                          <div className="text-[11px] text-[#182433]/80">{u.shortDesc}</div>
                        </div>
                        <span className="font-mono text-xs font-black">
                          {owned ? (
                            <span className="text-[#247A61]">OWNED ✓</span>
                          ) : (
                            <span className="text-[#182433]">${u.cost}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* ================= SUB-VIEW: LEASE NEW MACHINES ================= */}
          {activeView === "lease" && (
            <div className="animate-view-in space-y-3">
              <section className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
                <h3 className="font-mono text-xs font-black uppercase text-[#4A5D73]">
                  Scout & Lease Locations ({state.machines.length}/5 Owned)
                </h3>
                <div className="mt-2.5 space-y-2">
                  {unownedLocations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        const res = scoutLocation(state, loc.id);
                        applyAction(res);
                        if (res.ok) {
                          setSelectedLocId(loc.id);
                          setActiveView("stock");
                        }
                      }}
                      className="flex min-h-[68px] w-full items-center justify-between rounded-xl border-2 border-[#182433] bg-[#EBC351] p-3 text-left transition hover:bg-[#F2D06B] active:scale-[0.98]"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#182433]">{loc.name}</div>
                        <div className="text-[11px] text-[#182433]/80">{loc.tagline}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#182433]/80">
                          {loc.baseVisitors} visitors/d • Rent ${loc.rent}/d
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs font-black">
                        <div className="text-[#182433]">${loc.unlockCost}</div>
                        <div className="text-[10px] text-[#182433]/80">{loc.unlockTime}m</div>
                      </div>
                    </button>
                  ))}
                  {unownedLocations.length === 0 && (
                    <p className="py-4 text-center font-mono text-xs text-[#247A61]">
                      All 5 locations leased! Full city footprint unlocked.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ================= SUB-VIEW: MARKETING & PROMOS ================= */}
          {activeView === "marketing" && (
            <div className="animate-view-in space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {state.machines.map((m) => (
                  <button
                    key={m.locationId}
                    type="button"
                    onClick={() => {
                      sfx.play("click");
                      setSelectedLocId(m.locationId);
                    }}
                    className={`min-h-[40px] shrink-0 rounded-full border-2 px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                      m.locationId === selectedMachine.locationId
                        ? "border-[#182433] bg-[#D5F2EA] text-[#182433]"
                        : "border-[#182433] bg-[#DDE7F2] text-[#4A5D73]"
                    }`}
                  >
                    {LOCATIONS[m.locationId].shortName}
                    {m.promoDaysLeft > 0 ? " 📣" : ""}
                  </button>
                ))}
              </div>

              <section className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-mono text-xs font-black uppercase text-[#4A5D73]">
                    Launch Promo • {LOCATIONS[selectedMachine.locationId].shortName}
                  </h3>
                  <span className="font-mono text-[10px] text-[#4A5D73]">
                    {selectedMachine.lastPromoDay !== null &&
                    state.day - selectedMachine.lastPromoDay <= 4
                      ? "⚠ Fatigued (50%)"
                      : "Fresh Reach"}
                  </span>
                </div>
                <div className="mt-2.5 space-y-2">
                  {PROMO_CHANNEL_LIST.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        applyAction(launchPromo(state, ch.id, selectedMachine.locationId))
                      }
                      className={`flex min-h-[54px] w-full items-center justify-between rounded-xl border-2 border-[#182433] px-3 py-2 text-left transition active:scale-[0.98] ${
                        state.cash >= ch.cost && state.timeLeft >= ch.timeCost
                          ? "bg-[#D5F2EA] hover:bg-[#BFE9DD]"
                          : "bg-[#F7F0CE] hover:bg-[#EFE4B0]"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[#182433]">{ch.name}</div>
                        <div className="text-[11px] text-[#4A5D73]">{ch.shortDesc}</div>
                      </div>
                      <div className="text-right font-mono text-xs font-bold">
                        <div className="text-[#247A61]">${ch.cost}</div>
                        <div className="text-[10px] text-[#4A5D73]">{ch.timeCost}m</div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ================= SUB-VIEW: LEDGER ================= */}
          {activeView === "ledger" && (
            <div className="animate-view-in space-y-3">
              <NetWorthChart playerHistory={state.netWorthHistory} rivals={state.rivals} />

              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                {state.rivals.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border-2 border-[#182433] bg-[#F6FAFD] p-2.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <RivalAvatarSvg rivalId={r.id} className="h-5 w-5 shrink-0" />
                      <span className="truncate text-[10px] font-bold text-[#4A5D73]">
                        {r.name.split("-")[0]}
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-black text-[#182433]">
                      ${r.netWorth.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#7D90A6]">
                      {r.machines.length} mach{r.bankrupt ? " • RIP" : ""}
                    </div>
                  </div>
                ))}
              </div>

              {lastReceipt ? (
                <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3 font-mono text-xs tabular-nums">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-bold uppercase text-[#4A5D73]">
                      Day {lastReceipt.day} P&L
                    </span>
                    <span
                      className={`font-black ${
                        lastReceipt.netProfit >= 0 ? "text-[#247A61]" : "text-[#D64560]"
                      }`}
                    >
                      {lastReceipt.netProfit >= 0 ? "+" : "-"}$
                      {Math.abs(lastReceipt.netProfit).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-[#DDE7F2] p-2">
                      <div className="text-[10px] text-[#7D90A6]">REV</div>
                      <div className="font-bold text-[#247A61]">
                        ${lastReceipt.revenue.toFixed(0)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#DDE7F2] p-2">
                      <div className="text-[10px] text-[#7D90A6]">SOLD</div>
                      <div className="font-bold text-[#182433]">{lastReceipt.unitsSold}u</div>
                    </div>
                    <div className="rounded-lg bg-[#DDE7F2] p-2">
                      <div className="text-[10px] text-[#7D90A6]">MISSED</div>
                      <div
                        className={`font-bold ${
                          lastReceipt.missedSalesTotal > 0 ? "text-[#9C7316]" : "text-[#4A5D73]"
                        }`}
                      >
                        {lastReceipt.missedSalesTotal}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-4 text-center font-mono text-xs text-[#4A5D73]">
                  Run Day 1 to generate your first P&L receipt.
                </div>
              )}

              {topSkus.length > 0 && (
                <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
                  <div className="mb-2 font-mono text-[11px] font-bold uppercase text-[#4A5D73]">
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
                          <span className="text-[#182433]">{SKUS[item.skuId].name}</span>
                        </div>
                        <span className="font-bold text-[#247A61]">
                          +${item.profit.toFixed(0)} ({item.units}u)
                        </span>
                      </div>
                    ))}
                  </div>
                  {bottomSkus.length > 0 && (
                    <>
                      <div className="mt-3 mb-1.5 font-mono text-[10px] font-bold uppercase text-[#7D90A6]">
                        Slowest Movers
                      </div>
                      <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                        {bottomSkus.map((item) => (
                          <span
                            key={item.skuId}
                            className="rounded-lg bg-[#DDE7F2] px-2 py-1 text-[#4A5D73]"
                          >
                            {SKUS[item.skuId].shortName}: +${item.profit.toFixed(0)}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
                <div className="mb-2 font-mono text-[11px] font-bold uppercase text-[#4A5D73]">
                  AI Ghost Ticker Feed
                </div>
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {state.ticker.slice(0, 12).map((t, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs">
                      <RivalAvatarSvg rivalId={t.rivalId} className="mt-0.5 h-5 w-5 shrink-0" />
                      <div>
                        <span className="font-mono text-[10px] text-[#7D90A6]">D{t.day} </span>
                        <span className="text-[#182433]">{t.text}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  sfx.play("click");
                  setHubModal("leaderboard");
                }}
                className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border-2 border-[#182433] bg-[#D5F2EA] px-4 py-3 font-mono text-xs font-bold text-[#247A61] active:scale-[0.99]"
              >
                <span>🏆 Global Leaderboard & Milestones</span>
                <span>OPEN →</span>
              </button>
            </div>
          )}
        </main>

        {/* TOAST BANNER */}
        {toast && (
          <div className="pointer-events-none fixed top-16 right-0 left-0 z-40 mx-auto flex max-w-[440px] justify-center px-4">
            <div className="animate-notice-in rounded-full border-2 border-[#182433] bg-[#F6FAFD]/95 px-4 py-2 font-mono text-xs font-semibold text-[#182433]">
              {toast}
            </div>
          </div>
        )}

        {/* STICKY RUN DAY CTA ON DAY VIEW (No Footer Tabs!) */}
        {activeView === "day" && (
          <div className="fixed right-0 bottom-0 left-0 z-30 mx-auto w-full max-w-[480px] border-t-2 border-[#182433] bg-[#F6FAFD]/95 px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md">
            <button
              type="button"
              data-tour="run-day"
              disabled={state.status !== "playing" || isDropping}
              onClick={handleRunDay}
              className="cozy-btn-lg flex min-h-[54px] w-full items-center justify-between rounded-2xl bg-[#3B82C4] px-5 py-3 font-mono text-base font-black text-[#F6FAFD] hover:bg-[#4E93D3] disabled:opacity-50"
            >
              <span>RUN DAY {state.day}</span>
              <span className="rounded-xl border-2 border-[#182433] bg-[#EBC351] px-2.5 py-1 text-xs font-black text-[#182433]">
                SIMULATE →
              </span>
            </button>
          </div>
        )}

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
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#182433]/60 p-6 backdrop-blur-sm"
            onClick={finishDropToReceipt}
          >
            <div className="w-full max-w-[340px] rounded-3xl border-2 border-[#182433] bg-[#F6FAFD] p-5 text-center">
              <div className="font-mono text-xs font-black tracking-widest text-[#247A61] uppercase">
                SIMULATING DAY {pendingReceipt.day}...
              </div>
              <div className="relative mt-4 flex h-44 items-end justify-center gap-3 overflow-hidden rounded-2xl border-2 border-[#182433] bg-[#D8EEF2] p-4 shadow-[inset_0_2px_0_rgba(45,30,23,0.12)]">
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
                        <span className="animate-coin-float mb-1 font-mono text-[11px] font-black text-[#247A61]">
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
                className="mt-4 min-h-[44px] w-full rounded-xl border-2 border-[#182433] bg-[#DDE7F2] font-mono text-xs font-bold text-[#4A5D73]"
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

        {/* HUB MODAL */}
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
              setActiveView("day");
              setShowTutorial(true);
            }}
          />
        )}

        {/* INTERACTIVE UI SPOTLIGHT TUTORIAL */}
        <TutorialOverlay
          active={showTutorial && !showReceipt && !showSummary && !hubModal}
          onEnsureDayView={ensureDayView}
          onComplete={() => {
            setTutorialCompleted(true);
            setShowTutorial(false);
          }}
        />
      </div>
    </div>
  );
}
