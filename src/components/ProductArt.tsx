"use client";

import type { RivalId, SkuId, WeatherId } from "@/engine/types";

const INK = "#2B1D24";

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
          <rect x="13" y="9" width="22" height="31" rx="5" fill="#B8667A" stroke={INK} strokeWidth="2.2" />
          <rect x="15" y="6" width="18" height="4.5" rx="2" fill="#EFE1E5" stroke={INK} strokeWidth="2" />
          <path d="M14 21C20 18.5 28 24.5 34 21V27C28 30.5 20 24.5 14 27V21Z" fill="#FDF7F8" />
          <circle cx="19" cy="15" r="1.5" fill="#F6ECDA" />
          <circle cx="29" cy="33" r="1.5" fill="#F6ECDA" />
        </svg>
      );
    case "sparkling":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="20" y="5" width="8" height="5" rx="2" fill="#6B8E9B" stroke={INK} strokeWidth="2" />
          <path
            d="M16 14L20 10H28L32 14V38C32 40.2 30.2 42 28 42H20C17.8 42 16 40.2 16 38V14Z"
            fill="#8ED0DC"
            stroke={INK}
            strokeWidth="2.2"
          />
          <rect x="17" y="21" width="14" height="10" fill="#FDF7F8" stroke={INK} strokeWidth="1.6" />
          <circle cx="21" cy="26" r="1.6" fill="#6B8E9B" />
          <circle cx="26" cy="24" r="1.3" fill="#6B8E9B" />
          <circle cx="28" cy="28" r="1.1" fill="#6B8E9B" />
        </svg>
      );
    case "energy":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="15" y="7" width="18" height="35" rx="4" fill="#2B1D24" stroke={INK} strokeWidth="2.2" />
          <rect x="17" y="5" width="14" height="3.5" rx="1.5" fill="#EFE1E5" stroke={INK} strokeWidth="1.8" />
          <path d="M26 13L19 25H24L22 35L30 22H25L26 13Z" fill="#E5C368" stroke="#FDF7F8" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      );
    case "cold_brew":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="19" y="6" width="10" height="5" rx="2" fill="#69505B" stroke={INK} strokeWidth="2" />
          <path
            d="M15 17L19 11H29L33 17V38C33 40.2 31.2 42 29 42H19C16.8 42 15 40.2 15 38V17Z"
            fill="#8D5B3C"
            stroke={INK}
            strokeWidth="2.2"
          />
          <rect x="16" y="22" width="16" height="11" rx="1.5" fill="#FDF7F8" stroke={INK} strokeWidth="1.6" />
          <ellipse cx="24" cy="27.5" rx="4" ry="2.6" fill="#69505B" />
          <path d="M21 27.5H27" stroke="#FDF7F8" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case "chips":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 10L15 8H33L36 10L34 39L32 41H16L14 39L12 10Z"
            fill="#E5C368"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="12" y="8" width="24" height="4.5" rx="1.5" fill="#D8A950" stroke={INK} strokeWidth="2" />
          <rect x="13" y="37.5" width="22" height="4" rx="1.5" fill="#D8A950" stroke={INK} strokeWidth="2" />
          <circle cx="24" cy="24.5" r="7" fill="#FDF7F8" stroke={INK} strokeWidth="1.8" />
          <path d="M20 24.5C22 21.5 26 21.5 28 24.5C26 27.5 22 27.5 20 24.5Z" fill="#B8667A" />
        </svg>
      );
    case "trail_mix":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="12" y="9" width="24" height="32" rx="5" fill="#5E9E82" stroke={INK} strokeWidth="2.2" />
          <rect x="15.5" y="16" width="17" height="16" rx="3.5" fill="#FDF7F8" stroke={INK} strokeWidth="1.8" />
          <circle cx="20" cy="22" r="2.3" fill="#8D5B3C" />
          <circle cx="27" cy="21" r="2" fill="#B8667A" />
          <circle cx="24" cy="27" r="2.4" fill="#E5C368" />
          <circle cx="29" cy="27" r="1.8" fill="#69505B" />
        </svg>
      );
    case "protein":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path d="M7 17L4 15V33L7 31V17Z" fill="#5E9E82" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M41 17L44 15V33L41 31V17Z" fill="#5E9E82" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <rect x="7" y="15" width="34" height="18" rx="4" fill="#5E9E82" stroke={INK} strokeWidth="2.2" />
          <rect x="13" y="19" width="22" height="10" rx="2" fill="#FDF7F8" stroke={INK} strokeWidth="1.6" />
          <path d="M18 24H30" stroke="#B8667A" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "chocolate":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="13" y="8" width="22" height="32" rx="4" fill="#69505B" stroke={INK} strokeWidth="2.2" />
          <rect x="16" y="11" width="7" height="7" rx="1.5" fill="#8D5B3C" stroke={INK} strokeWidth="1.3" />
          <rect x="25" y="11" width="7" height="7" rx="1.5" fill="#8D5B3C" stroke={INK} strokeWidth="1.3" />
          <rect x="16" y="20" width="7" height="7" rx="1.5" fill="#8D5B3C" stroke={INK} strokeWidth="1.3" />
          <rect x="25" y="20" width="7" height="7" rx="1.5" fill="#8D5B3C" stroke={INK} strokeWidth="1.3" />
          <path
            d="M13 28H35V37C35 39 33.8 40 31.8 40H16.2C14.2 40 13 39 13 37V28Z"
            fill="#E5C368"
            stroke={INK}
            strokeWidth="2.2"
          />
        </svg>
      );
    case "parfait":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path d="M14 17H34L31 40H17L14 17Z" fill="#FDF7F8" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M15.5 24H32.5L31.7 30H16.3L15.5 24Z" fill="#8E6787" />
          <path d="M16.5 32H31.5L30.8 38H17.2L16.5 32Z" fill="#E5C368" />
          <path d="M13 17C13 10.5 35 10.5 35 17H13Z" fill="#E8DDE4" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="24" cy="14" r="2.5" fill="#B8667A" stroke={INK} strokeWidth="1.4" />
        </svg>
      );
    case "wrap":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="10" y="12" width="28" height="24" rx="6" fill="#F6ECDA" stroke={INK} strokeWidth="2.2" />
          <path d="M16 13L32 35" stroke="#5E9E82" strokeWidth="4" />
          <path d="M21 13L35 31" stroke="#B8667A" strokeWidth="2.6" />
          <rect x="10" y="23" width="28" height="13" rx="4" fill="#FDF7F8" stroke={INK} strokeWidth="2.2" />
        </svg>
      );
    case "gum":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="10" y="13" width="28" height="22" rx="5" fill="#6B8E9B" stroke={INK} strokeWidth="2.2" />
          <rect x="14" y="17" width="6" height="6" rx="2" fill="#FDF7F8" stroke={INK} strokeWidth="1.4" />
          <rect x="22" y="17" width="6" height="6" rx="2" fill="#FDF7F8" stroke={INK} strokeWidth="1.4" />
          <rect x="30" y="17" width="4.5" height="6" rx="1.5" fill="#DFEFE7" stroke={INK} strokeWidth="1.4" />
          <rect x="14" y="25" width="6" height="6" rx="2" fill="#FDF7F8" stroke={INK} strokeWidth="1.4" />
          <rect x="22" y="25" width="6" height="6" rx="2" fill="#FDF7F8" stroke={INK} strokeWidth="1.4" />
          <rect x="30" y="25" width="4.5" height="6" rx="1.5" fill="#DFEFE7" stroke={INK} strokeWidth="1.4" />
        </svg>
      );
    case "cable":
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="11" y="9" width="26" height="30" rx="5" fill="#8E6787" stroke={INK} strokeWidth="2.2" />
          <circle cx="24" cy="24" r="7" stroke="#FDF7F8" strokeWidth="3" />
          <rect x="21" y="12" width="6" height="5" rx="1.5" fill="#EFE1E5" stroke={INK} strokeWidth="1.5" />
          <rect x="21" y="31" width="6" height="5" rx="1.5" fill="#EFE1E5" stroke={INK} strokeWidth="1.5" />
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
          <circle cx="12" cy="12" r="5" fill="#E5C368" stroke={INK} strokeWidth="1.8" />
          <path
            d="M12 2V4.5M12 19.5V22M2 12H4.5M19.5 12H22M4.9 4.9L6.8 6.8M17.2 17.2L19.1 19.1M19.1 4.9L17.2 6.8M6.8 17.2L4.9 19.1"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "heatwave":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 3C12 3 17 8 17 13.5C17 16.5 14.8 19.5 12 19.5C9.2 19.5 7 16.5 7 13.5C7 11.2 8.2 9.1 9.5 7.5C9.5 9.5 11 10.5 11 10.5C11 7.5 12 3 12 3Z"
            fill="#B8667A"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M12 12.2C13.5 13.7 14 15.2 12 17C10 15.2 10.5 13.7 12 12.2Z" fill="#E5C368" />
        </svg>
      );
    case "rainy":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M6.5 15H17.5C19.4 15 21 13.4 21 11.5C21 9.7 19.6 8.2 17.8 8C17.2 5.7 15.1 4 12.6 4C9.7 4 7.3 6.2 7.1 9C5.3 9.3 4 10.8 4 12.6C4 14 5.1 15 6.5 15Z"
            fill="#E3ECEF"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8 18L7 21M12.5 18L11.5 21M17 18L16 21"
            stroke="#6B8E9B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "cold_snap":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 2V22M3.5 7L20.5 17M20.5 7L3.5 17"
            stroke="#6B8E9B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.8" fill="#FDF7F8" stroke={INK} strokeWidth="1.6" />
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
        stroke="#69505B"
        strokeWidth="2.5"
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
      ? "#6B8E9B"
      : rivalId === "promogoblin"
        ? "#D8A950"
        : "#8E6787";
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
      <rect x="1.2" y="1.2" width="25.6" height="25.6" rx="7.5" fill={bg} stroke={INK} strokeWidth="2" />
      <rect x="6" y="9.5" width="16" height="10.5" rx="3.5" fill="#FDF7F8" stroke={INK} strokeWidth="1.8" />
      <circle cx="11" cy="14.7" r="1.9" fill={INK} />
      <circle cx="17" cy="14.7" r="1.9" fill={INK} />
      <path d="M14 5.5V9.5" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="14" cy="4.8" r="1.8" fill="#E5C368" stroke={INK} strokeWidth="1.4" />
    </svg>
  );
}
