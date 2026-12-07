import { FORTUNE_BAD, FORTUNE_COLORS, FORTUNE_GOOD } from "./content.js";
import { hashString } from "./random.js";

export interface Fortune {
  score: number;
  level: string;
  good: string;
  bad: string;
  luckyNumber: number;
  color: string;
}

function levelOf(score: number): string {
  if (score >= 90) return "大吉";
  if (score >= 75) return "中吉";
  if (score >= 60) return "小吉";
  if (score >= 40) return "平";
  if (score >= 20) return "小凶";
  return "大凶";
}

export function getFortune(seed: string): Fortune {
  const hash = hashString(seed);
  const score = hash % 101;
  return {
    score,
    level: levelOf(score),
    good: FORTUNE_GOOD[hash % FORTUNE_GOOD.length]!,
    bad: FORTUNE_BAD[(hash >>> 8) % FORTUNE_BAD.length]!,
    color: FORTUNE_COLORS[(hash >>> 16) % FORTUNE_COLORS.length]!,
    luckyNumber: (hash % 9) + 1,
  };
}
