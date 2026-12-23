import { createInitialRivals, simulateRivalsDay } from "./aiRivals";
import {
  ACTION_COSTS,
  BANKRUPTCY_THRESHOLD,
  DAILY_TIME_BUDGET,
  DUPLICATE_SKU_PENALTY,
  GLOBAL_UPGRADES,
  LOCATIONS,
  MACHINE_UPGRADES,
  MAX_DAYS,
  PRICE_STEP,
  PROMO_CHANNELS,
  SKUS,
  SKU_LIST,
  STARTING_CASH,
  WALK_AWAY_WEIGHT,
  WHOLESALERS,
  getDepotCapacity,
  getSlotCapacity,
  getWeekdayForDay,
} from "./catalog";
import { createDayRng } from "./rng";
import type {
  ActionResult,
  ActiveEvent,
  DayReceipt,
  DroppedVisualItem,
  EventId,
  GameMode,
  GameState,
  GlobalUpgradeId,
  LocationDef,
  LocationId,
  MachineDayResult,
  MachineState,
  MachineUpgradeId,
  MedalTier,
  PriceCueLevel,
  PromoChannelId,
  SkuId,
  SlotState,
  StockBatch,
  WeatherId,
  WholesalerId,
} from "./types";

const GUARANTEED_EVENT_DAYS = new Set([4, 8, 12, 16, 20, 24, 28]);

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getSlotQty(slot: SlotState): number {
  return slot.batches.reduce((sum, b) => sum + b.qty, 0);
}

export function getDepotTotalUnits(depot: StockBatch[]): number {
  return depot.reduce((sum, b) => sum + b.qty, 0);
}

export function getDepotSkuQty(depot: StockBatch[], skuId: SkuId): number {
  return depot.reduce((sum, b) => (b.skuId === skuId ? sum + b.qty : sum), 0);
}

export function getSlotMinDaysLeft(slot: SlotState): number | null {
  let min: number | null = null;
  for (const b of slot.batches) {
    if (b.daysLeft !== null && b.qty > 0) {
      min = min === null ? b.daysLeft : Math.min(min, b.daysLeft);
    }
  }
  return min;
}

export function getEffectiveFairPrice(skuId: SkuId, location: LocationDef): number {
  return SKUS[skuId].fairPrice * location.priceTolerance;
}

export function computeElasticity(
  price: number,
  fairPrice: number,
  location: LocationDef,
): number {
  const effectiveFair = fairPrice * location.priceTolerance;
  const r = price / effectiveFair;
  if (r <= 1.0) {
    return Math.min(1.8, 1 + (1 - r) * 1.4);
  }
  const exponent = 2.8 * location.priceSensitivity;
  return Math.max(0, Math.pow(1 / r, exponent));
}

export function getPriceCue(
  price: number,
  skuId: SkuId,
  locationId: LocationId,
): { level: PriceCueLevel; label: string; ratio: number } {
  const loc = LOCATIONS[locationId];
  const effectiveFair = SKUS[skuId].fairPrice * loc.priceTolerance;
  const ratio = price / effectiveFair;
  if (ratio <= 0.85) return { level: "bargain", label: "Bargain", ratio };
  if (ratio <= 1.1) return { level: "sweet", label: "Sweet Spot", ratio };
  if (ratio <= 1.3) return { level: "pricey", label: "Pricey", ratio };
  return { level: "overpriced", label: "Overpriced", ratio };
}

export function getOptimalPrice(skuId: SkuId, locationId: LocationId): number {
  const loc = LOCATIONS[locationId];
  const effectiveFair = SKUS[skuId].fairPrice * loc.priceTolerance;
  // Slightly above fair price where margin * elasticity peaks (~1.05x, or 1.0x for strict Metro)
  const target = effectiveFair * (loc.priceSensitivity > 1 ? 1.0 : 1.06);
  const stepped = Math.round(target / PRICE_STEP) * PRICE_STEP;
  return Math.max(0.5, roundMoney(stepped));
}

export function computeNetWorth(state: GameState): number {
  // Cash + (Depot & Machine Inventory × 50% wholesale) + (Machines & Upgrades × 60% purchase cost)
  let inventoryWholesale = 0;
  for (const b of state.depot) {
    inventoryWholesale += b.qty * SKUS[b.skuId].cost;
  }
  for (const m of state.machines) {
    for (const s of m.slots) {
      for (const b of s.batches) {
        inventoryWholesale += b.qty * SKUS[b.skuId].cost;
      }
    }
  }

  let assetsPurchase = 0;
  for (const m of state.machines) {
    assetsPurchase += LOCATIONS[m.locationId].unlockCost;
    for (const upgId of Object.keys(m.upgrades) as MachineUpgradeId[]) {
      if (m.upgrades[upgId]) assetsPurchase += MACHINE_UPGRADES[upgId].cost;
    }
  }
  for (const gId of Object.keys(state.globalUpgrades) as GlobalUpgradeId[]) {
    if (state.globalUpgrades[gId]) assetsPurchase += GLOBAL_UPGRADES[gId].cost;
  }

  return Math.round(state.cash + inventoryWholesale * 0.5 + assetsPurchase * 0.6);
}

export function getDailyRentTotal(state: GameState): number {
  return state.machines.reduce((sum, m) => sum + LOCATIONS[m.locationId].rent, 0);
}

export function getMedalForRun(
  finalNetWorth: number,
  frontierNetWorth: number,
  bankrupt: boolean,
): MedalTier {
  if (bankrupt) return "none";
  if (finalNetWorth >= frontierNetWorth) return "frontier";
  if (finalNetWorth >= 5500) return "gold";
  if (finalNetWorth >= 3500) return "silver";
  if (finalNetWorth >= 2000) return "bronze";
  return "none";
}

function createEmptySlots(count: number): SlotState[] {
  return Array.from({ length: count }, (_, index) => ({
    index,
    skuId: null,
    batches: [],
    price: 2.0,
  }));
}

function createStarterMachine(): MachineState {
  const starterSkus: { skuId: SkuId; qty: number }[] = [
    { skuId: "cola", qty: 10 },
    { skuId: "sparkling", qty: 10 },
    { skuId: "energy", qty: 8 },
    { skuId: "chips", qty: 10 },
    { skuId: "protein", qty: 8 },
    { skuId: "gum", qty: 10 },
  ];
  const slots: SlotState[] = starterSkus.map((item, index) => ({
    index,
    skuId: item.skuId,
    batches: [{ skuId: item.skuId, qty: item.qty, daysLeft: SKUS[item.skuId].shelfLife }],
    price: SKUS[item.skuId].fairPrice,
  }));

  return {
    locationId: "tech_office",
    slots,
    upgrades: {
      chiller: false,
      cabinet12: false,
      digitalScreen: false,
      highCapCoils: false,
    },
    compressorBroken: false,
    cardReaderGlitch: false,
    visitedToday: false,
    pricedToday: false,
    promoDaysLeft: 0,
    promoBoost: 0,
    lastPromoDay: null,
    lastInspectedDay: 1,
    staleSnapshot: null,
  };
}

function rollWeather(seed: string, day: number): WeatherId {
  const rng = createDayRng(seed, day, "weather");
  const roll = rng.next();
  if (roll < 0.45) return "sunny";
  if (roll < 0.65) return "heatwave";
  if (roll < 0.85) return "rainy";
  return "cold_snap";
}

