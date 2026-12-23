import type {
  GlobalUpgradeDef,
  GlobalUpgradeId,
  LocationDef,
  LocationId,
  MachineUpgradeDef,
  MachineUpgradeId,
  PromoChannelDef,
  PromoChannelId,
  SkuDef,
  SkuId,
  WeatherId,
  WholesalerDef,
  WholesalerId,
} from "./types";

export const STARTING_CASH = 1200;
export const DAILY_TIME_BUDGET = 480;
export const MAX_DAYS = 30;
export const BANKRUPTCY_THRESHOLD = -250;
export const BASE_DEPOT_CAP = 120;
export const BASE_SLOT_CAP = 12;
export const HIGH_SLOT_CAP = 16;
export const WALK_AWAY_WEIGHT = 0.65;
export const DUPLICATE_SKU_PENALTY = 0.65;
export const PRICE_STEP = 0.25;

export const ACTION_COSTS = {
  visitBase: 45,
  visitRoutePlanner: 30,
  remotePrice: 15,
  placeOrder: 15,
  scoutLocation: 90,
  unlockWholesaler: 90,
  launchPromo: 45,
  repairDiyTime: 60,
  repairTechCost: 75,
  inspectMachine: 15,
} as const;

export const SKUS: Record<SkuId, SkuDef> = {
  cola: {
    id: "cola",
    name: "Cola",
    shortName: "Cola",
    category: "cold",
    cost: 0.65,
    fairPrice: 2.0,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    coldTag: true,
    notes: "Cold staple",
    accent: "#EF4444",
  },
  sparkling: {
    id: "sparkling",
    name: "Sparkling Water",
    shortName: "Sparkling",
    category: "cold",
    cost: 0.55,
    fairPrice: 1.75,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    coldTag: true,
    notes: "Crisp & cheap",
    accent: "#38BDF8",
  },
  energy: {
    id: "energy",
    name: "Energy Drink",
    shortName: "Energy",
    category: "cold",
    cost: 1.35,
    fairPrice: 3.5,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    coldTag: true,
    notes: "High margin cold",
    accent: "#A3E635",
  },
  cold_brew: {
    id: "cold_brew",
    name: "Cold Brew",
    shortName: "Cold Brew",
    category: "cold",
    cost: 1.5,
    fairPrice: 4.0,
    shelfLife: 7,
    suppliers: ["artisan"],
    coldTag: true,
    notes: "7d shelf • Cold Snap +20%",
    accent: "#B45309",
  },
  chips: {
    id: "chips",
    name: "Kettle Chips",
    shortName: "Chips",
    category: "snack",
    cost: 0.7,
    fairPrice: 2.0,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    notes: "Ambient crowd-pleaser",
    accent: "#F59E0B",
  },
  trail_mix: {
    id: "trail_mix",
    name: "Trail Mix",
    shortName: "Trail Mix",
    category: "snack",
    cost: 0.95,
    fairPrice: 2.5,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    notes: "Steady ambient snack",
    accent: "#D97706",
  },
  protein: {
    id: "protein",
    name: "Protein Bar",
    shortName: "Protein",
    category: "snack",
    cost: 1.2,
    fairPrice: 3.25,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    notes: "Gym favorite (1.8x)",
    accent: "#10B981",
  },
  chocolate: {
    id: "chocolate",
    name: "Dark Chocolate",
    shortName: "Chocolate",
    category: "snack",
    cost: 1.1,
    fairPrice: 2.75,
    shelfLife: null,
    suppliers: ["bulkbox", "artisan"],
    meltsInHeatwave: true,
    notes: "Melts in Heatwave w/o Chiller",
    accent: "#78350F",
  },
  parfait: {
    id: "parfait",
    name: "Yogurt Parfait",
    shortName: "Parfait",
    category: "fresh",
    cost: 1.6,
    fairPrice: 4.25,
    shelfLife: 3,
    suppliers: ["artisan"],
    requiresChiller: true,
    notes: "3d shelf • Needs Chiller",
    accent: "#EC4899",
  },
  wrap: {
    id: "wrap",
    name: "Deli Wrap",
    shortName: "Deli Wrap",
    category: "fresh",
    cost: 2.4,
    fairPrice: 6.0,
    shelfLife: 2,
    suppliers: ["artisan"],
    requiresChiller: true,
    notes: "2d shelf • Needs Chiller",
    accent: "#22C55E",
  },
  gum: {
    id: "gum",
    name: "Mint Gum",
    shortName: "Mint Gum",
    category: "ess",
    cost: 0.45,
    fairPrice: 1.5,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    notes: "Tiny cost, fast impulse",
    accent: "#2DD4BF",
  },
  cable: {
    id: "cable",
    name: "USB-C Cable",
    shortName: "USB-C",
    category: "ess",
    cost: 3.0,
    fairPrice: 9.5,
    shelfLife: null,
    suppliers: ["metro", "bulkbox"],
    lowVolume: true,
    notes: "Low volume, huge margin",
    accent: "#818CF8",
  },
};

