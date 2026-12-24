"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { sfx, triggerHaptic } from "@/audio/sfx";

export interface TutorialStep {
  id: string;
  target: string; // matches [data-tour="..."]
  title: string;
  body: string;
  badge: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "briefing",
    target: "day-briefing",
    badge: "DAY BRIEFING",
    title: "Weather, Shift Hours & Daily Info",
    body: "Start each morning here. Check today's weather effects, weekday traffic, and how many hours you've worked out of your 8-hour shift.",
  },
  {
    id: "stock",
    target: "task-stock",
    badge: "TASK • STOCK",
    title: "Stock & Price Your Machines",
    body: "Tap here to open your glass-front cabinets, fill coils from Depot, tune prices in $0.25 steps, or auto-optimize to the sweet spot.",
  },
  {
    id: "supply",
    target: "task-supply",
    badge: "TASK • SUPPLY",
    title: "Order Wholesale Inventory",
    body: "Keep your Depot full from Metro, BulkBox (18% off 24+ units), and Artisan Fresh. Orders arrive next morning or in 2 days.",
  },
  {
    id: "growth",
    target: "task-upgrades",
    badge: "TASK • GROW",
    title: "Upgrades, Leasing & Marketing",
    body: "Use your daily task list to install Chillers & 12-slot cabinets, lease up to 5 city locations, and launch traffic promos.",
  },
  {
    id: "ledger",
    target: "header-ledger",
    badge: "LEDGER",
    title: "Race 3 AI Ghost Rivals",
    body: "Tap Ledger in the header anytime to compare your Net Worth curve against SafeBot-Mini, PromoGoblin-7B, and boss Frontier-V3.",
  },
  {
    id: "run-day",
    target: "run-day",
    badge: "READY TO VEND",
    title: "Tap Run Day to Simulate Sales",
    body: "Finished your daily tasks? Hit Run Day at the bottom to dispense items, collect cash, and print your daily thermal receipt!",
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface Props {
  active: boolean;
  onEnsureDayView: () => void;
  onComplete: () => void;
}

export function TutorialOverlay({ active, onEnsureDayView, onComplete }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState({ w: 390, h: 844 });

  const step = TUTORIAL_STEPS[stepIdx] ?? TUTORIAL_STEPS[0]!;

  useEffect(() => {
    if (!active) return;
    onEnsureDayView();
    queueMicrotask(() => setStepIdx(0));
  }, [active, onEnsureDayView]);

  const measureTarget = useCallback(() => {
    if (!active || typeof window === "undefined") return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 6;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: r.height + pad * 2,
    });
  }, [active, step.target]);

  useLayoutEffect(() => {
    if (!active) return;
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    const raf = window.requestAnimationFrame(() => measureTarget());
    const t1 = window.setTimeout(() => measureTarget(), 140);
    const t2 = window.setTimeout(() => measureTarget(), 320);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [active, step.target, stepIdx, measureTarget]);

  if (!active) return null;

  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TUTORIAL_STEPS.length - 1;

  const placeAbove = rect ? rect.top + rect.height / 2 > viewport.h * 0.52 : false;
  const cardTop = rect
    ? placeAbove
      ? Math.max(12, rect.top - 206)
      : Math.min(viewport.h - 214, rect.top + rect.height + 14)
    : viewport.h * 0.35;

  const handleNext = () => {
    sfx.play(isLast ? "unlock" : "click");
    triggerHaptic(10);
    if (isLast) {
      onComplete();
    } else {
      setStepIdx((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
    }
  };

  const handlePrev = () => {
    sfx.play("click");
    triggerHaptic(8);
    setStepIdx((i) => Math.max(0, i - 1));
  };

  const handleSkip = () => {
    sfx.play("click");
    onComplete();
  };

  return (
    <div
      className="fixed inset-0 z-[60] select-none"
      role="dialog"
      aria-modal="true"
      aria-label="VendBench interactive UI tutorial"
    >
      {rect ? (
        <div
          className="tour-spotlight pointer-events-none fixed rounded-2xl border-2 border-emerald-400"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow:
              "0 0 0 9999px rgba(7, 9, 13, 0.78), 0 0 24px 2px rgba(16, 185, 129, 0.45)",
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/75" />
      )}

      {rect && (
        <div
          className="animate-tour-pulse pointer-events-none fixed rounded-2xl border-2 border-emerald-300/70"
          style={{
            top: rect.top - 3,
            left: rect.left - 3,
            width: rect.width + 6,
            height: rect.height + 6,
          }}
        />
      )}

      <div
        key={step.id}
        className="animate-tour-card fixed right-0 left-0 mx-auto w-[calc(100%-24px)] max-w-[440px] rounded-2xl border border-emerald-500/50 bg-[#181B22] p-4 text-slate-100 shadow-2xl"
        style={{ top: cardTop }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-black tracking-wider text-emerald-300 uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {step.badge} • {stepIdx + 1}/{TUTORIAL_STEPS.length}
          </span>
          <button
            type="button"
            onClick={handleSkip}
            className="min-h-[36px] rounded-lg px-2.5 font-mono text-[11px] font-bold text-slate-400 transition hover:text-white active:scale-95"
          >
            Skip Tour
          </button>
        </div>

        <h3 className="mt-2 text-sm font-bold text-white">{step.title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">{step.body}</p>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {TUTORIAL_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === stepIdx
                    ? "w-5 bg-emerald-400"
                    : idx < stepIdx
                      ? "w-1.5 bg-emerald-500/50"
                      : "w-1.5 bg-slate-700"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={handlePrev}
                className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-3.5 font-mono text-xs font-bold text-slate-200 transition active:scale-95"
              >
                ← Back
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[44px] rounded-xl bg-emerald-500 px-4 font-mono text-xs font-black text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-95"
            >
              {isLast ? "Let's Play →" : "Next →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