function buildEventCard(state: GameState, eventId: EventId): ActiveEvent {
  const rng = createDayRng(state.seed, state.day, `event_detail_${eventId}`);
  const firstMachine = state.machines[0]!;
  const ownedLocationIds = state.machines.map((m) => m.locationId);

  switch (eventId) {
    case "flash_sale": {
      const skuId = rng.pick<SkuId>(["cola", "energy", "chips", "protein", "trail_mix"]);
      const sku = SKUS[skuId];
      const cost = Math.round(24 * sku.cost * 0.55);
      return {
        id: "flash_sale",
        day: state.day,
        title: "Supplier Flash Sale",
        summary: `Clearance pallet of 24× ${sku.name} (near-expiry 3d shelf) at 45% off.`,
        resolved: false,
        targetSkuId: skuId,
        options: [
          {
            id: "buy_pallet",
            label: `Grab 24× ${sku.shortName}`,
            cashDelta: -cost,
            timeCost: 15,
            effectTag: `+24 Depot (3d shelf)`,
            tone: "emerald",
          },
          {
            id: "pass",
            label: "Pass on Pallet",
            effectTag: "No cost",
            tone: "sky",
          },
        ],
      };
    }
    case "price_hike": {
      return {
        id: "price_hike",
        day: state.day,
        title: "Wholesaler Price Hike",
        summary: "Metro Cash & Carry wants to raise wholesale prices by 15% for 4 days.",
        resolved: false,
        options: [
          {
            id: "negotiate",
            label: "Negotiate Contract",
            timeCost: 30,
            effectTag: "Block hike",
            tone: "emerald",
          },
          {
            id: "absorb",
            label: "Absorb Hike",
            effectTag: "Metro +15% cost (4d)",
            tone: "amber",
          },
          {
            id: "switch_bulk",
            label: "Switch Focus",
            cashDelta: -25,
            effectTag: "Unlock BulkBox or -$25 credit",
            tone: "sky",
          },
        ],
      };
    }
    case "compressor_fault": {
      const target = rng.pick(state.machines);
      return {
        id: "compressor_fault",
        day: state.day,
        title: "Compressor Fault",
        summary: `${LOCATIONS[target.locationId].name} cooling unit is rattling loudly.`,
        resolved: false,
        targetLocationId: target.locationId,
        options: [
          {
            id: "diy",
            label: "DIY Repair",
            timeCost: 60,
            effectTag: "Fixed • $0",
            tone: "emerald",
          },
          {
            id: "tech",
            label: "Call Technician",
            cashDelta: -75,
            effectTag: "Fixed • 0m",
            tone: "sky",
          },
          {
            id: "ignore",
            label: "Ignore for Now",
            effectTag: "Cold -40% until fixed",
            tone: "rose",
          },
        ],
      };
    }
    case "rival_machine": {
      const target = rng.pick(state.machines);
      return {
        id: "rival_machine",
        day: state.day,
        title: "Rival Machine Opens",
        summary: `A shiny competitor cabinet appeared near ${LOCATIONS[target.locationId].name}.`,
        resolved: false,
        targetLocationId: target.locationId,
        options: [
          {
            id: "promo_blitz",
            label: "Promo Blitz",
            cashDelta: -45,
            timeCost: 30,
            effectTag: "+25% traffic (2d)",
            tone: "emerald",
          },
          {
            id: "undercut",
            label: "Cut Prices -$0.25",
            timeCost: 15,
            effectTag: "Defend traffic",
            tone: "amber",
          },
          {
            id: "hold",
            label: "Hold Prices",
            effectTag: "-15% traffic (2d)",
            tone: "rose",
          },
        ],
      };
    }
    case "office_hackathon": {
      return {
        id: "office_hackathon",
        day: state.day,
        title: "Office Hackathon",
        summary: "48-hour sprint at Tech Office! Engineers need caffeine and snacks.",
        resolved: false,
        targetLocationId: "tech_office",
        options: [
          {
            id: "sponsor_snacks",
            label: "Sponsor Pitch",
            cashDelta: -30,
            timeCost: 15,
            effectTag: "Office +75% traffic (2d)",
            tone: "emerald",
          },
          {
            id: "ride_wave",
            label: "Ride the Wave",
            effectTag: "Office +60% traffic (2d)",
            tone: "sky",
          },
        ],
      };
    }
    case "finals_week": {
      return {
        id: "finals_week",
        day: state.day,
        title: "Finals Week Rush",
        summary: "Students are camping overnight at Uni Library.",
        resolved: false,
        targetLocationId: "uni_library",
        options: [
          {
            id: "accept_boost",
            label: "Brace for Rush",
            effectTag: "Library +65% traffic (3d)",
            tone: "emerald",
          },
          {
            id: "energy_drop",
            label: "Rush 12× Energy",
            cashDelta: -18,
            timeCost: 15,
            effectTag: "+12 Energy + Library +65% (3d)",
            tone: "sky",
          },
        ],
      };
    }
    case "delivery_delay": {
      return {
        id: "delivery_delay",
        day: state.day,
        title: "Highway Delivery Delay",
        summary: "Freight congestion may push pending wholesale deliveries back 1 day.",
        resolved: false,
        options: [
          {
            id: "expedite",
            label: "Pay Courier Rush",
            cashDelta: -25,
            effectTag: "Keep ETA on time",
            tone: "emerald",
          },
          {
            id: "wait",
            label: "Accept Delay",
            effectTag: "+1d transit on orders",
            tone: "amber",
          },
        ],
      };
    }
    case "viral_snack": {
      const skuId = rng.pick<SkuId>(["protein", "chips", "chocolate", "energy", "cold_brew"]);
      const sku = SKUS[skuId];
      return {
        id: "viral_snack",
        day: state.day,
        title: "Viral Snack Trend",
        summary: `${sku.name} is blowing up on short-form video feeds!`,
        resolved: false,
        targetSkuId: skuId,
        options: [
          {
            id: "ride_trend",
            label: `Feature ${sku.shortName}`,
            effectTag: `${sku.shortName} +70% demand (3d)`,
            tone: "emerald",
          },
          {
            id: "spot_buy",
            label: `Spot-Buy 12× ${sku.shortName}`,
            cashDelta: -Math.round(12 * sku.cost),
            timeCost: 15,
            effectTag: `+12 Depot + +70% demand (3d)`,
            tone: "sky",
          },
        ],
      };
    }
    case "rent_rebate": {
      const rebate = 35 + state.machines.length * 15;
      return {
        id: "rent_rebate",
        day: state.day,
        title: "Green Cabinet Rebate",
        summary: "Building management credited your energy-efficient vending fleet.",
        resolved: false,
        options: [
          {
            id: "claim_cash",
            label: `Claim +$${rebate}`,
            cashDelta: rebate,
            effectTag: `+$${rebate} Cash`,
            tone: "emerald",
          },
          {
            id: "lobby_promo",
            label: "Trade for Lobby Promo",
            effectTag: "+20% fleet traffic (2d)",
            tone: "sky",
          },
        ],
      };
    }
    case "power_outage": {
      return {
        id: "power_outage",
        day: state.day,
        title: "Brief Power Outage",
        summary: "Overnight voltage dip tripped chiller breakers across the district.",
        resolved: false,
        options: [
          {
            id: "check_chillers",
            label: "Reset Breakers",
            timeCost: 30,
            effectTag: "Protect all Fresh stock",
            tone: "emerald",
          },
          {
            id: "skip_check",
            label: "Skip Inspection",
            effectTag: "Lose chilled Fresh items",
            tone: "rose",
          },
        ],
      };
    }
    case "mystery_crate": {
      return {
        id: "mystery_crate",
        day: state.day,
        title: "Bulk Mystery Crate",
        summary: "Liquidation dock has an unlabeled 30-unit assorted crate for $24.",
        resolved: false,
        options: [
          {
            id: "buy_crate",
            label: "Buy Crate ($24)",
            cashDelta: -24,
            timeCost: 15,
            effectTag: "+30 random SKUs to Depot",
            tone: "emerald",
          },
          {
            id: "decline",
            label: "Leave It",
            effectTag: "No cost",
            tone: "sky",
          },
        ],
      };
    }
    case "catering_request": {
      const depotTotal = getDepotTotalUnits(state.depot);
      const canFill = depotTotal >= 20;
      return {
        id: "catering_request",
        day: state.day,
        title: "Corporate Catering Request",
        summary: "A local studio wants 20 assorted Depot units at 1.4× fair value.",
        resolved: false,
        options: [
          {
            id: "fulfill",
            label: canFill ? "Fulfill 20 Units" : "Need 20 in Depot",
            timeCost: 30,
            effectTag: canFill ? "Sell 20 Depot @ 1.4× fair" : `Have ${depotTotal}/20`,
            tone: canFill ? "emerald" : "amber",
          },
          {
            id: "decline",
            label: "Decline Order",
            effectTag: "Keep Depot stock",
            tone: "sky",
          },
        ],
      };
    }
    case "transit_strike": {
      return {
        id: "transit_strike",
        day: state.day,
        title: "Commuter Transit Strike",
        summary: "Trains are slowed today. Commuters are rerouting to offices & gyms.",
        resolved: false,
        options: [
          {
            id: "adapt",
            label: "Adjust Route",
            timeCost: 15,
            effectTag: "Metro -20%, Office/Gym +15%",
            tone: "sky",
          },
          {
            id: "wait_out",
            label: "Wait It Out",
            effectTag: "Metro -35% traffic (1d)",
            tone: "amber",
          },
        ],
      };
    }
    case "card_reader_glitch":
    default: {
      const targetLoc = ownedLocationIds.includes(firstMachine.locationId)
        ? rng.pick(ownedLocationIds)
        : firstMachine.locationId;
      return {
        id: "card_reader_glitch",
        day: state.day,
        title: "Card Reader Glitch",
        summary: `Tap-to-pay terminal at ${LOCATIONS[targetLoc].name} is dropping transactions.`,
        resolved: false,
        targetLocationId: targetLoc,
        options: [
          {
            id: "reboot",
            label: "Reboot Terminal",
            timeCost: 30,
            effectTag: "Fixed • $0",
            tone: "emerald",
          },
          {
            id: "swap_reader",
            label: "Express Swap",
            cashDelta: -35,
            effectTag: "Fixed • 0m",
            tone: "sky",
          },
          {
            id: "cash_only",
            label: "Run Cash-Only",
            effectTag: "-30% traffic today",
            tone: "rose",
          },
        ],
      };
    }
  }
}

