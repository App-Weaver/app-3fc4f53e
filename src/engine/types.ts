export type SkuCategory = "cold" | "snack" | "fresh" | "ess";

export type SkuId =
  | "cola"
  | "sparkling"
  | "energy"
  | "cold_brew"
  | "chips"
  | "trail_mix"
  | "protein"
  | "chocolate"
  | "parfait"
  | "wrap"
  | "gum"
  | "cable";

export type LocationId =
  | "tech_office"
  | "metro_hub"
  | "gym_24h"
  | "uni_library"
  | "boutique_hotel";

export type WholesalerId = "metro" | "bulkbox" | "artisan";

export type WeatherId = "sunny" | "heatwave" | "rainy" | "cold_snap";

export type MachineUpgradeId = "chiller" | "cabinet12" | "digitalScreen" | "highCapCoils";

export type GlobalUpgradeId = "routePlanner" | "depotRack1" | "depotRack2";

export type PromoChannelId = "flyers" | "slack_blast" | "influencer";

export type GameMode = "daily" | "freeplay";

export type MedalTier = "none" | "bronze" | "silver" | "gold" | "frontier";

export type PriceCueLevel = "bargain" | "sweet" | "pricey" | "overpriced";

export type EventId =
  | "flash_sale"
  | "price_hike"
  | "compressor_fault"
  | "rival_machine"
  | "office_hackathon"
  | "finals_week"
  | "delivery_delay"
  | "viral_snack"
  | "rent_rebate"
  | "power_outage"
  | "mystery_crate"
  | "catering_request"
  | "transit_strike"
  | "card_reader_glitch";

export interface SkuDef {
  id: SkuId;
  name: string;
  shortName: string;
  category: SkuCategory;
  cost: number;
  fairPrice: number;
  shelfLife: number | null; // null = infinite
  suppliers: WholesalerId[];
  requiresChiller?: boolean;
  meltsInHeatwave?: boolean;
  coldTag?: boolean;
  lowVolume?: boolean;
  notes: string;
  accent: string;
}

export interface LocationDef {
  id: LocationId;
  name: string;
  shortName: string;
  rent: number;
  baseVisitors: number;
  weekendMod: number; // e.g. -0.45 => 0.55x on weekends
  priceSensitivity: number; // >1 stricter, <1 tolerant
  priceTolerance: number; // >1 guests accept higher fair price (e.g. 1.25x)
  affinities: Record<SkuCategory, number>;
  skuModifiers?: Partial<Record<SkuId, number>>;
  unlockCost: number;
  unlockTime: number;
  tagline: string;
}

export interface WholesalerDef {
  id: WholesalerId;
  name: string;
  shortName: string;
  deliveryDays: number;
  fee: number;
  unlockTime: number;
  bulkDiscountQty?: number;
  bulkDiscountRate?: number;
  tagline: string;
}

export interface MachineUpgradeDef {
  id: MachineUpgradeId;
  name: string;
  cost: number;
  shortDesc: string;
}

export interface GlobalUpgradeDef {
  id: GlobalUpgradeId;
  name: string;
  cost: number;
  shortDesc: string;
  requires?: GlobalUpgradeId;
}

export interface PromoChannelDef {
  id: PromoChannelId;
  name: string;
  cost: number;
  timeCost: number;
  boost: number; // 0.20..0.35
  durationDays: number;
  fleetWide: boolean;
  shortDesc: string;
}

export interface StockBatch {
  skuId: SkuId;
  qty: number;
  daysLeft: number | null; // null = non-perishable
}

export interface SlotState {
  index: number;
  skuId: SkuId | null;
  batches: StockBatch[]; // FIFO
  price: number;
}

export interface MachineSnapshot {
  day: number;
  slots: SlotState[];
  compressorBroken: boolean;
}

export interface MachineState {
  locationId: LocationId;
  slots: SlotState[]; // 6 or 12 slots
  upgrades: Record<MachineUpgradeId, boolean>;
  compressorBroken: boolean;
  cardReaderGlitch: boolean;
  visitedToday: boolean;
  pricedToday: boolean;
  promoDaysLeft: number;
  promoBoost: number;
  lastPromoDay: number | null;
  // Hard Mode Fog of War snapshot
  lastInspectedDay: number;
  staleSnapshot: MachineSnapshot | null;
}

