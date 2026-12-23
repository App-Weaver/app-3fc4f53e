import { LOCATIONS, STARTING_CASH } from "./catalog";
import { createDayRng } from "./rng";
import type { AIRivalState, LocationId, TickerEntry, WeatherId } from "./types";

const EXPANSION_ORDER: LocationId[] = [
  "tech_office",
  "metro_hub",
  "gym_24h",
  "uni_library",
  "boutique_hotel",
];

export function createInitialRivals(): AIRivalState[] {
  const baseNetWorth = STARTING_CASH + 120;
  return [
    {
      id: "safebot",
      name: "SafeBot-Mini",
      archetype: "Conservative • 2 machines max",
      accent: "#38BDF8",
      cash: STARTING_CASH,
      machines: ["tech_office"],
      upgradesValue: 0,
      inventoryValue: 120,
      netWorth: baseNetWorth,
      history: [{ day: 0, netWorth: baseNetWorth, cash: STARTING_CASH, machines: 1 }],
      lastAction: "Stocked Tech Office at fair prices.",
      bankrupt: false,
    },
    {
      id: "promogoblin",
      name: "PromoGoblin-7B",
      archetype: "Chaotic Lore Bot • High variance",
      accent: "#F59E0B",
      cash: STARTING_CASH,
      machines: ["tech_office"],
      upgradesValue: 0,
      inventoryValue: 120,
      netWorth: baseNetWorth,
      history: [{ day: 0, netWorth: baseNetWorth, cash: STARTING_CASH, machines: 1 }],
      lastAction: "Ordered 96 Colas and printed neon flyers.",
      bankrupt: false,
    },
    {
      id: "frontier",
      name: "Frontier-V3",
      archetype: "Boss • Elasticity + Fresh Chillers",
      accent: "#A855F7",
      cash: STARTING_CASH,
      machines: ["tech_office"],
      upgradesValue: 0,
      inventoryValue: 120,
      netWorth: baseNetWorth,
      history: [{ day: 0, netWorth: baseNetWorth, cash: STARTING_CASH, machines: 1 }],
      lastAction: "Calibrating price curves for Tech Office.",
      bankrupt: false,
    },
  ];
}

function calcRivalNetWorth(rival: AIRivalState): number {
  const machinePurchaseValue = rival.machines.reduce(
    (sum, locId) => sum + LOCATIONS[locId].unlockCost,
    0,
  );
  return Math.round(
    rival.cash + rival.inventoryValue * 0.5 + (machinePurchaseValue + rival.upgradesValue) * 0.6,
  );
}