function rollMorningEvent(state: GameState): ActiveEvent | null {
  if (state.day <= 1) return null;
  const rng = createDayRng(state.seed, state.day, "event_roll");
  const isGuaranteed = GUARANTEED_EVENT_DAYS.has(state.day);
  if (!isGuaranteed && !rng.chance(0.35)) return null;

  const pool: EventId[] = [
    "flash_sale",
    "price_hike",
    "compressor_fault",
    "rival_machine",
    "office_hackathon",
    "finals_week",
    "delivery_delay",
    "viral_snack",
    "rent_rebate",
    "power_outage",
    "mystery_crate",
    "catering_request",
    "transit_strike",
    "card_reader_glitch",
  ];
  const picked = rng.pick(pool);
  return buildEventCard(state, picked);
}

export function createInitialState(
  seed: string,
  mode: GameMode,
  hardMode = false,
  isPractice = false,
): GameState {
  const starterDepot: StockBatch[] = [
    { skuId: "cola", qty: 12, daysLeft: null },
    { skuId: "sparkling", qty: 12, daysLeft: null },
    { skuId: "chips", qty: 12, daysLeft: null },
    { skuId: "protein", qty: 8, daysLeft: null },
    { skuId: "energy", qty: 8, daysLeft: null },
    { skuId: "gum", qty: 8, daysLeft: null },
  ];

  const state: GameState = {
    version: 1,
    seed,
    mode,
    hardMode,
    isPractice,
    day: 1,
    maxDays: MAX_DAYS,
    cash: STARTING_CASH,
    timeLeft: DAILY_TIME_BUDGET,
    maxTime: DAILY_TIME_BUDGET,
    weather: rollWeather(seed, 1),
    machines: [createStarterMachine()],
    depot: starterDepot,
    pendingDeliveries: [],
    unlockedWholesalers: {
      metro: true,
      bulkbox: false,
      artisan: false,
    },
    globalUpgrades: {
      routePlanner: false,
      depotRack1: false,
      depotRack2: false,
    },
    activeEvent: null,
    modifiers: [],
    rivals: createInitialRivals(),
    ticker: [
      {
        day: 1,
        rivalId: "frontier",
        rivalName: "Frontier-V3",
        text: "Benchmark Day 1 started. All 3 AI Ghost Rivals synced to your seed.",
      },
    ],
    receipts: [],
    netWorthHistory: [],
    lastMorningNotice: "Day 1: Tech Office is stocked and ready. Tune prices or run Day 1!",
    status: "playing",
    bankruptcyReason: null,
    totalRevenue: 0,
    totalUnitsSold: 0,
    totalSpoiled: 0,
    totalMissedSales: 0,
    coachDismissed: false,
  };

  const nw = computeNetWorth(state);
  state.netWorthHistory.push({ day: 0, netWorth: nw, cash: state.cash });
  return state;
}

function addBatchToDepot(
  depot: StockBatch[],
  skuId: SkuId,
  qty: number,
  daysLeft: number | null,
): StockBatch[] {
  if (qty <= 0) return depot;
  const next = depot.map((b) => ({ ...b }));
  const existing = next.find((b) => b.skuId === skuId && b.daysLeft === daysLeft);
  if (existing) {
    existing.qty += qty;
  } else {
    next.push({ skuId, qty, daysLeft });
  }
  return next;
}

function takeFromDepotFifo(
  depot: StockBatch[],
  skuId: SkuId,
  requestedQty: number,
): { nextDepot: StockBatch[]; taken: StockBatch[]; totalTaken: number } {
  let remaining = requestedQty;
  const taken: StockBatch[] = [];
  const nextDepot: StockBatch[] = [];

  // Sort perishables with lowest daysLeft first (FIFO)
  const matching = depot
    .filter((b) => b.skuId === skuId && b.qty > 0)
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
  const others = depot.filter((b) => b.skuId !== skuId && b.qty > 0).map((b) => ({ ...b }));

  for (const batch of matching) {
    if (remaining <= 0) {
      nextDepot.push({ ...batch });
      continue;
    }
    const take = Math.min(batch.qty, remaining);
    if (take > 0) {
      taken.push({ skuId, qty: take, daysLeft: batch.daysLeft });
      remaining -= take;
    }
    const leftover = batch.qty - take;
    if (leftover > 0) {
      nextDepot.push({ skuId, qty: leftover, daysLeft: batch.daysLeft });
    }
  }

  return {
    nextDepot: [...others, ...nextDepot],
    taken,
    totalTaken: requestedQty - remaining,
  };
}

function getVisitCost(state: GameState, machine: MachineState): number {
  if (machine.visitedToday) return 0;
  return state.globalUpgrades.routePlanner
    ? ACTION_COSTS.visitRoutePlanner
    : ACTION_COSTS.visitBase;
}

function getRemotePriceCost(machine: MachineState): number {
  if (machine.visitedToday || machine.pricedToday || machine.upgrades.digitalScreen) {
    return 0;
  }
  return ACTION_COSTS.remotePrice;
}

export function editSlotPrice(
  state: GameState,
  locationId: LocationId,
  slotIndex: number,
  delta: number,
): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  const machine = state.machines[mIdx]!;
  const slot = machine.slots[slotIndex];
  if (!slot || !slot.skuId) return { state, ok: false };

  const newPrice = roundMoney(Math.max(0.5, Math.min(20, slot.price + delta)));
  if (newPrice === slot.price) return { state, ok: false };

  const timeCost = getRemotePriceCost(machine);
  if (state.timeLeft < timeCost) {
    return { state, ok: false, toast: `Need ${timeCost}m to edit price remotely.`, sfx: "error" };
  }

  const nextMachines = state.machines.map((m, idx) => {
    if (idx !== mIdx) return m;
    return {
      ...m,
      pricedToday: true,
      slots: m.slots.map((s, sIdx) => (sIdx === slotIndex ? { ...s, price: newPrice } : s)),
    };
  });

  return {
    state: {
      ...state,
      timeLeft: state.timeLeft - timeCost,
      machines: nextMachines,
    },
    ok: true,
    sfx: "click",
  };
}

export function fillSlotFromDepot(
  state: GameState,
  locationId: LocationId,
  slotIndex: number,
  amount: number | "max",
): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  const machine = state.machines[mIdx]!;
  const slot = machine.slots[slotIndex];
  if (!slot || !slot.skuId) {
    return { state, ok: false, toast: "Pick a SKU for this slot first.", sfx: "error" };
  }

  const sku = SKUS[slot.skuId];
  if (sku.requiresChiller && !machine.upgrades.chiller) {
    return {
      state,
      ok: false,
      toast: `${sku.name} requires a Chiller Unit on this machine.`,
      sfx: "error",
    };
  }

  const cap = getSlotCapacity(machine.upgrades.highCapCoils);
  const currentQty = getSlotQty(slot);
  const space = cap - currentQty;
  if (space <= 0) {
    return { state, ok: false, toast: "Coil is already full.", sfx: "click" };
  }

  const available = getDepotSkuQty(state.depot, slot.skuId);
  if (available <= 0) {
    return {
      state,
      ok: false,
      toast: `No ${sku.shortName} in Depot. Order more in Supply!`,
      sfx: "error",
    };
  }

  const visitCost = getVisitCost(state, machine);
  if (state.timeLeft < visitCost) {
    return {
      state,
      ok: false,
      toast: `Need ${visitCost}m to visit ${LOCATIONS[locationId].shortName}.`,
      sfx: "error",
    };
  }

  const desired = amount === "max" ? space : Math.min(space, amount);
  const { nextDepot, taken, totalTaken } = takeFromDepotFifo(state.depot, slot.skuId, desired);

  const nextMachines = state.machines.map((m, idx) => {
    if (idx !== mIdx) return m;
    return {
      ...m,
      visitedToday: true,
      lastInspectedDay: state.day,
      staleSnapshot: null,
      slots: m.slots.map((s, sIdx) => {
        if (sIdx !== slotIndex) return s;
        const merged = [...s.batches.map((b) => ({ ...b }))];
        for (const t of taken) {
          const match = merged.find((b) => b.daysLeft === t.daysLeft);
          if (match) match.qty += t.qty;
          else merged.push(t);
        }
        return { ...s, batches: merged };
      }),
    };
  });

  return {
    state: {
      ...state,
      timeLeft: state.timeLeft - visitCost,
      depot: nextDepot,
      machines: nextMachines,
    },
    ok: true,
    toast:
      visitCost > 0
        ? `Visited ${LOCATIONS[locationId].shortName} (-${visitCost}m) • +${totalTaken} ${sku.shortName}`
        : `+${totalTaken} ${sku.shortName} loaded`,
    sfx: "coil",
  };
}

