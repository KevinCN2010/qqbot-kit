import { FULL_INTENTS } from "@tencent-connect/qqbot-nodejs/protocol";

export const INTENT_BITS = {
  GUILDS: 1 << 0,
  GUILD_MEMBERS: 1 << 1,
  GUILD_MESSAGES: 1 << 9,
  GUILD_MESSAGE_REACTIONS: 1 << 10,
  DIRECT_MESSAGE: 1 << 12,
  GROUP_AND_C2C_EVENT: 1 << 25,
  INTERACTION: 1 << 26,
  MESSAGE_AUDIT: 1 << 27,
  FORUM_EVENT: 1 << 28,
  AUDIO_ACTION: 1 << 29,
  PUBLIC_GUILD_MESSAGES: 1 << 30,
} as const;

export type IntentName = keyof typeof INTENT_BITS;

export const INTENT_NAMES = Object.keys(INTENT_BITS) as IntentName[];

export function resolveIntents(input?: string[] | number): number {
  if (input === undefined) return FULL_INTENTS;
  if (typeof input === "number") return input;
  let mask = 0;
  for (const name of input) {
    const normalized = name.trim().toUpperCase();
    if (!normalized) continue;
    if (normalized === "FULL") {
      mask |= FULL_INTENTS;
      continue;
    }
    const bit = INTENT_BITS[normalized as IntentName];
    if (bit === undefined) {
      throw new Error(`未知 intents：${name}。可用值：${INTENT_NAMES.join(", ")}`);
    }
    mask |= bit;
  }
  return mask;
}

export function describeIntents(mask: number): string[] {
  const names: string[] = [];
  for (const [name, bit] of Object.entries(INTENT_BITS)) {
    if ((mask & bit) !== 0) names.push(name);
  }
  return names;
}
