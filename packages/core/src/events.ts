export type EventHandler<T = unknown> = (payload: T) => void | Promise<void>;

export class EventBus<Events extends object = Record<string, unknown>> {
  private readonly handlers = new Map<keyof Events, Set<EventHandler<unknown>>>();

  on<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as EventHandler<unknown>);
    return () => this.off(event, handler);
  }

  once<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): () => void {
    const off = this.on(event, async (payload) => {
      off();
      await handler(payload);
    });
    return off;
  }

  off<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): void {
    this.handlers.get(event)?.delete(handler as EventHandler<unknown>);
  }

  async emit<K extends keyof Events>(event: K, payload: Events[K]): Promise<void> {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        await handler(payload);
      } catch (error) {
        // Avoid recursive error events; report to stderr.
        process.stderr.write(`[qqbot-kit] event handler failed for ${String(event)}: ${String(error)}\n`);
      }
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}