export function swapSlotSku(
  state: GameState,
  locationId: LocationId,
  slotIndex: number,
  newSkuId: SkuId,
): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  const machine = state.machines[mIdx]!;
  const slot = machine.slots[slotIndex];
  if (!slot) return { state, ok: false };

  const sku = SKUS[newSkuId];
  if (sku.requiresChiller && !machine.upgrades.chiller) {
    return {
      state,
      ok: false,
      toast: `${sku.name} requires a Chiller Unit.`,
      sfx: "error",
    };
  }

  const visitCost = getVisitCost(state, machine);
  if (state.timeLeft < visitCost) {
    return {
      state,
      ok: false,
      toast: `Need ${visitCost}m to visit ${LOCATIONS[locationId].shortName}.`,
      sfx: "error",
    };
  }

  // Return existing slot stock to Depot
  let nextDepot = state.depot.map((b) => ({ ...b }));
  for (const b of slot.batches) {
    nextDepot = addBatchToDepot(nextDepot, b.skuId, b.qty, b.daysLeft);
  }

  // Auto-load up to coil cap from Depot if available
  const cap = getSlotCapacity(machine.upgrades.highCapCoils);
  const { nextDepot: afterLoad, taken } = takeFromDepotFifo(nextDepot, newSkuId, cap);

  const nextMachines = state.machines.map((m, idx) => {
    if (idx !== mIdx) return m;
    return {
      ...m,
      visitedToday: true,
      lastInspectedDay: state.day,
      staleSnapshot: null,
      slots: m.slots.map((s, sIdx) =>
        sIdx === slotIndex
          ? {
              ...s,
              skuId: newSkuId,
              batches: taken,
              price: getOptimalPrice(newSkuId, locationId),
            }
          : s,
      ),
    };
  });

  return {
    state: {
      ...state,
      timeLeft: state.timeLeft - visitCost,
      depot: afterLoad,
      machines: nextMachines,
    },
    ok: true,
    toast: `Swapped slot #${slotIndex + 1} to ${sku.shortName}`,
    sfx: "coil",
  };
}

export function restockMachineAll(state: GameState, locationId: LocationId): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  const machine = state.machines[mIdx]!;

  const visitCost = getVisitCost(state, machine);
  if (state.timeLeft < visitCost) {
    return {
      state,
      ok: false,
      toast: `Need ${visitCost}m to restock ${LOCATIONS[locationId].shortName}.`,
      sfx: "error",
    };
  }

  const cap = getSlotCapacity(machine.upgrades.highCapCoils);
  let workingDepot = state.depot.map((b) => ({ ...b }));
  let totalAdded = 0;

  const updatedSlots = machine.slots.map((slot) => {
    if (!slot.skuId) return slot;
    if (SKUS[slot.skuId].requiresChiller && !machine.upgrades.chiller) return slot;
    const space = cap - getSlotQty(slot);
    if (space <= 0) return slot;

    const { nextDepot, taken, totalTaken } = takeFromDepotFifo(workingDepot, slot.skuId, space);
    workingDepot = nextDepot;
    totalAdded += totalTaken;
    if (totalTaken <= 0) return slot;

    const merged = [...slot.batches.map((b) => ({ ...b }))];
    for (const t of taken) {
      const match = merged.find((b) => b.daysLeft === t.daysLeft);
      if (match) match.qty += t.qty;
      else merged.push(t);
    }
    return { ...slot, batches: merged };
  });

  if (totalAdded === 0) {
    return {
      state,
      ok: false,
      toast: "Nothing to fill from Depot (full or out of stock).",
      sfx: "click",
    };
  }

  const nextMachines = state.machines.map((m, idx) =>
    idx === mIdx
      ? {
          ...m,
          visitedToday: true,
          lastInspectedDay: state.day,
          staleSnapshot: null,
          slots: updatedSlots,
        }
      : m,
  );

  return {
    state: {
      ...state,
      timeLeft: state.timeLeft - visitCost,
      depot: workingDepot,
      machines: nextMachines,
    },
    ok: true,
    toast: `Restocked +${totalAdded} units at ${LOCATIONS[locationId].shortName}${visitCost > 0 ? ` (-${visitCost}m)` : ""}`,
    sfx: "coil",
  };
}

export function autoOptimizeMachinePrices(state: GameState, locationId: LocationId): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  const machine = state.machines[mIdx]!;

  const timeCost = getRemotePriceCost(machine);
  if (state.timeLeft < timeCost) {
    return {
      state,
      ok: false,
      toast: `Need ${timeCost}m to optimize prices.`,
      sfx: "error",
    };
  }

  const nextMachines = state.machines.map((m, idx) => {
    if (idx !== mIdx) return m;
    return {
      ...m,
      pricedToday: true,
      slots: m.slots.map((s) =>
        s.skuId ? { ...s, price: getOptimalPrice(s.skuId, locationId) } : s,
      ),
    };
  });

  return {
    state: {
      ...state,
      timeLeft: state.timeLeft - timeCost,
      machines: nextMachines,
    },
    ok: true,
    toast: `Optimized prices for ${LOCATIONS[locationId].shortName}${timeCost > 0 ? ` (-${timeCost}m)` : " (0m)"}`,
    sfx: "coin",
  };
}

export function getWholesaleUnitPrice(
  state: GameState,
  wholesalerId: WholesalerId,
  skuId: SkuId,
  qty: number,
): number {
  let unit = SKUS[skuId].cost;
  const ws = WHOLESALERS[wholesalerId];
  if (ws.bulkDiscountQty && ws.bulkDiscountRate && qty >= ws.bulkDiscountQty) {
    unit = unit * (1 - ws.bulkDiscountRate);
  }
  for (const mod of state.modifiers) {
    if (mod.wholesalerId === wholesalerId && mod.wholesalePriceMult) {
      unit = unit * mod.wholesalePriceMult;
    }
  }
  return roundMoney(unit);
}

export function placeWholesaleOrder(
  state: GameState,
  wholesalerId: WholesalerId,
  cart: Partial<Record<SkuId, number>>,
): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  if (!state.unlockedWholesalers[wholesalerId]) {
    return { state, ok: false, toast: "Unlock this wholesaler first.", sfx: "error" };
  }
  const items = (Object.entries(cart) as [SkuId, number][]).filter(([, qty]) => qty > 0);
  if (items.length === 0) {
    return { state, ok: false, toast: "Add items to your cart first.", sfx: "click" };
  }
  if (state.timeLeft < ACTION_COSTS.placeOrder) {
    return {
      state,
      ok: false,
      toast: `Need ${ACTION_COSTS.placeOrder}m to submit order.`,
      sfx: "error",
    };
  }

  const ws = WHOLESALERS[wholesalerId];
  let subtotal = 0;
  let unitCount = 0;
  for (const [skuId, qty] of items) {
    subtotal += getWholesaleUnitPrice(state, wholesalerId, skuId, qty) * qty;
    unitCount += qty;
  }
  const totalCost = roundMoney(subtotal + ws.fee);

  if (state.cash - totalCost < BANKRUPTCY_THRESHOLD) {
    return {
      state,
      ok: false,
      toast: "Not enough cash (would breach credit limit).",
      sfx: "error",
    };
  }

  const delivery = {
    id: `ord_${state.day}_${state.pendingDeliveries.length + 1}`,
    wholesalerId,
    etaDay: state.day + ws.deliveryDays,
    items: items.map(([skuId, qty]) => ({ skuId, qty })),
  };

  return {
    state: {
      ...state,
      cash: roundMoney(state.cash - totalCost),
      timeLeft: state.timeLeft - ACTION_COSTS.placeOrder,
      pendingDeliveries: [...state.pendingDeliveries, delivery],
    },
    ok: true,
    toast: `Ordered ${unitCount} units (-$${totalCost.toFixed(2)}) • ETA Day ${delivery.etaDay}`,
    sfx: "cash",
  };
}