export const SKU_LIST: SkuDef[] = Object.values(SKUS);

export const LOCATIONS: Record<LocationId, LocationDef> = {
  tech_office: {
    id: "tech_office",
    name: "Tech Office",
    shortName: "Office",
    rent: 22,
    baseVisitors: 42,
    weekendMod: -0.45,
    priceSensitivity: 1.0,
    priceTolerance: 1.0,
    affinities: { cold: 1.3, snack: 1.0, fresh: 1.4, ess: 0.7 },
    unlockCost: 0,
    unlockTime: 0,
    tagline: "Weekday fresh & cold hub",
  },
  metro_hub: {
    id: "metro_hub",
    name: "Metro Hub",
    shortName: "Metro",
    rent: 38,
    baseVisitors: 68,
    weekendMod: -0.15,
    priceSensitivity: 1.15,
    priceTolerance: 1.0,
    affinities: { cold: 1.2, snack: 1.2, fresh: 0.6, ess: 1.4 },
    unlockCost: 450,
    unlockTime: 90,
    tagline: "High volume, price-sensitive commuters",
  },
  gym_24h: {
    id: "gym_24h",
    name: "24h Gym",
    shortName: "24h Gym",
    rent: 30,
    baseVisitors: 50,
    weekendMod: 0.3,
    priceSensitivity: 1.0,
    priceTolerance: 1.0,
    affinities: { cold: 1.4, snack: 1.1, fresh: 1.3, ess: 0.5 },
    skuModifiers: { protein: 1.8, chips: 0.3 },
    unlockCost: 550,
    unlockTime: 90,
    tagline: "Weekend boom • Protein & cold drinks",
  },
  uni_library: {
    id: "uni_library",
    name: "Uni Library",
    shortName: "Library",
    rent: 34,
    baseVisitors: 58,
    weekendMod: 0.1,
    priceSensitivity: 1.0,
    priceTolerance: 1.0,
    affinities: { cold: 1.5, snack: 1.4, fresh: 0.9, ess: 1.0 },
    unlockCost: 650,
    unlockTime: 90,
    tagline: "All-week caffeine & snack crowd",
  },
  boutique_hotel: {
    id: "boutique_hotel",
    name: "Boutique Hotel",
    shortName: "Hotel",
    rent: 45,
    baseVisitors: 44,
    weekendMod: 0.35,
    priceSensitivity: 0.9,
    priceTolerance: 1.25,
    affinities: { cold: 1.1, snack: 1.1, fresh: 1.3, ess: 1.7 },
    unlockCost: 850,
    unlockTime: 90,
    tagline: "1.25x price tolerance • Premium & USB-C",
  },
};

export const LOCATION_LIST: LocationDef[] = [
  LOCATIONS.tech_office,
  LOCATIONS.metro_hub,
  LOCATIONS.gym_24h,
  LOCATIONS.uni_library,
  LOCATIONS.boutique_hotel,
];

export const WHOLESALERS: Record<WholesalerId, WholesalerDef> = {
  metro: {
    id: "metro",
    name: "Metro Cash & Carry",
    shortName: "Metro",
    deliveryDays: 1,
    fee: 15,
    unlockTime: 0,
    tagline: "1d delivery • $15 fee • Everyday core SKUs",
  },
  bulkbox: {
    id: "bulkbox",
    name: "BulkBox Wholesale",
    shortName: "BulkBox",
    deliveryDays: 2,
    fee: 25,
    unlockTime: 90,
    bulkDiscountQty: 24,
    bulkDiscountRate: 0.18,
    tagline: "2d delivery • $25 fee • 18% off qty ≥ 24",
  },
  artisan: {
    id: "artisan",
    name: "Artisan Fresh Co.",
    shortName: "Artisan",
    deliveryDays: 1,
    fee: 20,
    unlockTime: 90,
    tagline: "1d chilled • $20 fee • Cold Brew & Fresh",
  },
};

export const WHOLESALER_LIST: WholesalerDef[] = [
  WHOLESALERS.metro,
  WHOLESALERS.bulkbox,
  WHOLESALERS.artisan,
];

