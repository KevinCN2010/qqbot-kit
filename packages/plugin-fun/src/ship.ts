const DESTINED_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["lyl", "lty"],
  ["liyilei", "luotianyan"],
  ["李毅磊", "罗天燕"],
  ["燕随", "燕子"],
];

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "");
}

export function isDestinedPair(left: string, right: string): boolean {
  const a = normalizeName(left);
  const b = normalizeName(right);
  return DESTINED_PAIRS.some(
    ([first, second]) => (a === first && b === second) || (a === second && b === first),
  );
}