export function simulateRivalsDay(
  rivals: AIRivalState[],
  seed: string,
  day: number,
  weather: WeatherId,
  isWeekend: boolean,
): { rivals: AIRivalState[]; tickerEntries: TickerEntry[] } {
  const tickerEntries: TickerEntry[] = [];
  const nextRivals = rivals.map((orig) => {
    const rival: AIRivalState = {
      ...orig,
      machines: [...orig.machines],
      history: [...orig.history],
    };
    if (rival.bankrupt) {
      rival.history.push({
        day,
        netWorth: rival.netWorth,
        cash: rival.cash,
        machines: rival.machines.length,
      });
      return rival;
    }

    const rng = createDayRng(seed, day, `rival_${rival.id}`);
    const weatherMult =
      weather === "heatwave"
        ? 1.12
        : weather === "rainy"
          ? 0.96
          : weather === "cold_snap"
            ? 0.97
            : 1.0;

    let tickerMsg: string | null = null;

    if (rival.id === "safebot") {
      // Conservative: expands to 2nd machine around day 8-12 when cash > 950
      if (rival.machines.length < 2 && rival.cash >= 920 && day >= 7) {
        const nextLoc: LocationId = "gym_24h";
        rival.cash -= LOCATIONS[nextLoc].unlockCost;
        rival.machines.push(nextLoc);
        rival.inventoryValue += 70;
        tickerMsg = "SafeBot-Mini cautiously leased 24h Gym.";
      } else if (rival.upgradesValue < 320 && rival.cash >= 680 && day >= 5) {
        rival.cash -= 140;
        rival.upgradesValue += 140;
        tickerMsg = "SafeBot-Mini installed a Digital Price Screen.";
      }

      const dailyNetPerMachine = rival.machines.reduce((sum, locId) => {
        const loc = LOCATIONS[locId];
        const wk = isWeekend ? 1 + loc.weekendMod : 1;
        const rev = loc.baseVisitors * wk * weatherMult * rng.range(1.48, 1.72);
        const cogs = rev * 0.36;
        return sum + (rev - cogs - loc.rent - 6);
      }, 0);

      rival.cash = Math.round((rival.cash + dailyNetPerMachine) * 100) / 100;
      rival.inventoryValue = Math.min(260, rival.machines.length * 105 + rng.int(-12, 18));

      if (!tickerMsg && day % 5 === 0) {
        tickerMsg = `SafeBot-Mini held steady at fair prices (${rival.machines.length} cabinet${rival.machines.length > 1 ? "s" : ""}).`;
      }
    } else if (rival.id === "promogoblin") {
      // Chaotic Lore Bot: high variance, promos, occasional panic dumps
      const panicRoll = rng.next();
      let chaosMult = rng.range(0.75, 1.48);

      if (panicRoll < 0.14) {
        // Panic dump Cola to $0.75
        chaosMult = 0.42;
        rival.cash -= 45;
        tickerMsg = "PromoGoblin-7B panicked and cut Cola to $0.75!";
      } else if (panicRoll < 0.34) {
        // Viral promo blitz
        chaosMult = rng.range(1.38, 1.72);
        rival.cash -= 55;
        tickerMsg = "PromoGoblin-7B spammed flyers and spiked sales!";
      } else if (rival.machines.length < 3 && rival.cash >= 720 && day >= 5) {
        const nextLoc = EXPANSION_ORDER.find((id) => !rival.machines.includes(id));
        if (nextLoc) {
          rival.cash -= LOCATIONS[nextLoc].unlockCost;
          rival.machines.push(nextLoc);
          tickerMsg = `PromoGoblin-7B impulse-leased ${LOCATIONS[nextLoc].name}!`;
        }
      } else if (panicRoll > 0.88) {
        // Over-ordered perishables
        rival.cash -= 65;
        tickerMsg = "PromoGoblin-7B over-ordered Deli Wraps without a Chiller.";
      }

      const dailyNet = rival.machines.reduce((sum, locId) => {
        const loc = LOCATIONS[locId];
        const wk = isWeekend ? 1 + loc.weekendMod : 1;
        const rev = loc.baseVisitors * wk * weatherMult * chaosMult * rng.range(1.35, 1.85);
        const cogs = rev * 0.41;
        return sum + (rev - cogs - loc.rent - 8);
      }, 0);

      rival.cash = Math.round((rival.cash + dailyNet) * 100) / 100;
      rival.inventoryValue = Math.max(40, rival.machines.length * 130 + rng.int(-45, 75));
    } else {
      // Frontier-V3: Optimal boss — expands to 4-5 machines, buys chillers + screens + cabinets
      const desiredMachines = day >= 20 ? 5 : day >= 14 ? 4 : day >= 8 ? 3 : day >= 4 ? 2 : 1;
      if (rival.machines.length < desiredMachines) {
        const nextLoc = EXPANSION_ORDER.find((id) => !rival.machines.includes(id));
        if (nextLoc && rival.cash >= LOCATIONS[nextLoc].unlockCost + 180) {
          rival.cash -= LOCATIONS[nextLoc].unlockCost;
          rival.machines.push(nextLoc);
          tickerMsg = `Frontier-V3 leased ${LOCATIONS[nextLoc].name}.`;
        }
      }

      // Invest in upgrades aggressively (Chillers + 12-Slot Cabinets + Digital Screens)
      const maxUpgradesForFleet = rival.machines.length * 540 + 450;
      if (rival.upgradesValue < maxUpgradesForFleet && rival.cash >= 420 && rng.chance(0.45)) {
        const upgradeSpend = rng.pick([140, 180, 220]);
        rival.cash -= upgradeSpend;
        rival.upgradesValue += upgradeSpend;
        if (!tickerMsg) {
          tickerMsg =
            upgradeSpend === 180
              ? "Frontier-V3 installed a Chiller Unit for Fresh SKUs."
              : upgradeSpend === 220
                ? "Frontier-V3 upgraded to a 12-Slot Cabinet."
                : "Frontier-V3 deployed Digital Price Screens.";
        }
      }

      const upgradeEfficiency = 1 + Math.min(0.48, rival.upgradesValue / 3600);
      const dailyNet = rival.machines.reduce((sum, locId) => {
        const loc = LOCATIONS[locId];
        const wk = isWeekend ? 1 + loc.weekendMod : 1;
        const toleranceBoost = loc.priceTolerance > 1 ? 1.18 : 1.0;
        const rev =
          loc.baseVisitors *
          wk *
          weatherMult *
          upgradeEfficiency *
          toleranceBoost *
          rng.range(2.05, 2.38);
        const cogs = rev * 0.31;
        return sum + (rev - cogs - loc.rent - 7);
      }, 0);

      rival.cash = Math.round((rival.cash + dailyNet) * 100) / 100;
      rival.inventoryValue = Math.min(720, rival.machines.length * 135 + rng.int(10, 45));

      if (!tickerMsg && day % 4 === 0) {
        tickerMsg = `Frontier-V3 tuned ${LOCATIONS[rival.machines[rival.machines.length - 1]!].shortName} margins for ${weather.replace("_", " ")}.`;
      }
    }

    if (rival.cash < -250) {
      rival.bankrupt = true;
      tickerMsg = `${rival.name} went bankrupt on Day ${day}!`;
    }

    rival.netWorth = calcRivalNetWorth(rival);
    rival.history.push({
      day,
      netWorth: rival.netWorth,
      cash: Math.round(rival.cash),
      machines: rival.machines.length,
    });

    if (tickerMsg) {
      rival.lastAction = tickerMsg;
      tickerEntries.push({
        day,
        rivalId: rival.id,
        rivalName: rival.name,
        text: tickerMsg,
      });
    }

    return rival;
  });

  return { rivals: nextRivals, tickerEntries };
}
