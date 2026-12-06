export type TargetScope = "c2c" | "group" | "channel" | "dm";

export interface Target {
  scope: TargetScope;
  id: string;
}

const PREFIXES: Record<string, TargetScope> = {
  c2c: "c2c",
  user: "c2c",
  u: "c2c",
  group: "group",
  g: "group",
  channel: "channel",
  ch: "channel",
  dm: "dm",
  direct: "dm",
};

export function parseTarget(input: string): Target {
  const value = input.trim();
  const colon = value.indexOf(":");
  if (colon <= 0) {
    throw new Error(`目标格式无效：${input}。示例：c2c:<openid>、group:<group_openid>、channel:<channel_id>、dm:<guild_id>`);
  }
  const prefix = value.slice(0, colon).toLowerCase();
  const id = value.slice(colon + 1).trim();
  const scope = PREFIXES[prefix];
  if (!scope) {
    throw new Error(`未知目标类型：${prefix}。可用：c2c、group、channel、dm`);
  }
  if (!id) throw new Error(`目标 ID 不能为空：${input}`);
  return { scope, id };
}

export function formatTarget(target: Target): string {
  return `${target.scope}:${target.id}`;
}

export function targetLabel(scope: TargetScope): string {
  switch (scope) {
    case "c2c":
      return "单聊";
    case "group":
      return "群聊";
    case "channel":
      return "文字子频道";
    case "dm":
      return "频道私信";
  }
}
