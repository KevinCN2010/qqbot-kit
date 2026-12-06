export interface Token<T> {
  readonly id: string | symbol;
  readonly __type?: T;
}

export type Factory<T> = (container: Container) => T | Promise<T>;
export type Lifetime = "singleton" | "transient" | "scoped";

interface Registration<T = unknown> {
  token: Token<T>;
  factory: Factory<T>;
  lifetime: Lifetime;
  instance?: T;
}

export function token<T>(id: string | symbol): Token<T> {
  return { id };
}

export class Container {
  private readonly registrations = new Map<string | symbol, Registration>();
  private readonly parent?: Container;
  private readonly scopedInstances = new Map<string | symbol, unknown>();

  constructor(parent?: Container) {
    this.parent = parent;
  }

  register<T>(token: Token<T>, factory: Factory<T>, lifetime: Lifetime = "singleton"): this {
    this.registrations.set(token.id, { token, factory, lifetime } as Registration);
    return this;
  }

  value<T>(token: Token<T>, value: T): this {
    this.registrations.set(token.id, {
      token,
      factory: () => value,
      lifetime: "singleton",
      instance: value,
    } as Registration);
    return this;
  }

  has(token: Token<unknown>): boolean {
    return this.registrations.has(token.id) || (this.parent?.has(token) ?? false);
  }

  async resolve<T>(token: Token<T>): Promise<T> {
    const registration = this.find(token);
    if (!registration) {
      throw new Error(`Service not registered: ${String(token.id)}`);
    }

    if (registration.lifetime === "singleton") {
      if (registration.instance === undefined) {
        registration.instance = await registration.factory(this);
      }
      return registration.instance as T;
    }

    if (registration.lifetime === "scoped") {
      if (this.scopedInstances.has(token.id)) {
        return this.scopedInstances.get(token.id) as T;
      }
      const instance = await registration.factory(this);
      this.scopedInstances.set(token.id, instance);
      return instance as T;
    }

    return (await registration.factory(this)) as T;
  }

  async resolveAll<T>(tokens: Array<Token<T>>): Promise<T[]> {
    return Promise.all(tokens.map((token) => this.resolve(token)));
  }

  createScope(): Container {
    return new Container(this);
  }

  private find(token: Token<unknown>): Registration | undefined {
    return this.registrations.get(token.id) ?? this.parent?.find(token);
  }
}

export const CORE_SERVICES = {
  app: token<unknown>("qqbot.app"),
  logger: token<unknown>("qqbot.logger"),
  config: token<unknown>("qqbot.config"),
  events: token<unknown>("qqbot.events"),
  commands: token<unknown>("qqbot.commands"),
  storage: token<unknown>("qqbot.storage"),
  container: token<unknown>("qqbot.container"),
} as const;