export function unlockWholesaler(state: GameState, wholesalerId: WholesalerId): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  if (state.unlockedWholesalers[wholesalerId]) return { state, ok: false };
  const ws = WHOLESALERS[wholesalerId];
  if (state.timeLeft < ws.unlockTime) {
    return { state, ok: false, toast: `Need ${ws.unlockTime}m to onboard ${ws.shortName}.`, sfx: "error" };
  }

  return {
    state: {
      ...state,
      timeLeft: state.timeLeft - ws.unlockTime,
      unlockedWholesalers: { ...state.unlockedWholesalers, [wholesalerId]: true },
    },
    ok: true,
    toast: `Unlocked ${ws.name}!`,
    sfx: "unlock",
  };
}

export function scoutLocation(state: GameState, locationId: LocationId): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  if (state.machines.some((m) => m.locationId === locationId)) {
    return { state, ok: false, toast: "Location already owned.", sfx: "click" };
  }
  const loc = LOCATIONS[locationId];
  if (state.timeLeft < loc.unlockTime) {
    return { state, ok: false, toast: `Need ${loc.unlockTime}m to scout ${loc.shortName}.`, sfx: "error" };
  }
  if (state.cash < loc.unlockCost) {
    return { state, ok: false, toast: `Need $${loc.unlockCost} to lease ${loc.name}.`, sfx: "error" };
  }

  const newMachine: MachineState = {
    locationId,
    slots: createEmptySlots(6),
    upgrades: {
      chiller: false,
      cabinet12: false,
      digitalScreen: false,
      highCapCoils: false,
    },
    compressorBroken: false,
    cardReaderGlitch: false,
    visitedToday: true, // Free initial setup on scouting day!
    pricedToday: false,
    promoDaysLeft: 0,
    promoBoost: 0,
    lastPromoDay: null,
    lastInspectedDay: state.day,
    staleSnapshot: null,
  };

  return {
    state: {
      ...state,
      cash: roundMoney(state.cash - loc.unlockCost),
      timeLeft: state.timeLeft - loc.unlockTime,
      machines: [...state.machines, newMachine],
    },
    ok: true,
    toast: `Leased ${loc.name}! First restock today is 0m.`,
    sfx: "unlock",
  };
}

export function buyMachineUpgrade(
  state: GameState,
  locationId: LocationId,
  upgradeId: MachineUpgradeId,
): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  const machine = state.machines[mIdx]!;
  if (machine.upgrades[upgradeId]) return { state, ok: false };

  const def = MACHINE_UPGRADES[upgradeId];
  if (state.cash < def.cost) {
    return { state, ok: false, toast: `Need $${def.cost} for ${def.name}.`, sfx: "error" };
  }

  const nextMachines = state.machines.map((m, idx) => {
    if (idx !== mIdx) return m;
    const nextSlots =
      upgradeId === "cabinet12" && m.slots.length < 12
        ? [
            ...m.slots,
            ...Array.from({ length: 12 - m.slots.length }, (_, i) => ({
              index: m.slots.length + i,
              skuId: null,
              batches: [],
              price: 2.0,
            })),
          ]
        : m.slots;
    return {
      ...m,
      slots: nextSlots,
      upgrades: { ...m.upgrades, [upgradeId]: true },
    };
  });

  return {
    state: {
      ...state,
      cash: roundMoney(state.cash - def.cost),
      machines: nextMachines,
    },
    ok: true,
    toast: `Installed ${def.name} at ${LOCATIONS[locationId].shortName}!`,
    sfx: "unlock",
  };
}

export function buyGlobalUpgrade(state: GameState, upgradeId: GlobalUpgradeId): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  if (state.globalUpgrades[upgradeId]) return { state, ok: false };
  const def = GLOBAL_UPGRADES[upgradeId];
  if (def.requires && !state.globalUpgrades[def.requires]) {
    return {
      state,
      ok: false,
      toast: `Requires ${GLOBAL_UPGRADES[def.requires].name} first.`,
      sfx: "error",
    };
  }
  if (state.cash < def.cost) {
    return { state, ok: false, toast: `Need $${def.cost} for ${def.name}.`, sfx: "error" };
  }

  return {
    state: {
      ...state,
      cash: roundMoney(state.cash - def.cost),
      globalUpgrades: { ...state.globalUpgrades, [upgradeId]: true },
    },
    ok: true,
    toast: `Unlocked ${def.name}!`,
    sfx: "unlock",
  };
}

export function launchPromo(
  state: GameState,
  channelId: PromoChannelId,
  targetLocationId: LocationId,
): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const channel = PROMO_CHANNELS[channelId];
  if (state.timeLeft < channel.timeCost) {
    return { state, ok: false, toast: `Need ${channel.timeCost}m to launch promo.`, sfx: "error" };
  }
  if (state.cash < channel.cost) {
    return { state, ok: false, toast: `Need $${channel.cost} for ${channel.name}.`, sfx: "error" };
  }

  let fatigued = false;
  const nextMachines = state.machines.map((m) => {
    if (!channel.fleetWide && m.locationId !== targetLocationId) return m;
    const isFatigued = m.lastPromoDay !== null && state.day - m.lastPromoDay <= 4;
    if (isFatigued) fatigued = true;
    const effectiveBoost = isFatigued ? roundMoney(channel.boost * 0.5) : channel.boost;
    return {
      ...m,
      promoDaysLeft: channel.durationDays,
      promoBoost: effectiveBoost,
      lastPromoDay: state.day,
    };
  });

  return {
    state: {
      ...state,
      cash: roundMoney(state.cash - channel.cost),
      timeLeft: state.timeLeft - channel.timeCost,
      machines: nextMachines,
    },
    ok: true,
    toast: fatigued
      ? `${channel.name} live (50% fatigue penalty — repeated within 4d)`
      : `${channel.name} live! +${Math.round(channel.boost * 100)}% traffic for 2d`,
    sfx: "unlock",
  };
}

export function repairCompressor(
  state: GameState,
  locationId: LocationId,
  method: "diy" | "tech",
): ActionResult {
  if (state.status !== "playing") return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  const machine = state.machines[mIdx]!;
  if (!machine.compressorBroken) return { state, ok: false };

  if (method === "diy") {
    if (state.timeLeft < ACTION_COSTS.repairDiyTime) {
      return { state, ok: false, toast: "Need 60m for DIY repair.", sfx: "error" };
    }
    return {
      state: {
        ...state,
        timeLeft: state.timeLeft - ACTION_COSTS.repairDiyTime,
        machines: state.machines.map((m, idx) =>
          idx === mIdx ? { ...m, compressorBroken: false } : m,
        ),
      },
      ok: true,
      toast: `Repaired ${LOCATIONS[locationId].shortName} compressor (-60m).`,
      sfx: "unlock",
    };
  }

  if (state.cash < ACTION_COSTS.repairTechCost) {
    return { state, ok: false, toast: "Need $75 for Technician.", sfx: "error" };
  }
  return {
    state: {
      ...state,
      cash: roundMoney(state.cash - ACTION_COSTS.repairTechCost),
      machines: state.machines.map((m, idx) =>
        idx === mIdx ? { ...m, compressorBroken: false } : m,
      ),
    },
    ok: true,
    toast: `Technician fixed ${LOCATIONS[locationId].shortName} (-$75).`,
    sfx: "unlock",
  };
}

export function inspectMachine(state: GameState, locationId: LocationId): ActionResult {
  if (state.status !== "playing" || !state.hardMode) return { state, ok: false };
  const mIdx = state.machines.findIndex((m) => m.locationId === locationId);
  if (mIdx === -1) return { state, ok: false };
  if (state.timeLeft < ACTION_COSTS.inspectMachine) {
    return { state, ok: false, toast: "Need 15m to inspect machine.", sfx: "error" };
  }

  return {
    state: {
      ...state,
      timeLeft: state.timeLeft - ACTION_COSTS.inspectMachine,
      machines: state.machines.map((m, idx) =>
        idx === mIdx ? { ...m, lastInspectedDay: state.day, staleSnapshot: null } : m,
      ),
    },
    ok: true,
    toast: `Inspected ${LOCATIONS[locationId].shortName} (-15m). Live telemetry restored.`,
    sfx: "click",
  };
}

