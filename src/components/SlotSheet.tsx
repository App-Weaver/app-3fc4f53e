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
      ? "bg-[#E3ECEF] text-[#4A6B78] border-[#2B1D24]"
      : cue?.level === "sweet"
        ? "bg-[#DFEFE7] text-[#3B735B] border-[#2B1D24]"
        : cue?.level === "pricey"
          ? "bg-[#F6ECDA] text-[#8F6B28] border-[#2B1D24]"
          : "bg-[#F5D8DE] text-[#C45368] border-[#2B1D24]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#2B1D24]/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[86vh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl border-t border-[#2B1D24] bg-[#FDF7F8] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[#2B1D24]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#9B838D]" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#2B1D24] bg-[#FDF7F8]">
              {sku ? (
                <ProductSvg skuId={sku.id} className="h-11 w-11" />
              ) : (
                <span className="font-mono text-xs text-[#9B838D]">EMPTY</span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#EFE1E5] px-1.5 py-0.5 font-mono text-[10px] text-[#69505B]">
                  COIL #{slotIndex + 1}
                </span>
                <span className="text-[11px] text-[#69505B]">
                  {LOCATIONS[machine.locationId].shortName}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#2B1D24]">
                {sku ? sku.name : "Empty Coil Slot"}
              </h3>
              <p className="font-mono text-xs text-[#69505B] tabular-nums">
                In Coil: <span className="text-[#2B1D24]">{qty}/{cap}</span> • Depot:{" "}
                <span className={depotAvail > 0 ? "text-emerald-400" : "text-rose-400"}>
                  {depotAvail}
                </span>
                {minDaysLeft !== null && (
                  <span className="ml-2 text-[#8F6B28]">• {minDaysLeft}d left</span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#2B1D24] bg-[#EFE1E5] text-[#69505B] active:scale-95"
            aria-label="Close slot sheet"
          >
            ✕
          </button>
        </div>

        {/* Restock & Price controls when SKU assigned */}
        {sku && (
          <div className="mt-4 space-y-3">
            {/* Restock Row */}
            <div className="rounded-2xl border-2 border-[#2B1D24] bg-[#FDF7F8] p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#69505B]">Restock Coil</span>
                <span className="rounded-full bg-[#EFE1E5] px-2 py-0.5 font-mono text-[11px] text-[#69505B]">
                  {visitCost > 0 ? `Visit ${visitCost}m` : "On Site • 0m"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onFill(4)}
                  disabled={depotAvail <= 0 || qty >= cap}
                  className="min-h-[46px] rounded-xl border-2 border-[#2B1D24] bg-[#F6ECDA] px-3 py-2 text-sm font-semibold text-[#2B1D24] transition hover:bg-[#EEDFBE] active:scale-95 disabled:bg-[#EFE1E5] disabled:opacity-40"
                >
                  +4 Units
                </button>
                <button
                  type="button"
                  onClick={() => onFill("max")}
                  disabled={depotAvail <= 0 || qty >= cap}
                  className="min-h-[46px] rounded-xl border-2 border-[#2B1D24] bg-[#5E9E82] px-3 py-2 text-sm font-bold text-[#2B1D24] transition hover:bg-[#6FAE92] active:scale-95 disabled:opacity-40"
                >
                  Fill Max ({Math.min(cap - qty, depotAvail)})
                </button>
              </div>
            </div>

            {/* Price Stepper */}
            <div className="rounded-2xl border-2 border-[#2B1D24] bg-[#FDF7F8] p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#69505B]">
                  Price{" "}
                  <span className="font-mono text-[#69505B]">
                    (Cost ${sku.cost.toFixed(2)} • Fair ${sku.fairPrice.toFixed(2)})
                  </span>
                </span>
                <span className="rounded-full bg-[#EFE1E5] px-2 py-0.5 font-mono text-[11px] text-[#69505B]">
                  {priceCost > 0 ? `${priceCost}m` : "0m"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onPriceDelta(-PRICE_STEP)}
                  className="flex h-12 w-20 items-center justify-center rounded-xl border-2 border-[#2B1D24] bg-[#F5D8DE] font-mono text-base font-bold text-[#2B1D24] transition hover:bg-[#ECC4CD] active:scale-95"
                >
                  -$0.25
                </button>
                <div className="flex flex-col items-center">
                  <span className="font-mono text-2xl font-bold text-[#2B1D24] tabular-nums">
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
                  className="flex h-12 w-20 items-center justify-center rounded-xl border-2 border-[#2B1D24] bg-[#DFEFE7] font-mono text-base font-bold text-[#2B1D24] transition hover:bg-[#CEE5DA] active:scale-95"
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
            <span className="text-xs font-semibold uppercase tracking-wider text-[#69505B]">
              {sku ? "Swap SKU (returns coil to Depot)" : "Assign SKU to Coil"}
            </span>
            <span className="font-mono text-[11px] text-[#69505B]">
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
                      ? "border-[#2B1D24] bg-[#EFE1E5] opacity-75"
                      : needsChiller
                        ? "border-[#2B1D24] bg-[#EFE1E5] opacity-45"
                        : inDepot > 0
                          ? "border-[#2B1D24] bg-[#DFEFE7] hover:bg-[#CEE5DA]"
                          : "border-[#2B1D24] bg-[#F6ECDA] hover:bg-[#EEDFBE]"
                  }`}
                >
                  <ProductSvg skuId={item.id} className="h-8 w-8" />
                  <span className="line-clamp-1 text-[11px] font-semibold text-[#2B1D24]">
                    {item.shortName}
                  </span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      needsChiller
                        ? "text-[#C45368]"
                        : inDepot > 0
                          ? "text-[#3B735B]"
                          : "text-[#9B838D]"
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
