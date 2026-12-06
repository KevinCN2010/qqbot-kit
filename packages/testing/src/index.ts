import type {
  Middleware,
  MiddlewareContext,
  QQBot,
  QQBotInboundMessage,
  ReplyTarget,
} from "@tencent-connect/qqbot-nodejs";
import {
  CommandRegistry,
  createCommandMiddleware,
  type CommandDefinition,
} from "@qqbot-kit/core";

export interface MockReply {
  target?: ReplyTarget;
  content: string;
}

export interface MockBotOptions {
  replies?: MockReply[];
}

export function createMockBot(options: MockBotOptions = {}): QQBot {
  const replies = options.replies ?? [];
  const record = (target: ReplyTarget | undefined, content: string) => {
    replies.push({ target, content });
    return { id: `mock-${replies.length}`, timestamp: new Date().toISOString() };
  };
  return {
    sendText: async (target: ReplyTarget, content: string) => record(target, content),
    sendChannelMessage: async (_channelId: string, content: string) => record(undefined, content),
    sendDmMessage: async (_guildId: string, content: string) => record(undefined, content),
    send: async () => record(undefined, ""),
    sendMarkdown: async (target: ReplyTarget, content: string) => record(target, content),
    recallMessage: async () => undefined,
    sendTyping: async () => ({}),
    acknowledgeInteraction: async () => undefined,
    openStream: () => ({
      update: async () => undefined,
      complete: async () => ({ id: "mock-stream", timestamp: new Date().toISOString() }),
      cancel: () => undefined,
    }),
    api: {
      get: async () => ({}),
      post: async () => ({}),
      put: async () => ({}),
      patch: async () => ({}),
      delete: async () => undefined,
      getToken: async () => "mock-token",
    },
  } as unknown as QQBot;
}

export function createMessage(overrides: Partial<QQBotInboundMessage> = {}): QQBotInboundMessage {
  const senderId = overrides.senderId ?? "user-1";
  const targetId = overrides.groupOpenid ?? senderId;
  return {
    rawEventType: "C2C_MESSAGE_CREATE",
    kind: "c2c",
    senderId,
    senderName: "Tester",
    author: { id: senderId, name: "Tester" },
    content: "hello",
    messageId: "msg-1",
    timestamp: new Date().toISOString(),
    replyTarget: { scope: "c2c", targetId, msgId: "msg-1" },
    raw: {} as never,
    ...overrides,
  };
}

export function createContext(bot: QQBot, message: QQBotInboundMessage): MiddlewareContext {
  return {
    bot,
    message,
    replyTarget: message.replyTarget,
    state: {},
    log: {
      debug: () => undefined,
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined,
    },
    stop: () => undefined,
    signal: new AbortController().signal,
    receivedAt: Date.now(),
    stopped: false,
    stopReason: undefined,
    abort: () => undefined,
    aborted: false,
  } as unknown as MiddlewareContext;
}

export interface RunCommandOptions {
  bot?: QQBot;
  message?: QQBotInboundMessage;
  prefixes?: string[];
  middlewares?: Middleware[];
}

export async function runCommand(
  registry: CommandRegistry,
  content: string,
  options: RunCommandOptions = {},
): Promise<{ replies: MockReply[]; context: MiddlewareContext }> {
  const replies: MockReply[] = [];
  const bot = options.bot ?? createMockBot({ replies });
  const message = options.message ?? createMessage({ content });
  const context = createContext(bot, message);
  const middleware = createCommandMiddleware(registry, {
    bot,
    logger: context.log,
    prefixes: options.prefixes ?? ["/"],
  });
  const chain = [...(options.middlewares ?? []), middleware];
  const run = async (index: number): Promise<void> => {
    const current = chain[index];
    if (!current) return;
    await current(context, () => run(index + 1));
  };
  await run(0);
  return { replies, context };
}

export function defineTestCommand(definition: CommandDefinition<any, any>): CommandDefinition<any, any> {
  return definition;
}

export type MockRoute = (params: {
  method: string;
  path: string;
  query: URLSearchParams;
  body?: unknown;
}) => unknown | Promise<unknown>;

export class MockApi {
  private readonly routes = new Map<string, MockRoute>();

  on(method: string, path: string, handler: MockRoute): this {
    this.routes.set(`${method.toUpperCase()} ${path}`, handler);
    return this;
  }

  async request(method: string, path: string, body?: unknown): Promise<unknown> {
    const url = new URL(path, "https://mock.local");
    const exact = this.routes.get(`${method.toUpperCase()} ${url.pathname}`);
    if (exact) return exact({ method: method.toUpperCase(), path: url.pathname, query: url.searchParams, body });
    for (const [key, handler] of this.routes) {
      const [routeMethod, routePath] = key.split(" ");
      if (routeMethod !== method.toUpperCase()) continue;
      const pattern = new RegExp(`^${routePath!.replace(/:[^/]+/g, "[^/]+")}$`);
      if (pattern.test(url.pathname)) {
        return handler({ method: method.toUpperCase(), path: url.pathname, query: url.searchParams, body });
      }
    }
    throw new Error(`MockApi 未匹配：${method} ${url.pathname}`);
  }
}

export function createEventFactory() {
  return {
    c2c: (content = "hello", senderId = "user-1") => createMessage({ content, senderId, kind: "c2c" }),
    group: (content = "hello", groupOpenid = "group-1", senderId = "member-1") =>
      createMessage({
        content,
        kind: "group",
        senderId,
        groupOpenid,
        replyTarget: { scope: "group", targetId: groupOpenid, msgId: "msg-1" },
        rawEventType: "GROUP_AT_MESSAGE_CREATE",
      }),
    guild: (content = "hello", channelId = "channel-1", guildId = "guild-1") =>
      createMessage({
        content,
        kind: "guild",
        channelId,
        guildId,
        replyTarget: { scope: "c2c", targetId: senderIdForGuild() },
        rawEventType: "AT_MESSAGE_CREATE",
      }),
  };
}

function senderIdForGuild(): string {
  return "user-1";
}