export function resolveEventOption(state: GameState, optionId: string): ActionResult {
  if (state.status !== "playing" || !state.activeEvent || state.activeEvent.resolved) {
    return { state, ok: false };
  }
  const ev = state.activeEvent;
  const opt = ev.options.find((o) => o.id === optionId);
  if (!opt) return { state, ok: false };

  const timeCost = opt.timeCost ?? 0;
  const cashDelta = opt.cashDelta ?? 0;
  if (state.timeLeft < timeCost) {
    return { state, ok: false, toast: `Need ${timeCost}m for that option.`, sfx: "error" };
  }
  if (cashDelta < 0 && state.cash + cashDelta < BANKRUPTCY_THRESHOLD) {
    return { state, ok: false, toast: "Not enough cash for that option.", sfx: "error" };
  }

  let nextCash = roundMoney(state.cash + cashDelta);
  const nextTime = state.timeLeft - timeCost;
  let nextDepot = state.depot.map((b) => ({ ...b }));
  let nextMachines = state.machines.map((m) => ({ ...m, slots: m.slots.map((s) => ({ ...s, batches: s.batches.map((b) => ({ ...b })) })) }));
  let nextDeliveries = state.pendingDeliveries.map((d) => ({ ...d }));
  const nextModifiers = [...state.modifiers];
  const nextWholesalers = { ...state.unlockedWholesalers };
  let toast = `${ev.title}: ${opt.label}`;

  switch (ev.id) {
    case "flash_sale":
      if (optionId === "buy_pallet" && ev.targetSkuId) {
        nextDepot = addBatchToDepot(nextDepot, ev.targetSkuId, 24, 3);
      }
      break;
    case "price_hike":
      if (optionId === "absorb") {
        nextModifiers.push({
          id: `hike_${state.day}`,
          label: "Metro +15% Cost",
          daysLeft: 4,
          wholesalerId: "metro",
          wholesalePriceMult: 1.15,
        });
      } else if (optionId === "switch_bulk") {
        nextWholesalers.bulkbox = true;
        toast = "BulkBox Wholesale unlocked!";
      }
      break;
    case "compressor_fault":
      if (optionId === "ignore" && ev.targetLocationId) {
        nextMachines = nextMachines.map((m) =>
          m.locationId === ev.targetLocationId ? { ...m, compressorBroken: true } : m,
        );
      }
      break;
    case "rival_machine":
      if (optionId === "promo_blitz" && ev.targetLocationId) {
        nextMachines = nextMachines.map((m) =>
          m.locationId === ev.targetLocationId ? { ...m, promoDaysLeft: 2, promoBoost: 0.25 } : m,
        );
      } else if (optionId === "undercut" && ev.targetLocationId) {
        nextMachines = nextMachines.map((m) =>
          m.locationId === ev.targetLocationId
            ? {
                ...m,
                slots: m.slots.map((s) =>
                  s.skuId ? { ...s, price: roundMoney(Math.max(0.5, s.price - 0.25)) } : s,
                ),
              }
            : m,
        );
      } else if (optionId === "hold" && ev.targetLocationId) {
        nextModifiers.push({
          id: `rival_${state.day}`,
          label: "Rival Competition",
          daysLeft: 2,
          locationId: ev.targetLocationId,
          trafficMult: 0.85,
        });
      }
      break;
    case "office_hackathon":
      nextModifiers.push({
        id: `hack_${state.day}`,
        label: "Office Hackathon",
        daysLeft: 2,
        locationId: "tech_office",
        trafficMult: optionId === "sponsor_snacks" ? 1.75 : 1.6,
      });
      break;
    case "finals_week":
      nextModifiers.push({
        id: `finals_${state.day}`,
        label: "Finals Week",
        daysLeft: 3,
        locationId: "uni_library",
        trafficMult: 1.65,
      });
      if (optionId === "energy_drop") {
        nextDepot = addBatchToDepot(nextDepot, "energy", 12, null);
      }
      break;
    case "delivery_delay":
      if (optionId === "wait") {
        nextDeliveries = nextDeliveries.map((d) => ({ ...d, etaDay: d.etaDay + 1 }));
      }
      break;
    case "viral_snack":
      if (ev.targetSkuId) {
        nextModifiers.push({
          id: `viral_${state.day}`,
          label: `Viral ${SKUS[ev.targetSkuId].shortName}`,
          daysLeft: 3,
          skuId: ev.targetSkuId,
          skuWeightMult: 1.7,
        });
        if (optionId === "spot_buy") {
          nextDepot = addBatchToDepot(
            nextDepot,
            ev.targetSkuId,
            12,
            SKUS[ev.targetSkuId].shelfLife,
          );
        }
      }
      break;
    case "rent_rebate":
      if (optionId === "lobby_promo") {
        nextMachines = nextMachines.map((m) => ({
          ...m,
          promoDaysLeft: Math.max(m.promoDaysLeft, 2),
          promoBoost: Math.max(m.promoBoost, 0.2),
        }));
      }
      break;
    case "power_outage":
      if (optionId === "skip_check") {
        nextMachines = nextMachines.map((m) => ({
          ...m,
          slots: m.slots.map((s) =>
            s.skuId && SKUS[s.skuId].category === "fresh" ? { ...s, batches: [] } : s,
          ),
        }));
        toast = "Fresh stock in cabinets spoiled from outage.";
      }
      break;
    case "mystery_crate":
      if (optionId === "buy_crate") {
        const rng = createDayRng(state.seed, state.day, "mystery_crate");
        const candidates: SkuId[] = ["cola", "chips", "trail_mix", "protein", "gum", "sparkling", "energy"];
        for (let i = 0; i < 3; i++) {
          const picked = rng.pick(candidates);
          nextDepot = addBatchToDepot(nextDepot, picked, 10, SKUS[picked].shelfLife);
        }
        toast = "Mystery Crate unpacked: +30 assorted units in Depot!";
      }
      break;
    case "catering_request":
      if (optionId === "fulfill") {
        if (getDepotTotalUnits(nextDepot) < 20) {
          return { state, ok: false, toast: "Need at least 20 units in Depot.", sfx: "error" };
        }
        let needed = 20;
        let payout = 0;
        const remainingDepot: StockBatch[] = [];
        for (const b of nextDepot) {
          if (needed <= 0) {
            remainingDepot.push(b);
            continue;
          }
          const take = Math.min(b.qty, needed);
          payout += take * SKUS[b.skuId].fairPrice * 1.4;
          needed -= take;
          if (b.qty - take > 0) {
            remainingDepot.push({ ...b, qty: b.qty - take });
          }
        }
        nextDepot = remainingDepot;
        nextCash = roundMoney(nextCash + payout);
        toast = `Catering fulfilled! Earned +$${payout.toFixed(2)}`;
      }
      break;
    case "transit_strike":
      if (optionId === "adapt") {
        nextModifiers.push(
          { id: `strike_m_${state.day}`, label: "Transit Strike", daysLeft: 1, locationId: "metro_hub", trafficMult: 0.8 },
          { id: `strike_o_${state.day}`, label: "Remote Reroute", daysLeft: 1, locationId: "tech_office", trafficMult: 1.15 },
          { id: `strike_g_${state.day}`, label: "Gym Reroute", daysLeft: 1, locationId: "gym_24h", trafficMult: 1.15 },
        );
      } else {
        nextModifiers.push({
          id: `strike_w_${state.day}`,
          label: "Transit Strike",
          daysLeft: 1,
          locationId: "metro_hub",
          trafficMult: 0.65,
        });
      }
      break;
    case "card_reader_glitch":
      if (optionId === "cash_only" && ev.targetLocationId) {
        nextModifiers.push({
          id: `glitch_${state.day}`,
          label: "Card Reader Glitch",
          daysLeft: 1,
          locationId: ev.targetLocationId,
          trafficMult: 0.7,
        });
      }
      break;
  }

  return {
    state: {
      ...state,
      cash: nextCash,
      timeLeft: nextTime,
      depot: nextDepot,
      machines: nextMachines,
      pendingDeliveries: nextDeliveries,
      modifiers: nextModifiers,
      unlockedWholesalers: nextWholesalers,
      activeEvent: { ...ev, resolved: true, chosenOptionId: optionId },
    },
    ok: true,
    toast,
    sfx: "event",
  };
}

function getWeatherTrafficMod(weather: WeatherId, locationId: LocationId): number {
  if (weather === "rainy") {
    if (locationId === "metro_hub") return 0.8;
    if (locationId === "tech_office" || locationId === "uni_library") return 1.15;
  }
  return 1.0;
}

