export interface SeededRng {
  next(): number;
  range(min: number, max: number): number;
  int(min: number, max: number): number;
  chance(prob: number): boolean;
  pick<T>(items: readonly T[]): T;
  weightedPick<T>(items: readonly { item: T; weight: number }[]): T | null;
}

export function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): SeededRng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    range(min: number, max: number) {
      return min + next() * (max - min);
    },
    int(min: number, max: number) {
      return Math.floor(min + next() * (max - min + 1));
    },
    chance(prob: number) {
      return next() < prob;
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(next() * items.length)]!;
    },
    weightedPick<T>(items: readonly { item: T; weight: number }[]): T | null {
      let total = 0;
      for (const entry of items) {
        if (entry.weight > 0) total += entry.weight;
      }
      if (total <= 0) return null;
      let roll = next() * total;
      for (const entry of items) {
        if (entry.weight <= 0) continue;
        roll -= entry.weight;
        if (roll <= 0) return entry.item;
      }
      return items[items.length - 1]?.item ?? null;
    },
  };
}

export function createDayRng(seed: string, day: number, channel: string): SeededRng {
  return mulberry32(hashSeed(`${seed}::d${day}::${channel}`));
}
