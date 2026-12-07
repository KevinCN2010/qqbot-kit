import { defineCommand, definePlugin, type CommandContext } from "@qqbot-kit/core";
import { z } from "zod";
import {
  EIGHT_BALL_ANSWERS,
  JOKES,
  QUOTES,
  RATE_COMMENTS,
  SHIP_COMMENTS,
  TRIVIA,
} from "./content.js";
import { getFortune } from "./fortune.js";
import { evaluateGuess, type GuessState } from "./guess.js";
import { pick, randomInt, stableScore } from "./random.js";
import { judgeRps, parseRpsHand, RPS_LABELS } from "./rps.js";
import { isDestinedPair } from "./ship.js";

const GUESS_TTL_MS = 10 * 60 * 1000;

function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
}

function commentFor(score: number, table: readonly { min: number; text: string }[]): string {
  return table.find((item) => score >= item.min)?.text ?? table[table.length - 1]!.text;
}

function choicesFrom(args: string[]): string[] {
  return args
    .flatMap((part) => part.split(/[&×|，,]/))
    .map((part) => part.trim())
    .filter(Boolean);
}

function guessKey(context: CommandContext): string {
  return `guess:${context.message.senderId}:${context.replyTarget?.targetId ?? "unknown"}`;
}

const MENU = `娱乐工具箱：
/fun  本菜单
/dice [面数]  掷骰子
/coin  抛硬币
/choose 选项1 选项2 ...  随机选择
/roll [最小] [最大]  随机整数
/rps 石头|剪刀|布  猜拳
/8ball <问题>  魔法 8 号球
/fortune  今日运势
/rate <内容>  评分
/ship 名字1 名字2  配对指数
/joke  冷笑话
/quote  随机语录
/trivia  冷知识
/guess [数字|stop]  猜数字`;

export default definePlugin({
  name: "@qqbot-kit/plugin-fun",
  apply(ctx) {
    ctx.commands.register(
      defineCommand({
        name: ["fun", "娱乐"],
        description: "娱乐工具箱",
        cooldown: 3000,
        run: () => MENU,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "dice",
        description: "掷骰子",
        usage: "[面数]",
        cooldown: 1000,
        args: z.object({
          sides: z.coerce.number().int().min(2).max(100).optional(),
        }),
        run: (c) => {
          const sides = c.args.sides ?? 6;
          return `你掷出了 ${randomInt(1, sides)}（1-${sides}）`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "coin",
        description: "抛硬币",
        cooldown: 1000,
        run: () => `硬币结果：${pick(["正面", "反面"])}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "choose",
        description: "随机选择一个选项",
        usage: "选项1 选项2 ...",
        cooldown: 1000,
        run: (c) => {
          const options = choicesFrom(c.args);
          if (options.length < 2) {
            return "用法：/choose 选项1 选项2 ...（也可以用 | 或 ，分隔）";
          }
          return `我选：${pick(options)}`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "roll",
        description: "随机整数",
        usage: "[最小] [最大]",
        cooldown: 1000,
        args: z.object({
          min: z.coerce.number().int().optional(),
          max: z.coerce.number().int().optional(),
        }),
        run: (c) => {
          const min = c.args.min ?? 1;
          const max = c.args.max ?? 100;
          if (min > max) return "最小值不能大于最大值。";
          return `随机数：${randomInt(min, max)}（${min}-${max}）`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "rps",
        description: "石头剪刀布",
        usage: "石头|剪刀|布",
        cooldown: 1000,
        args: z.object({ hand: z.string().min(1) }),
        run: (c) => {
          const player = parseRpsHand(c.args.hand);
          if (!player) return "用法：/rps 石头|剪刀|布";
          const computer = pick(["rock", "scissors", "paper"] as const);
          const result = judgeRps(player, computer);
          const label = result === "win" ? "你赢了" : result === "lose" ? "你输了" : "平局";
          return `你出${RPS_LABELS[player]}，我出${RPS_LABELS[computer]}，${label}。`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "8ball",
        description: "魔法 8 号球",
        usage: "<问题>",
        cooldown: 1500,
        run: (c) => {
          const question = c.args.join(" ").trim();
          if (!question) return "用法：/8ball <问题>";
          return `问题：${question}\n答案：${pick(EIGHT_BALL_ANSWERS)}`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "fortune",
        description: "今日运势",
        cooldown: 3000,
        run: (c) => {
          const fortune = getFortune(`${c.message.senderId}:${today()}`);
          return [
            `今日运势：${fortune.level}（${fortune.score}/100）`,
            `宜：${fortune.good}`,
            `忌：${fortune.bad}`,
            `幸运数字：${fortune.luckyNumber}`,
            `幸运颜色：${fortune.color}`,
          ].join("\n");
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "rate",
        description: "给内容打分",
        usage: "<内容>",
        cooldown: 1500,
        run: (c) => {
          const content = c.args.join(" ").trim();
          if (!content) return "用法：/rate <内容>";
          const score = stableScore(content);
          return `给「${content}」打分：${score}/100\n${commentFor(score, RATE_COMMENTS)}`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "ship",
        description: "配对指数",
        usage: "名字1 名字2",
        cooldown: 1500,
        run: (c) => {
          const names = choicesFrom(c.args);
          if (names.length < 2) return "用法：/ship 名字1 名字2";
          const left = names[0]!;
          const right = names[1]!;
          if (isDestinedPair(left, right)) {
            return `${left} × ${right} 的配对指数：100%\n锁死，祝 99！`;
          }
          const score = stableScore(`${left}+${right}`);
          return `${left} × ${right} 的配对指数：${score}%\n${commentFor(score, SHIP_COMMENTS)}`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "joke",
        description: "随机冷笑话",
        cooldown: 2000,
        run: () => `冷笑话：${pick(JOKES)}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "quote",
        description: "随机语录",
        cooldown: 2000,
        run: () => {
          const quote = pick(QUOTES);
          return `「${quote.text}」\n— ${quote.author}`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "trivia",
        description: "随机冷知识",
        cooldown: 2000,
        run: () => `冷知识：${pick(TRIVIA)}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "guess",
        description: "猜数字游戏",
        usage: "[数字|stop]",
        cooldown: 500,
        run: async (c) => {
          const key = guessKey(c);
          const input = c.args[0]?.toLowerCase();

          if (!input) {
            const state: GuessState = {
              target: randomInt(1, 100),
              attempts: 0,
              createdAt: Date.now(),
            };
            await ctx.storage.set(key, state, GUESS_TTL_MS);
            return "我想了一个 1-100 的数字。发送 /guess <数字> 来猜，/guess stop 结束。";
          }

          if (input === "stop" || input === "结束" || input === "放弃") {
            const existed = await ctx.storage.delete(key);
            return existed ? "本局已结束。" : "当前没有进行中的猜数字游戏。";
          }

          const guess = Number(input);
          if (!Number.isInteger(guess) || guess < 1 || guess > 100) {
            return "请输入 1-100 的整数。";
          }

          const state = await ctx.storage.get<GuessState>(key);
          if (!state) {
            return "当前没有进行中的游戏。发送 /guess 开始一局。";
          }

          const attempts = state.attempts + 1;
          const result = evaluateGuess(state.target, guess);
          if (result === "correct") {
            await ctx.storage.delete(key);
            return `猜对了！答案就是 ${state.target}，你用了 ${attempts} 次。`;
          }

          await ctx.storage.set(key, { ...state, attempts }, GUESS_TTL_MS);
          return result === "low"
            ? `小了，再试试。已猜 ${attempts} 次。`
            : `大了，再试试。已猜 ${attempts} 次。`;
        },
      }),
    );
  },
});