function getWeatherItemMod(weather: WeatherId, skuId: SkuId): number {
  const sku = SKUS[skuId];
  if (weather === "heatwave") {
    if (sku.coldTag) return 1.45;
    if (sku.category === "snack" || sku.category === "ess") return 0.9;
  } else if (weather === "rainy") {
    if (sku.coldTag) return 0.85;
  } else if (weather === "cold_snap") {
    if (skuId === "cold_brew" || sku.category === "snack") return 1.2;
    if (sku.coldTag) return 0.75;
  }
  return 1.0;
}

function consumeOneUnitFifo(slot: SlotState): boolean {
  for (const b of slot.batches) {
    if (b.qty > 0) {
      b.qty -= 1;
      slot.batches = slot.batches.filter((x) => x.qty > 0);
      return true;
    }
  }
  return false;
}

export function runDaySimulation(state: GameState): { state: GameState; receipt: DayReceipt } {
  // Auto-resolve unresolved event with its last (default/passive) option so player isn't blocked
  let working = state;
  if (working.activeEvent && !working.activeEvent.resolved) {
    const fallback = working.activeEvent.options[working.activeEvent.options.length - 1];
    if (fallback) {
      working = resolveEventOption(working, fallback.id).state;
    }
  }

  const day = working.day;
  const weekday = getWeekdayForDay(day);
  const weather = working.weather;
  const rng = createDayRng(working.seed, day, "day_sim");

  let totalRevenue = 0;
  let totalCogs = 0;
  let totalRent = 0;
  let totalUpkeep = 0;
  let totalUnitsSold = 0;
  let totalMissed = 0;
  const missedBySku: Partial<Record<SkuId, number>> = {};
  const skuSales: Partial<Record<SkuId, { units: number; revenue: number; profit: number }>> = {};
  const droppedItems: DroppedVisualItem[] = [];
  const machineResults: MachineDayResult[] = [];

  const simulatedMachines: MachineState[] = working.machines.map((origMachine) => {
    const m: MachineState = {
      ...origMachine,
      slots: origMachine.slots.map((s) => ({
        ...s,
        batches: s.batches.map((b) => ({ ...b })),
      })),
    };

    const loc = LOCATIONS[m.locationId];
    const weekdayMod = weekday.isWeekend ? 1 + loc.weekendMod : 1.0;
    const weatherTrafficMod = getWeatherTrafficMod(weather, m.locationId);
    const screenBonus = m.upgrades.digitalScreen ? 1.08 : 1.0;
    const promoBoost = m.promoDaysLeft > 0 ? 1 + m.promoBoost : 1.0;

    let eventTrafficMult = 1.0;
    for (const mod of working.modifiers) {
      if (mod.locationId === m.locationId && mod.trafficMult) {
        eventTrafficMult *= mod.trafficMult;
      }
    }

    const effectiveVisitors = Math.max(
      4,
      Math.round(
        loc.baseVisitors *
          weekdayMod *
          weatherTrafficMod *
          promoBoost *
          screenBonus *
          eventTrafficMult *
          rng.range(0.9, 1.1),
      ),
    );

    // Track which SKUs were configured in this machine at start of day so sold-out slots log missedSales
    const configuredSkus = new Set<SkuId>();
    for (const s of m.slots) {
      if (s.skuId) configuredSkus.add(s.skuId);
    }

    let mRevenue = 0;
    let mCogs = 0;
    let mUnits = 0;
    const mMissed: Partial<Record<SkuId, number>> = {};

    for (let v = 0; v < effectiveVisitors; v++) {
      const seenSkuCount: Partial<Record<SkuId, number>> = {};
      const options: { item: { type: "slot"; slotIndex: number; skuId: SkuId } | { type: "walk" }; weight: number }[] = [
        { item: { type: "walk" }, weight: WALK_AWAY_WEIGHT },
      ];

      for (const s of m.slots) {
        if (!s.skuId) continue;
        const sku = SKUS[s.skuId];
        const qty = getSlotQty(s);
        const dupCount = seenSkuCount[s.skuId] ?? 0;
        seenSkuCount[s.skuId] = dupCount + 1;

        const affinity = loc.affinities[sku.category] * (loc.skuModifiers?.[s.skuId] ?? 1.0);
        const weatherMod = getWeatherItemMod(weather, s.skuId);
        const brokenColdPenalty = m.compressorBroken && sku.coldTag ? 0.6 : 1.0;
        const lowVolMult = sku.lowVolume ? 0.42 : 1.0;
        const elasticity = computeElasticity(s.price, sku.fairPrice, loc);
        const dupPenalty = dupCount > 0 ? DUPLICATE_SKU_PENALTY : 1.0;

        let viralMult = 1.0;
        for (const mod of working.modifiers) {
          if (mod.skuId === s.skuId && mod.skuWeightMult) {
            viralMult *= mod.skuWeightMult;
          }
        }

        // Empty configured slots still attract 30% ghost interest to detect missed sales
        const stockFactor = qty > 0 ? 1.0 : 0.3;
        const weight =
          affinity *
          weatherMod *
          brokenColdPenalty *
          lowVolMult *
          elasticity *
          dupPenalty *
          viralMult *
          stockFactor;

        if (weight > 0) {
          options.push({ item: { type: "slot", slotIndex: s.index, skuId: s.skuId }, weight });
        }
      }

      const pick = rng.weightedPick(options);
      if (!pick || pick.type === "walk") continue;

      const slot = m.slots[pick.slotIndex]!;
      if (getSlotQty(slot) > 0 && consumeOneUnitFifo(slot)) {
        const sku = SKUS[pick.skuId];
        mUnits += 1;
        mRevenue += slot.price;
        mCogs += sku.cost;
        totalUnitsSold += 1;
        totalRevenue += slot.price;
        totalCogs += sku.cost;

        const prev = skuSales[pick.skuId] ?? { units: 0, revenue: 0, profit: 0 };
        skuSales[pick.skuId] = {
          units: prev.units + 1,
          revenue: roundMoney(prev.revenue + slot.price),
          profit: roundMoney(prev.profit + (slot.price - sku.cost)),
        };

        if (droppedItems.length < 6) {
          droppedItems.push({
            skuId: pick.skuId,
            slotIndex: slot.index,
            machineId: m.locationId,
            price: slot.price,
          });
        }
      } else if (configuredSkus.has(pick.skuId)) {
        mMissed[pick.skuId] = (mMissed[pick.skuId] ?? 0) + 1;
        missedBySku[pick.skuId] = (missedBySku[pick.skuId] ?? 0) + 1;
        totalMissed += 1;
      }
    }

    const upkeep = 4 + (m.upgrades.chiller ? 3 : 0) + (m.upgrades.digitalScreen ? 1 : 0);
    totalRent += loc.rent;
    totalUpkeep += upkeep;

    machineResults.push({
      locationId: m.locationId,
      visitors: effectiveVisitors,
      unitsSold: mUnits,
      revenue: roundMoney(mRevenue),
      cogs: roundMoney(mCogs),
      rent: loc.rent,
      missedSales: mMissed,
    });

    // Save Hard Mode stale snapshot before next day if fog of war is active
    const nextStale = working.hardMode
      ? {
          day,
          slots: origMachine.slots.map((s) => ({
            ...s,
            batches: s.batches.map((b) => ({ ...b })),
          })),
          compressorBroken: origMachine.compressorBroken,
        }
      : null;

    return {
      ...m,
      visitedToday: false,
      pricedToday: false,
      promoDaysLeft: Math.max(0, m.promoDaysLeft - 1),
      staleSnapshot: working.hardMode ? (origMachine.staleSnapshot ?? nextStale) : null,
    };
  });

  // Heatwave melts unchilled chocolate & perishables age 1 day
  let spoilageUnits = 0;
  let spoilageValue = 0;

  const agedMachines = simulatedMachines.map((m) => ({
    ...m,
    slots: m.slots.map((s) => {
      const surviving: StockBatch[] = [];
      for (const b of s.batches) {
        const sku = SKUS[b.skuId];
        if (weather === "heatwave" && sku.meltsInHeatwave && !m.upgrades.chiller) {
          spoilageUnits += b.qty;
          spoilageValue += b.qty * sku.cost;
          continue;
        }
        if (b.daysLeft !== null) {
          const nextDays = b.daysLeft - 1;
          if (nextDays <= 0) {
            spoilageUnits += b.qty;
            spoilageValue += b.qty * sku.cost;
            continue;
          }
          surviving.push({ ...b, daysLeft: nextDays });
        } else {
          surviving.push(b);
        }
      }
      return { ...s, batches: surviving };
    }),
  }));

  // Age Depot perishables
  let nextDepot: StockBatch[] = [];
  for (const b of working.depot) {
    if (b.daysLeft !== null) {
      const nextDays = b.daysLeft - 1;
      if (nextDays <= 0) {
        spoilageUnits += b.qty;
        spoilageValue += b.qty * SKUS[b.skuId].cost;
        continue;
      }
      nextDepot.push({ ...b, daysLeft: nextDays });
    } else {
      nextDepot.push({ ...b });
    }
  }

  // Advance AI Ghost Rivals on exact same day/seed
  const { rivals: nextRivals, tickerEntries } = simulateRivalsDay(
    working.rivals,
    working.seed,
    day,
    weather,
    weekday.isWeekend,
  );

  // Deliveries arriving on day + 1 morning
  const nextDay = day + 1;
  const arriving = working.pendingDeliveries.filter((d) => d.etaDay <= nextDay);
  const stillPending = working.pendingDeliveries.filter((d) => d.etaDay > nextDay);
  let liquidationValue = 0;
  let liquidatedUnits = 0;
  const depotCap = getDepotCapacity(working.globalUpgrades);

  for (const del of arriving) {
    for (const item of del.items) {
      const shelf =
        item.customDaysLeft !== undefined ? item.customDaysLeft : SKUS[item.skuId].shelfLife;
      const currentTotal = getDepotTotalUnits(nextDepot);
      const space = Math.max(0, depotCap - currentTotal);
      const fit = Math.min(item.qty, space);
      const overflow = item.qty - fit;
      if (fit > 0) {
        nextDepot = addBatchToDepot(nextDepot, item.skuId, fit, shelf);
      }
      if (overflow > 0) {
        liquidatedUnits += overflow;
        liquidationValue += overflow * SKUS[item.skuId].cost * 0.5;
      }
    }
  }

  liquidationValue = roundMoney(liquidationValue);
  spoilageValue = roundMoney(spoilageValue);

  const endingCash = roundMoney(
    working.cash + totalRevenue - totalRent - totalUpkeep + liquidationValue,
  );
  const netProfit = roundMoney(totalRevenue - totalCogs - totalRent - totalUpkeep - spoilageValue);

  const nextModifiers = working.modifiers
    .map((mod) => ({ ...mod, daysLeft: mod.daysLeft - 1 }))
    .filter((mod) => mod.daysLeft > 0);

  const isBankrupt = endingCash < BANKRUPTCY_THRESHOLD;
  const isCompleted = !isBankrupt && day >= working.maxDays;

  let bankruptcyReason: string | null = null;
  if (isBankrupt) {
    if (totalUnitsSold < 8) {
      bankruptcyReason = `Cash hit $${endingCash.toFixed(0)} — low sales volume ($${totalRevenue.toFixed(0)}) couldn't cover $${totalRent} daily rent. Restock high-affinity slots and keep prices in the Sweet Spot.`;
    } else if (totalMissed > 10) {
      bankruptcyReason = `Cash hit $${endingCash.toFixed(0)} with ${totalMissed} missed sales from empty coils. Restock before running the day.`;
    } else {
      bankruptcyReason = `Cash fell below -$250 ($${endingCash.toFixed(0)}) after $${totalRent} rent & $${totalUpkeep} upkeep. Pace wholesale orders and expansion.`;
    }
  }

  const nextWeather = isCompleted || isBankrupt ? weather : rollWeather(working.seed, nextDay);

  const notices: string[] = [];
  if (arriving.length > 0) {
    notices.push(`${arriving.length} delivery arrived in Depot.`);
  }
  if (liquidatedUnits > 0) {
    notices.push(`Depot full: ${liquidatedUnits} overflow units auto-liquidated (+$${liquidationValue.toFixed(2)}).`);
  }
  if (spoilageUnits > 0) {
    notices.push(`${spoilageUnits} units spoiled ($${spoilageValue.toFixed(2)} loss).`);
  }

  const provisionalState: GameState = {
    ...working,
    day: isCompleted || isBankrupt ? day : nextDay,
    cash: endingCash,
    timeLeft: DAILY_TIME_BUDGET,
    weather: nextWeather,
    machines: agedMachines,
    depot: nextDepot,
    pendingDeliveries: stillPending,
    modifiers: nextModifiers,
    rivals: nextRivals,
    ticker: [...tickerEntries, ...working.ticker].slice(0, 30),
    activeEvent: null,
    lastMorningNotice: notices.length > 0 ? notices.join(" ") : null,
    status: isBankrupt ? "bankrupt" : isCompleted ? "completed" : "playing",
    bankruptcyReason,
    totalRevenue: roundMoney(working.totalRevenue + totalRevenue),
    totalUnitsSold: working.totalUnitsSold + totalUnitsSold,
    totalSpoiled: working.totalSpoiled + spoilageUnits,
    totalMissedSales: working.totalMissedSales + totalMissed,
  };

  const endingNetWorth = computeNetWorth(provisionalState);
  provisionalState.netWorthHistory = [
    ...working.netWorthHistory,
    { day, netWorth: endingNetWorth, cash: Math.round(endingCash) },
  ];

  if (provisionalState.status === "playing") {
    provisionalState.activeEvent = rollMorningEvent(provisionalState);
  }

  const receipt: DayReceipt = {
    day,
    weekday: weekday.label,
    isWeekend: weekday.isWeekend,
    weather,
    revenue: roundMoney(totalRevenue),
    cogs: roundMoney(totalCogs),
    rent: totalRent,
    upkeep: totalUpkeep,
    spoilageUnits,
    spoilageValue,
    liquidationValue,
    netProfit,
    unitsSold: totalUnitsSold,
    missedSalesTotal: totalMissed,
    missedBySku,
    skuSales,
    machineResults,
    endingCash,
    endingNetWorth,
    droppedItems,
    tickerLines: tickerEntries,
  };

  provisionalState.receipts = [receipt, ...working.receipts].slice(0, 30);

  return { state: provisionalState, receipt };
}

