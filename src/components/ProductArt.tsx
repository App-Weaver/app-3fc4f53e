"use client";

import type { RivalId, SkuId, WeatherId } from "@/engine/types";

export function ProductSvg({
  skuId,
  className = "h-10 w-10",
}: {
  skuId: SkuId;
  className?: string;
}) {
  switch (skuId) {
    case "cola":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="13" y="8" width="22" height="33" rx="4" fill="#DC2626" />
          <rect x="14" y="6" width="20" height="4" rx="1.5" fill="#CBD5E1" />
          <rect x="14" y="39" width="20" height="3" rx="1.5" fill="#94A3B8" />
          <path d="M13 21C19 18 29 25 35 21V27C29 31 19 24 13 27V21Z" fill="#F8FAFC" />
          <circle cx="19" cy="14" r="1.4" fill="#FCA5A5" />
          <circle cx="29" cy="33" r="1.4" fill="#FCA5A5" />
        </svg>
      );
    case "sparkling":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="20" y="5" width="8" height="5" rx="1.5" fill="#0284C7" />
          <path d="M16 14L20 10H28L32 14V39C32 41 30 42 28 42H20C18 42 16 41 16 39V14Z" fill="#38BDF8" />
          <rect x="16" y="21" width="16" height="10" fill="#E0F2FE" />
          <circle cx="21" cy="26" r="1.6" fill="#0284C7" />
          <circle cx="26" cy="24" r="1.2" fill="#0284C7" />
          <circle cx="28" cy="28" r="1" fill="#0284C7" />
        </svg>
      );
    case "energy":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="15" y="6" width="18" height="36" rx="3" fill="#0F172A" stroke="#84CC16" strokeWidth="1.5" />
          <rect x="16" y="5" width="16" height="3" rx="1" fill="#94A3B8" />
          <path d="M26 13L19 25H24L22 35L30 22H25L26 13Z" fill="#A3E635" />
        </svg>
      );
    case "cold_brew":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="19" y="6" width="10" height="5" rx="1.5" fill="#451A03" />
          <path d="M15 17L19 11H29L33 17V39C33 41 31 42 29 42H19C17 42 15 41 15 39V17Z" fill="#78350F" />
          <rect x="16" y="22" width="16" height="11" rx="1" fill="#FEF3C7" />
          <ellipse cx="24" cy="27.5" rx="4" ry="2.6" fill="#92400E" />
          <path d="M21 27.5H27" stroke="#FEF3C7" strokeWidth="1.2" />
        </svg>
      );
    case "chips":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path d="M12 10L15 8H33L36 10L34 39L32 41H16L14 39L12 10Z" fill="#F59E0B" />
          <rect x="12" y="8" width="24" height="4" rx="1" fill="#B45309" />
          <rect x="13" y="38" width="22" height="3" rx="1" fill="#B45309" />
          <circle cx="24" cy="24" r="7" fill="#FEF3C7" />
          <path d="M20 24C22 21 26 21 28 24C26 27 22 27 20 24Z" fill="#D97706" />
        </svg>
      );
    case "trail_mix":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="12" y="9" width="24" height="32" rx="4" fill="#15803D" />
          <rect x="15" y="16" width="18" height="16" rx="3" fill="#FEF3C7" />
          <circle cx="20" cy="22" r="2.3" fill="#92400E" />
          <circle cx="27" cy="21" r="2" fill="#DC2626" />
          <circle cx="24" cy="27" r="2.4" fill="#D97706" />
          <circle cx="29" cy="27" r="1.8" fill="#78350F" />
        </svg>
      );
    case "protein":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="7" y="15" width="34" height="18" rx="3" fill="#059669" />
          <path d="M7 17L4 15V33L7 31V17Z" fill="#047857" />
          <path d="M41 17L44 15V33L41 31V17Z" fill="#047857" />
          <rect x="13" y="19" width="22" height="10" rx="1.5" fill="#ECFDF5" />
          <path d="M18 24H30" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "chocolate":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="13" y="8" width="22" height="32" rx="3" fill="#78350F" />
          <rect x="16" y="11" width="7" height="7" rx="1" fill="#92400E" />
          <rect x="25" y="11" width="7" height="7" rx="1" fill="#92400E" />
          <rect x="16" y="20" width="7" height="7" rx="1" fill="#92400E" />
          <rect x="25" y="20" width="7" height="7" rx="1" fill="#92400E" />
          <path d="M13 28H35V38C35 39.5 34 40 32 40H16C14 40 13 39.5 13 38V28Z" fill="#F59E0B" />
        </svg>
      );
    case "parfait":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path d="M14 17H34L31 40H17L14 17Z" fill="#FDF2F8" stroke="#F472B6" strokeWidth="1.5" />
          <path d="M15 24H33L32 30H16L15 24Z" fill="#EC4899" />
          <path d="M16 32H32L31 37H17L16 32Z" fill="#F59E0B" />
          <path d="M13 17C13 11 35 11 35 17H13Z" fill="#E2E8F0" fillOpacity="0.85" />
          <circle cx="24" cy="14" r="2.2" fill="#DB2777" />
        </svg>
      );
    case "wrap":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="10" y="12" width="28" height="24" rx="5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
          <path d="M16 12L32 36" stroke="#16A34A" strokeWidth="4" />
          <path d="M21 12L35 32" stroke="#EF4444" strokeWidth="2.5" />
          <rect x="10" y="23" width="28" height="13" rx="3" fill="#F8FAFC" fillOpacity="0.9" />
        </svg>
      );
    case "gum":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="10" y="13" width="28" height="22" rx="4" fill="#14B8A6" />
          <rect x="14" y="17" width="6" height="6" rx="2" fill="#F0FDFA" />
          <rect x="22" y="17" width="6" height="6" rx="2" fill="#F0FDFA" />
          <rect x="30" y="17" width="4" height="6" rx="1.5" fill="#CCFBF1" />
          <rect x="14" y="25" width="6" height="6" rx="2" fill="#F0FDFA" />
          <rect x="22" y="25" width="6" height="6" rx="2" fill="#F0FDFA" />
          <rect x="30" y="25" width="4" height="6" rx="1.5" fill="#CCFBF1" />
        </svg>
      );
    case "cable":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="11" y="9" width="26" height="30" rx="4" fill="#312E81" stroke="#818CF8" strokeWidth="1.5" />
          <circle cx="24" cy="24" r="7" stroke="#E0E7FF" strokeWidth="3" />
          <rect x="21" y="12" width="6" height="5" rx="1" fill="#A5B4FC" />
          <rect x="21" y="31" width="6" height="5" rx="1" fill="#A5B4FC" />
        </svg>
      );
  }
}