export const MACHINE_UPGRADES: Record<MachineUpgradeId, MachineUpgradeDef> = {
  chiller: {
    id: "chiller",
    name: "Chiller Unit",
    cost: 180,
    shortDesc: "Enables Fresh SKUs & prevents Heatwave melt",
  },
  cabinet12: {
    id: "cabinet12",
    name: "12-Slot Cabinet",
    cost: 220,
    shortDesc: "Expands cabinet from 6 → 12 slots",
  },
  digitalScreen: {
    id: "digitalScreen",
    name: "Digital Price Screen",
    cost: 140,
    shortDesc: "0m remote pricing & +8% visitor traffic",
  },
  highCapCoils: {
    id: "highCapCoils",
    name: "High-Cap Coils",
    cost: 160,
    shortDesc: "Boosts every coil capacity from 12 → 16",
  },
};

export const MACHINE_UPGRADE_LIST: MachineUpgradeDef[] = [
  MACHINE_UPGRADES.chiller,
  MACHINE_UPGRADES.cabinet12,
  MACHINE_UPGRADES.digitalScreen,
  MACHINE_UPGRADES.highCapCoils,
];

export const GLOBAL_UPGRADES: Record<GlobalUpgradeId, GlobalUpgradeDef> = {
  routePlanner: {
    id: "routePlanner",
    name: "Route Planner",
    cost: 200,
    shortDesc: "Cuts machine restock visit 45m → 30m",
  },
  depotRack1: {
    id: "depotRack1",
    name: "Depot Rack I",
    cost: 150,
    shortDesc: "Expands Depot storage 120 → 240 units",
  },
  depotRack2: {
    id: "depotRack2",
    name: "Depot Rack II",
    cost: 300,
    shortDesc: "Expands Depot storage 240 → 400 units",
    requires: "depotRack1",
  },
};

export const GLOBAL_UPGRADE_LIST: GlobalUpgradeDef[] = [
  GLOBAL_UPGRADES.routePlanner,
  GLOBAL_UPGRADES.depotRack1,
  GLOBAL_UPGRADES.depotRack2,
];

export const PROMO_CHANNELS: Record<PromoChannelId, PromoChannelDef> = {
  flyers: {
    id: "flyers",
    name: "Lobby Flyers",
    cost: 35,
    timeCost: 45,
    boost: 0.2,
    durationDays: 2,
    fleetWide: false,
    shortDesc: "+20% traffic at 1 machine for 2d",
  },
  slack_blast: {
    id: "slack_blast",
    name: "Local Feed Blast",
    cost: 55,
    timeCost: 45,
    boost: 0.28,
    durationDays: 2,
    fleetWide: false,
    shortDesc: "+28% traffic at 1 machine for 2d",
  },
  influencer: {
    id: "influencer",
    name: "Creator Drop",
    cost: 90,
    timeCost: 45,
    boost: 0.35,
    durationDays: 2,
    fleetWide: true,
    shortDesc: "+35% traffic fleet-wide for 2d",
  },
};

export const PROMO_CHANNEL_LIST: PromoChannelDef[] = [
  PROMO_CHANNELS.flyers,
  PROMO_CHANNELS.slack_blast,
  PROMO_CHANNELS.influencer,
];

export const WEATHER_META: Record<
  WeatherId,
  {
    label: string;
    shortDesc: string;
    accent: string;
  }
> = {
  sunny: {
    label: "Sunny",
    shortDesc: "Balanced traffic & normal demand",
    accent: "#FBBF24",
  },
  heatwave: {
    label: "Heatwave",
    shortDesc: "Cold +45%, ambient -10%, unchilled choc melts",
    accent: "#F97316",
  },
  rainy: {
    label: "Rainy",
    shortDesc: "Metro -20%, Office/Lib +15%, cold -15%",
    accent: "#38BDF8",
  },
  cold_snap: {
    label: "Cold Snap",
    shortDesc: "Cold -25%, snacks & Cold Brew +20%",
    accent: "#A5F3FC",
  },
};

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function getWeekdayForDay(day: number): { label: string; isWeekend: boolean } {
  const idx = (day - 1) % 7;
  return {
    label: WEEKDAYS[idx]!,
    isWeekend: idx >= 5,
  };
}

export function getDepotCapacity(globalUpgrades: Record<GlobalUpgradeId, boolean>): number {
  if (globalUpgrades.depotRack2) return 400;
  if (globalUpgrades.depotRack1) return 240;
  return BASE_DEPOT_CAP;
}

export function getSlotCapacity(hasHighCapCoils: boolean): number {
  return hasHighCapCoils ? HIGH_SLOT_CAP : BASE_SLOT_CAP;
}