export function buildShareCardText(state: GameState): string {
  const nw = computeNetWorth(state);
  const frontier = state.rivals.find((r) => r.id === "frontier");
  const frontierNw = frontier?.netWorth ?? 7500;
  const medal = getMedalForRun(nw, frontierNw, state.status === "bankrupt");
  const medalEmoji =
    medal === "frontier"
      ? "🏆 Beat Frontier-V3"
      : medal === "gold"
        ? "🥇 Gold"
        : medal === "silver"
          ? "🥈 Silver"
          : medal === "bronze"
            ? "🥉 Bronze"
            : "💀 Bankrupt";

  // 30-day emoji grid (6 rows of 5 days) based on daily net profit
  const ordered = [...state.receipts].reverse();
  const cells: string[] = [];
  for (let d = 0; d < 30; d++) {
    const r = ordered[d];
    if (!r) cells.push("⬛");
    else if (r.netProfit >= 150) cells.push("🟩");
    else if (r.netProfit >= 50) cells.push("🟨");
    else if (r.netProfit >= 0) cells.push("🟧");
    else cells.push("🟥");
  }
  const rows: string[] = [];
  for (let i = 0; i < 30; i += 10) {
    rows.push(cells.slice(i, i + 10).join(""));
  }

  return [
    `VendBench ${state.mode === "daily" ? state.seed : "Freeplay"}${state.hardMode ? " (Fog)" : ""}`,
    `${medalEmoji} • $${nw.toLocaleString()} NW (vs Frontier-V3 $${frontierNw.toLocaleString()})`,
    rows.join("\n"),
    `Machines: ${state.machines.length}/5 • Units Sold: ${state.totalUnitsSold}`,
  ].join("\n");
}

export function getTopAndBottomSkus(state: GameState): {
  top: { skuId: SkuId; profit: number; units: number }[];
  bottom: { skuId: SkuId; profit: number; units: number }[];
} {
  const agg: Partial<Record<SkuId, { profit: number; units: number }>> = {};
  for (const r of state.receipts) {
    for (const [skuId, stats] of Object.entries(r.skuSales) as [
      SkuId,
      { units: number; revenue: number; profit: number },
    ][]) {
      const prev = agg[skuId] ?? { profit: 0, units: 0 };
      agg[skuId] = {
        profit: roundMoney(prev.profit + stats.profit),
        units: prev.units + stats.units,
      };
    }
  }
  const entries = (Object.entries(agg) as [SkuId, { profit: number; units: number }][]).map(
    ([skuId, v]) => ({ skuId, ...v }),
  );
  entries.sort((a, b) => b.profit - a.profit);
  return {
    top: entries.slice(0, 3),
    bottom: entries.length > 3 ? entries.slice(-3).reverse() : [],
  };
}

export { SKU_LIST };