export function WeatherSvg({
  weather,
  className = "h-4 w-4",
}: {
  weather: WeatherId;
  className?: string;
}) {
  switch (weather) {
    case "sunny":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill="#FBBF24" />
          <path
            d="M12 2V5M12 19V22M2 12H5M19 12H22M4.9 4.9L7 7M17 17L19.1 19.1M19.1 4.9L17 7M7 17L4.9 19.1"
            stroke="#FBBF24"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "heatwave":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 3C12 3 17 8 17 13.5C17 16.5 14.8 19 12 19C9.2 19 7 16.5 7 13.5C7 11.2 8.2 9.1 9.5 7.5C9.5 9.5 11 10.5 11 10.5C11 7.5 12 3 12 3Z"
            fill="#F97316"
          />
          <path d="M12 12C13.5 13.5 14 15 12 17C10 15 10.5 13.5 12 12Z" fill="#FEF08A" />
        </svg>
      );
    case "rainy":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M6.5 15H17.5C19.4 15 21 13.4 21 11.5C21 9.7 19.6 8.2 17.8 8C17.2 5.7 15.1 4 12.6 4C9.7 4 7.3 6.2 7.1 9C5.3 9.3 4 10.8 4 12.6C4 14 5.1 15 6.5 15Z"
            fill="#94A3B8"
          />
          <path
            d="M8 18L7 21M12.5 18L11.5 21M17 18L16 21"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "cold_snap":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 2V22M3.5 7L20.5 17M20.5 7L3.5 17"
            stroke="#67E8F9"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.5" fill="#ECFEFF" />
        </svg>
      );
  }
}

export function SpiralCoilSvg({
  spinning = false,
  className = "h-4 w-full",
}: {
  spinning?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 80 18"
      className={`${className} ${spinning ? "animate-coil-spin" : ""}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 13C8 3 16 3 20 13C24 3 32 3 36 13C40 3 48 3 52 13C56 3 64 3 68 13C71 6 75 6 77 12"
        stroke="#64748B"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RivalAvatarSvg({
  rivalId,
  className = "h-6 w-6",
}: {
  rivalId: RivalId;
  className?: string;
}) {
  const bg =
    rivalId === "safebot"
      ? "#0284C7"
      : rivalId === "promogoblin"
        ? "#D97706"
        : "#9333EA";
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill={bg} />
      <rect x="6" y="9" width="16" height="11" rx="3" fill="#0F172A" />
      <circle cx="11" cy="14.5" r="2" fill="#F8FAFC" />
      <circle cx="17" cy="14.5" r="2" fill="#F8FAFC" />
      <path d="M14 5V9" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
      <circle cx="14" cy="4.5" r="1.5" fill="#FDE047" />
    </svg>
  );
}
