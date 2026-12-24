"use client";

import { LOCATIONS, SKUS, WEATHER_META } from "@/engine/catalog";
import type { DayReceipt, SkuId } from "@/engine/types";

interface Props {
  receipt: DayReceipt;
  isFinalDay: boolean;
  isBankrupt: boolean;
  onContinue: () => void;
}

export function ThermalReceiptModal({
  receipt,
  isFinalDay,
  isBankrupt,
  onContinue,
}: Props) {
  const missedEntries = (Object.entries(receipt.missedBySku) as [SkuId, number][])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D1E17]/55 p-4 backdrop-blur-[2px]">
      <div className="animate-receipt-pop max-h-[88vh] w-full max-w-[390px] overflow-y-auto">
        {/* Thermal paper body */}
        <div className="thermal-paper rounded-sm bg-[#FFF9EE] px-5 py-6 text-[#2D1E17] shadow-[0_4px_0_#2D1E17]">
          <div className="border-b-2 border-dashed border-[#2D1E17] pb-3 text-center">
            <div className="font-mono text-[11px] font-bold tracking-[0.22em] text-[#9C8677] uppercase">
              VENDBENCH POS RECEIPT
            </div>
            <h2 className="mt-0.5 font-mono text-xl font-black tracking-tight">
              DAY {receipt.day} • {receipt.weekday.toUpperCase()}
            </h2>
            <p className="font-mono text-xs text-[#6B5549]">
              {WEATHER_META[receipt.weather].label} • {receipt.unitsSold} units vended
            </p>
          </div>

          {/* Per-machine quick breakdown */}
          <div className="mt-3 space-y-1.5 border-b border-dashed border-[#2D1E17] pb-3 font-mono text-xs tabular-nums">
            {receipt.machineResults.map((mr) => (
              <div key={mr.locationId} className="flex items-center justify-between">
                <span className="font-semibold text-[#6B5549]">
                  {LOCATIONS[mr.locationId].shortName}{" "}
                  <span className="font-normal text-[#9C8677]">
                    ({mr.unitsSold}/{mr.visitors}v)
                  </span>
                </span>
                <span className="font-bold text-[#2D1E17]">+${mr.revenue.toFixed(2)}</span>
              </div>
            ))}
          </div>

          {/* P&L Ledger */}
          <div className="mt-3 space-y-1.5 border-b-2 border-dashed border-[#2D1E17] pb-3 font-mono text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#6B5549]">GROSS REVENUE</span>
              <span className="font-bold text-[#35865B]">+${receipt.revenue.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5549]">COGS (INVENTORY)</span>
              <span className="text-[#6B5549]">-${receipt.cogs.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5549]">RENT & UPKEEP</span>
              <span className="text-[#DF4B4B]">
                -${(receipt.rent + receipt.upkeep).toFixed(2)}
              </span>
            </div>
            {receipt.spoilageUnits > 0 && (
              <div className="flex justify-between text-[#DF4B4B]">
                <span>SPOILAGE ({receipt.spoilageUnits}u)</span>
                <span>-${receipt.spoilageValue.toFixed(2)}</span>
              </div>
            )}
            {receipt.liquidationValue > 0 && (
              <div className="flex justify-between text-[#C67B1B]">
                <span>OVERFLOW LIQUIDATED</span>
                <span>+${receipt.liquidationValue.toFixed(2)}</span>
              </div>
            )}
            <div className="mt-2 flex justify-between border-t border-[#2D1E17] pt-2 text-sm font-black">
              <span>NET PROFIT</span>
              <span className={receipt.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}>
                {receipt.netProfit >= 0 ? "+" : "-"}${Math.abs(receipt.netProfit).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Ending balances */}
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-[#EFE2C6] p-2.5 font-mono text-xs tabular-nums">
            <div>
              <div className="text-[10px] text-[#9C8677]">ENDING CASH</div>
              <div
                className={`text-sm font-black ${
                  receipt.endingCash < 0 ? "text-[#DF4B4B]" : "text-[#2D1E17]"
                }`}
              >
                ${receipt.endingCash.toFixed(0)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-[#9C8677]">NET WORTH</div>
              <div className="text-sm font-black text-[#2D1E17]">
                ${receipt.endingNetWorth.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Missed sales callout */}
          {missedEntries.length > 0 && (
            <div className="mt-3 rounded-lg border-2 border-[#2D1E17] bg-[#FCECD2] p-2.5 text-xs text-[#2D1E17]">
              <div className="font-mono text-[11px] font-bold uppercase">
                Missed Sales ({receipt.missedSalesTotal} stockouts)
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[11px]">
                {missedEntries.slice(0, 4).map(([skuId, count]) => (
                  <span key={skuId} className="rounded bg-[#FCECD2] px-1.5 py-0.5 font-semibold">
                    {SKUS[skuId].shortName} ×{count}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* AI Ghost Ticker */}
          {receipt.tickerLines.length > 0 && (
            <div className="mt-3 space-y-1 border-t border-dashed border-[#2D1E17] pt-2.5">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#9C8677] uppercase">
                AI Rival Ticker
              </div>
              {receipt.tickerLines.slice(0, 2).map((t, idx) => (
                <p key={idx} className="font-mono text-[11px] leading-snug text-[#6B5549]">
                  • {t.text}
                </p>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onContinue}
            className="mt-4 min-h-[48px] w-full rounded-xl bg-[#FFF9EE] px-4 py-3 font-mono text-sm font-bold text-[#FFF9EE] shadow transition active:scale-[0.98]"
          >
            {isBankrupt
              ? "VIEW BANKRUPTCY REPORT"
              : isFinalDay
                ? "VIEW DAY 30 BENCHMARK RESULT"
                : `START DAY ${receipt.day + 1} →`}
          </button>
        </div>
      </div>
    </div>
  );
}
