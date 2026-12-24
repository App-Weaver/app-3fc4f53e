"use client";

import { ACTION_COSTS, LOCATIONS, PRICE_STEP, SKUS, SKU_LIST, getSlotCapacity } from "@/engine/catalog";
import {
  getDepotSkuQty,
  getPriceCue,
  getSlotMinDaysLeft,
  getSlotQty,
} from "@/engine/simulation";
import type { GameState, MachineState, SkuId } from "@/engine/types";
import { ProductSvg } from "./ProductArt";

interface Props {
  state: GameState;
  machine: MachineState;
  slotIndex: number;
  onClose: () => void;
  onFill: (amount: number | "max") => void;
  onPriceDelta: (delta: number) => void;
  onSwapSku: (skuId: SkuId) => void;
}

export function SlotSheet({
  state,
  machine,
  slotIndex,
  onClose,
  onFill,
  onPriceDelta,
  onSwapSku,
}: Props) {
  const slot = machine.slots[slotIndex];
  if (!slot) return null;

  const cap = getSlotCapacity(machine.upgrades.highCapCoils);
  const qty = getSlotQty(slot);
  const sku = slot.skuId ? SKUS[slot.skuId] : null;
  const depotAvail = slot.skuId ? getDepotSkuQty(state.depot, slot.skuId) : 0;
  const minDaysLeft = getSlotMinDaysLeft(slot);

  const visitCost = machine.visitedToday
    ? 0
    : state.globalUpgrades.routePlanner
      ? ACTION_COSTS.visitRoutePlanner
      : ACTION_COSTS.visitBase;

  const priceCost =
    machine.visitedToday || machine.pricedToday || machine.upgrades.digitalScreen
      ? 0
      : ACTION_COSTS.remotePrice;

  const cue = slot.skuId ? getPriceCue(slot.price, slot.skuId, machine.locationId) : null;
  const cueStyles =
    cue?.level === "bargain"
      ? "bg-[#D4ECF5] text-[#1F6D88] border-[#182433]"
      : cue?.level === "sweet"
        ? "bg-[#D5F2EA] text-[#247A61] border-[#182433]"
        : cue?.level === "pricey"
          ? "bg-[#F7F0CE] text-[#9C7316] border-[#182433]"
          : "bg-[#FADCE3] text-[#D64560] border-[#182433]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#182433]/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[86vh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl border-t border-[#182433] bg-[#F6FAFD] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[#182433]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#7D90A6]" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#182433] bg-[#F6FAFD]">
              {sku ? (
                <ProductSvg skuId={sku.id} className="h-11 w-11" />
              ) : (
                <span className="font-mono text-xs text-[#7D90A6]">EMPTY</span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#DDE7F2] px-1.5 py-0.5 font-mono text-[10px] text-[#4A5D73]">
                  COIL #{slotIndex + 1}
                </span>
                <span className="text-[11px] text-[#4A5D73]">
                  {LOCATIONS[machine.locationId].shortName}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#182433]">
                {sku ? sku.name : "Empty Coil Slot"}
              </h3>
              <p className="font-mono text-xs text-[#4A5D73] tabular-nums">
                In Coil: <span className="text-[#182433]">{qty}/{cap}</span> • Depot:{" "}
                <span className={depotAvail > 0 ? "text-emerald-400" : "text-rose-400"}>
                  {depotAvail}
                </span>
                {minDaysLeft !== null && (
                  <span className="ml-2 text-[#9C7316]">• {minDaysLeft}d left</span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#DDE7F2] text-[#4A5D73] active:scale-95"
            aria-label="Close slot sheet"
          >
            ✕
          </button>
        </div>

        {/* Restock & Price controls when SKU assigned */}
        {sku && (
          <div className="mt-4 space-y-3">
            {/* Restock Row */}
            <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#4A5D73]">Restock Coil</span>
                <span className="rounded-full bg-[#DDE7F2] px-2 py-0.5 font-mono text-[11px] text-[#4A5D73]">
                  {visitCost > 0 ? `Visit ${visitCost}m` : "On Site • 0m"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onFill(4)}
                  disabled={depotAvail <= 0 || qty >= cap}
                  className="min-h-[46px] rounded-xl border-2 border-[#182433] bg-[#F7F0CE] px-3 py-2 text-sm font-semibold text-[#182433] transition hover:bg-[#EFE4B0] active:scale-95 disabled:bg-[#DDE7F2] disabled:opacity-40"
                >
                  +4 Units
                </button>
                <button
                  type="button"
                  onClick={() => onFill("max")}
                  disabled={depotAvail <= 0 || qty >= cap}
                  className="min-h-[46px] rounded-xl border-2 border-[#182433] bg-[#3AA886] px-3 py-2 text-sm font-bold text-[#182433] transition hover:bg-[#4BB997] active:scale-95 disabled:opacity-40"
                >
                  Fill Max ({Math.min(cap - qty, depotAvail)})
                </button>
              </div>
            </div>

            {/* Price Stepper */}
            <div className="rounded-2xl border-2 border-[#182433] bg-[#F6FAFD] p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#4A5D73]">
                  Price{" "}
                  <span className="font-mono text-[#4A5D73]">
                    (Cost ${sku.cost.toFixed(2)} • Fair ${sku.fairPrice.toFixed(2)})
                  </span>
                </span>
                <span className="rounded-full bg-[#DDE7F2] px-2 py-0.5 font-mono text-[11px] text-[#4A5D73]">
                  {priceCost > 0 ? `${priceCost}m` : "0m"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onPriceDelta(-PRICE_STEP)}
                  className="flex h-12 w-20 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#FADCE3] font-mono text-base font-bold text-[#182433] transition hover:bg-[#F4C4D0] active:scale-95"
                >
                  -$0.25
                </button>
                <div className="flex flex-col items-center">
                  <span className="font-mono text-2xl font-bold text-[#182433] tabular-nums">
                    ${slot.price.toFixed(2)}
                  </span>
                  {cue && (
                    <span
                      className={`mt-0.5 rounded-full border-2 px-2.5 py-0.5 text-[11px] font-semibold ${cueStyles}`}
                    >
                      {cue.label}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onPriceDelta(PRICE_STEP)}
                  className="flex h-12 w-20 items-center justify-center rounded-xl border-2 border-[#182433] bg-[#D5F2EA] font-mono text-base font-bold text-[#182433] transition hover:bg-[#BFE9DD] active:scale-95"
                >
                  +$0.25
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Swap SKU Visual Grid (Zero Typing) */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4A5D73]">
              {sku ? "Swap SKU (returns coil to Depot)" : "Assign SKU to Coil"}
            </span>
            <span className="font-mono text-[11px] text-[#4A5D73]">
              {visitCost > 0 ? `${visitCost}m` : "0m"}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SKU_LIST.map((item) => {
              const inDepot = getDepotSkuQty(state.depot, item.id);
              const needsChiller = Boolean(item.requiresChiller && !machine.upgrades.chiller);
              const isCurrent = slot.skuId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={needsChiller || isCurrent}
                  onClick={() => onSwapSku(item.id)}
                  className={`flex min-h-[76px] flex-col items-center justify-between rounded-xl border-2 p-2 text-center transition active:scale-95 ${
                    isCurrent
                      ? "border-[#182433] bg-[#DDE7F2] opacity-75"
                      : needsChiller
                        ? "border-[#182433] bg-[#DDE7F2] opacity-45"
                        : inDepot > 0
                          ? "border-[#182433] bg-[#D5F2EA] hover:bg-[#BFE9DD]"
                          : "border-[#182433] bg-[#F7F0CE] hover:bg-[#EFE4B0]"
                  }`}
                >
                  <ProductSvg skuId={item.id} className="h-8 w-8" />
                  <span className="line-clamp-1 text-[11px] font-semibold text-[#182433]">
                    {item.shortName}
                  </span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      needsChiller
                        ? "text-[#D64560]"
                        : inDepot > 0
                          ? "text-[#247A61]"
                          : "text-[#7D90A6]"
                    }`}
                  >
                    {needsChiller ? "Chiller" : `${inDepot} dep`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
