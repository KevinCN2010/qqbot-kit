export type Random = () => number;

export function pick<T>(items: readonly T[], random: Random = Math.random): T {
  if (items.length === 0) throw new Error("pick() requires at least one item");
  const index = Math.min(Math.floor(random() * items.length), items.length - 1);
  return items[index]!;
}

export function randomInt(min: number, max: number, random: Random = Math.random): number {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    throw new Error("randomInt() requires finite bounds");
  }
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  if (low > high) return low;
  const offset = Math.min(Math.floor(random() * (high - low + 1)), high - low);
  return low + offset;
}

/** FNV-1a 32-bit hash. Stable across processes. */
export function hashString(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function stableScore(input: string, max = 100): number {
  return hashString(input) % (max + 1);
}