export interface PendingDelivery {
  id: string;
  wholesalerId: WholesalerId;
  etaDay: number;
  items: { skuId: SkuId; qty: number; customDaysLeft?: number | null }[];
}

export interface EventOption {
  id: string;
  label: string;
  cashDelta?: number; // negative = cost, positive = gain
  timeCost?: number;
  effectTag: string;
  tone?: "emerald" | "amber" | "rose" | "sky";
}

export interface ActiveEvent {
  id: EventId;
  day: number;
  title: string;
  summary: string;
  resolved: boolean;
  chosenOptionId?: string;
  targetSkuId?: SkuId;
  targetLocationId?: LocationId;
  options: EventOption[];
}

export interface DroppedVisualItem {
  skuId: SkuId;
  slotIndex: number;
  machineId: LocationId;
  price: number;
}

export interface MachineDayResult {
  locationId: LocationId;
  visitors: number;
  unitsSold: number;
  revenue: number;
  cogs: number;
  rent: number;
  missedSales: Partial<Record<SkuId, number>>;
}

export interface DayReceipt {
  day: number;
  weekday: string;
  isWeekend: boolean;
  weather: WeatherId;
  revenue: number;
  cogs: number;
  rent: number;
  upkeep: number;
  spoilageUnits: number;
  spoilageValue: number;
  liquidationValue: number;
  netProfit: number;
  unitsSold: number;
  missedSalesTotal: number;
  missedBySku: Partial<Record<SkuId, number>>;
  skuSales: Partial<Record<SkuId, { units: number; revenue: number; profit: number }>>;
  machineResults: MachineDayResult[];
  endingCash: number;
  endingNetWorth: number;
  droppedItems: DroppedVisualItem[];
  tickerLines: TickerEntry[];
}

export type RivalId = "safebot" | "promogoblin" | "frontier";

export interface RivalHistoryPoint {
  day: number;
  netWorth: number;
  cash: number;
  machines: number;
}

export interface AIRivalState {
  id: RivalId;
  name: string;
  archetype: string;
  accent: string;
  cash: number;
  machines: LocationId[];
  upgradesValue: number;
  inventoryValue: number;
  netWorth: number;
  history: RivalHistoryPoint[];
  lastAction: string;
  bankrupt: boolean;
}

export interface TickerEntry {
  day: number;
  rivalId: RivalId;
  rivalName: string;
  text: string;
}

export interface TemporaryModifier {
  id: string;
  label: string;
  daysLeft: number;
  locationId?: LocationId;
  skuId?: SkuId;
  trafficMult?: number;
  skuWeightMult?: number;
  wholesalePriceMult?: number;
  wholesalerId?: WholesalerId;
}

export interface GameState {
  version: number;
  seed: string;
  mode: GameMode;
  hardMode: boolean;
  isPractice: boolean;
  day: number; // 1..30 (31 when completed)
  maxDays: number;
  cash: number;
  timeLeft: number; // minutes, starts at 480 each day
  maxTime: number;
  weather: WeatherId;
  machines: MachineState[];
  depot: StockBatch[]; // FIFO batches
  pendingDeliveries: PendingDelivery[];
  unlockedWholesalers: Record<WholesalerId, boolean>;
  globalUpgrades: Record<GlobalUpgradeId, boolean>;
  activeEvent: ActiveEvent | null;
  modifiers: TemporaryModifier[];
  rivals: AIRivalState[];
  ticker: TickerEntry[];
  receipts: DayReceipt[];
  netWorthHistory: { day: number; netWorth: number; cash: number }[];
  lastMorningNotice: string | null;
  status: "playing" | "completed" | "bankrupt";
  bankruptcyReason: string | null;
  totalRevenue: number;
  totalUnitsSold: number;
  totalSpoiled: number;
  totalMissedSales: number;
  coachDismissed: boolean;
}

export interface ActionResult {
  state: GameState;
  ok: boolean;
  toast?: string;
  sfx?:
    | "click"
    | "coil"
    | "drop"
    | "coin"
    | "cash"
    | "rip"
    | "event"
    | "error"
    | "unlock";
}
