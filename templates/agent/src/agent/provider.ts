export interface AgentProvider {
  /**
   * 返回一个逐块输出完整回复的异步生成器。
   * 接入真实 LLM 时，把这里替换成你的 provider。
   */
  stream(input: string): AsyncGenerator<string>;
}

export const echoProvider: AgentProvider = {
  async *stream(input) {
    const reply = `收到：${input}\n\n这是一个示例回复。请把 src/agent/provider.ts 替换成你的 LLM 适配器。`;
    for (let i = 0; i < reply.length; i += 8) {
      await new Promise((resolve) => setTimeout(resolve, 120));
      yield reply.slice(0, i + 8);
    }
  },
};
