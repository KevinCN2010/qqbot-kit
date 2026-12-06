# Dependency Injection and Services

Plugins can share services through the DI container. Typical cases: a database connection, a weather client, or shared configuration.

## 1. Container basics

```ts
import { Container, token } from "@qqbot-kit/core";

interface Clock { now(): number; }

const ClockToken = token<Clock>("clock");
const container = new Container();

container.register(ClockToken, () => ({ now: () => Date.now() }), "singleton");
const clock = await container.resolve(ClockToken);
```

| Lifetime | Behavior |
|---|---|
| `singleton` | One instance per container |
| `transient` | New instance per resolve |
| `scoped` | One instance per scope |

## 2. Core services

```ts
const CORE_SERVICES = {
  app: token("qqbot.app"),
  logger: token("qqbot.logger"),
  config: token("qqbot.config"),
  events: token("qqbot.events"),
  commands: token("qqbot.commands"),
  storage: token("qqbot.storage"),
  container: token("qqbot.container"),
};
```

String names also work:

```ts
const logger = await ctx.resolve("logger");
```

## 3. Providing a service

```ts
import { definePlugin } from "@qqbot-kit/core";

export interface WeatherService {
  query(city: string): Promise<{ city: string; temp: number }>;
}

export default definePlugin({
  name: "@acme/plugin-weather-service",
  provide: ["weather-service"],
  apply(ctx) {
    const cache = new Map<string, { temp: number; at: number }>();

    ctx.provide("weather-service", {
      async query(city: string) {
        const cached = cache.get(city);
        if (cached && Date.now() - cached.at < 60_000) {
          return { city, temp: cached.temp };
        }
        const response = await fetch(`https://api.example.com/weather?city=${encodeURIComponent(city)}`);
        const data = (await response.json()) as { temp: number };
        cache.set(city, { temp: data.temp, at: Date.now() });
        return { city, temp: data.temp };
      },
    } satisfies WeatherService);
  },
});
```

## 4. Consuming a service

```ts
import { definePlugin } from "@qqbot-kit/core";
import type { WeatherService } from "@acme/plugin-weather-service";

export default definePlugin({
  name: "@acme/plugin-weather-command",
  inject: ["weather-service"],
  dependencies: ["@acme/plugin-weather-service"],
  async apply(ctx) {
    const weather = await ctx.resolve<WeatherService>("weather-service");

    ctx.commands.register({
      name: "weather",
      async run(c) {
        const city = String(c.args[0] ?? "Beijing");
        const result = await weather.query(city);
        await c.reply(`${result.city}: ${result.temp}°C`);
      },
    });
  },
});
```

## 5. inject timing

`inject` is checked before `apply`:

```ts
for (const service of plugin.definition.inject ?? []) {
  if (!this.options.container.has(token(service))) {
    throw new Error(`Plugin ${plugin.name} requires service: ${service}`);
  }
}
```

The provider must apply and call `provide` first. Ordering uses the `provide` declaration.

If the provider forgets `provide`, the consumer fails with "service not registered".

## 6. dependencies vs inject

| Field | Purpose | Matches | Missing behavior |
|---|---|---|---|
| `dependencies` | Plugin ordering | Plugin name | Ignored |
| `provide` | Declare a service | Service name | - |
| `inject` | Require a service | Service name | Throws |

Use `dependencies` when a plugin must load first but you do not consume its services directly.

## 7. Circular dependencies

```ts
// A
provide: ["a"],
inject: ["b"],

// B
provide: ["b"],
inject: ["a"],
```

Startup fails:

```text
Plugin dependency cycle: @acme/plugin-a
```

Break the cycle or move shared state into a third plugin.

## 8. Scope and containers

- app plugins use the root container.
- bot plugins use a child container.
- Children resolve root services.
- The root cannot resolve child services.

```ts
// app provider
ctx.provide("global-service", value);

// bot consumer: works
await ctx.resolve("global-service");

// bot provider
ctx.provide("bot-service", value);

// app consumer: fails
```

Keep cross-scope services in app scope.

## 9. Cleanup

The provider owns cleanup:

```ts
apply(ctx) {
  const connection = createConnection();
  ctx.provide("db", connection);
  ctx.effect(() => connection.close());
}
```

Consumers must not close provider resources.

## 10. Command container

`CommandContext.services` is the bot child container:

```ts
ctx.commands.register({
  name: "db",
  async run(c) {
    const db = await c.services?.resolve<Database>(token("db"));
  },
});
```

Export both the token and a string constant from the provider package:

```ts
export const DB_SERVICE = "acme.db";
export const DB_TOKEN = token<Database>(DB_SERVICE);
```

`ctx.resolve` currently accepts a string name; `Container.resolve` accepts a token.

## 11. Sandbox limits

Sandbox plugins:

- cannot `inject` (load fails).
- cannot `provide` / `resolve` (throws).
- cannot access `ctx.container`.

Use a non-sandbox plugin or communicate over HTTP/storage.

## 12. Complete example: shared HTTP client

```ts
// @acme/plugin-http
import { definePlugin } from "@qqbot-kit/core";

export interface HttpClient {
  get<T>(url: string): Promise<T>;
}

export const HTTP_SERVICE = "acme.http";

export default definePlugin({
  name: "@acme/plugin-http",
  provide: [HTTP_SERVICE],
  apply(ctx) {
    const client: HttpClient = {
      async get<T>(url: string): Promise<T> {
        const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as T;
      },
    };
    ctx.provide(HTTP_SERVICE, client);
  },
});
```

```ts
// @acme/plugin-weather
import { definePlugin } from "@qqbot-kit/core";
import { HTTP_SERVICE, type HttpClient } from "@acme/plugin-http";

export default definePlugin({
  name: "@acme/plugin-weather",
  inject: [HTTP_SERVICE],
  async apply(ctx) {
    const http = await ctx.resolve<HttpClient>(HTTP_SERVICE);
    ctx.commands.register({
      name: "weather",
      async run(c) {
        const data = await http.get<{ temp: number }>("https://api.example.com/weather");
        await c.reply(`${data.temp}°C`);
      },
    });
  },
});
```

Next: [Messages and media](./messaging.md).
