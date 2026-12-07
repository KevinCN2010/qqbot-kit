# Package and Manifest

A plugin is identified by its npm package name, but it can also be a local file or directory. The runtime reads `package.json` for the entry point and the `qqbot` manifest.

## 1. Package layout

```text
@acme/qqbot-plugin-weather/
├─ package.json
├─ tsconfig.json
├─ src/
│  ├─ index.ts          # definePlugin entry
│  ├─ weather.ts        # business logic
│  └─ types.ts
├─ test/
│  └─ plugin.test.ts
├─ dist/                # build output, published
├─ README.md
└─ LICENSE
```

`src/index.ts` must export a `definePlugin` object, either as default or named:

```ts
export default definePlugin({ ... });
```

```ts
export const plugin = definePlugin({ ... });
export default plugin;
```

A plain object with an `apply` function also works, but `definePlugin` gives type checking.

## 2. Required package.json fields

```json
{
  "name": "@acme/qqbot-plugin-weather",
  "version": "1.0.0",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "files": ["dist", "README.md", "LICENSE"],
  "peerDependencies": {
    "@qqbot-kit/core": "^0.1.0"
  },
  "devDependencies": {
    "@qqbot-kit/core": "^0.1.0",
    "@qqbot-kit/testing": "^0.1.0",
    "tsup": "^9.0.0",
    "typescript": "^6.0.3",
    "vitest": "^5.1.2",
    "zod": "^4.6.7"
  },
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "displayName": "Weather",
    "description": "Query city weather",
    "capabilities": ["commands", "storage", "network"],
    "sandbox": false,
    "network": []
  }
}
```

| Field | Required | Description |
|---|---|---|
| `name` | Yes | Plugin identifier; scoped names recommended |
| `version` | Yes | semver version |
| `type` | Recommended | `module` for ESM builds |
| `main` / `exports` | Yes | Runtime entry |
| `types` | Recommended | TypeScript entry |
| `files` | Yes | Published files, must include `dist` |
| `peerDependencies` | Recommended | Compatible `@qqbot-kit/core`, avoids duplicates |
| `qqbot` | Recommended | Plugin manifest |

## 3. qqbot manifest fields

| Field | Type | Default | Description |
|---|---|---|---|
| `kind` | `"plugin"` | - | Marks a plugin package |
| `scope` | `"app"` \| `"bot"` | `app` | Load scope |
| `core` | semver range | no check | Compatible core version |
| `displayName` | string | package name | Display name in logs and `plugin list` |
| `description` | string | - | Documentation |
| `capabilities` | string[] | - | Documentation |
| `sandbox` | boolean | `false` | Run in the sandbox child process |
| `network` | string[] | `[]` | Allowed sandbox hostnames |

### scope

- `app`: loaded once for the whole application. Use for middleware, cross-bot services, global commands.
- `bot`: loaded once per enabled bot; `ctx.bot` points to that bot.

`scope` changes load count and whether `ctx.bot` exists, not the command registry — the registry is global.

### core

Checked at startup with `semver.satisfies(coreVersion, range, { includePrerelease: true })`. A mismatch prevents startup:

```text
Plugin @acme/plugin requires @qqbot-kit/core ^0.1.0, current version 0.2.0
```

### displayName and runtime name

Runtime name priority:

1. `definePlugin({ name })`
2. `qqbot.displayName`
3. `package.json` `name`

`disabled` matches either the package name or the runtime name. `options` tries the runtime name, package name, and manifest name in order; later keys override earlier ones.

## 4. Entry resolution

### npm package

The runtime resolves from the bot project root:

```text
require.resolve("@acme/qqbot-plugin-weather")
```

The plugin must be installed in the project `node_modules` or resolvable in a pnpm workspace.

### Local directory

Three forms:

```json
{
  "plugins": [
    "./src/plugins/welcome.ts",
    "../my-plugin",
    "file:../my-plugin"
  ]
}
```

Directory entry resolution:

1. `package.json` `exports` (string form)
2. `package.json` `main`
3. `package.json` `module`
4. `index.ts` in the directory

Without `package.json`, the runtime looks for `index.ts`. There is no manifest, so `scope` defaults to `app` and `sandbox` / `network` cannot be declared.

### Local single file

```json
{
  "plugins": ["./src/plugins/welcome.ts"]
}
```

The runtime name comes from `definePlugin({ name })`. Sandbox works, but the read allowlist only includes the file's directory.

## 5. Dependencies and peerDependencies

Put `@qqbot-kit/core` in `peerDependencies`:

```json
{
  "peerDependencies": {
    "@qqbot-kit/core": "^0.1.0"
  },
  "devDependencies": {
    "@qqbot-kit/core": "^0.1.0"
  }
}
```

Reasons:

- Avoid two copies of core, which break `instanceof`, singletons, and DI.
- Let the host choose the version.
- Smaller packages.

`zod` can be a regular dependency. The template puts it in `dependencies`.

## 6. Build configuration

The template uses `tsup`:

```json
{
  "scripts": {
    "build": "tsup src/index.ts --format esm --dts --clean",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  }
}
```

Multiple entries:

```bash
tsup src/index.ts src/worker.ts --format esm --dts --clean
```

A minimal `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "declaration": true,
    "outDir": "dist",
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

## 7. Naming

- Official: `@qqbot-kit/plugin-*`
- Community: `@your-scope/qqbot-plugin-*` or `qqbot-plugin-*`
- Local experiments: `./src/plugins/*.ts`
- Avoid command names used by official plugins: `admin-*`, `health`, `image`, `scheduler`.

Duplicate command registration throws:

```text
Command already registered: hello
```

A plugin load failure prevents startup; the log includes the plugin name and entry path.

## 8. Minimal manifests

Command-only, no sandbox:

```json
{
  "name": "qqbot-plugin-ping",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/index.js",
  "files": ["dist"],
  "peerDependencies": {
    "@qqbot-kit/core": "^0.1.0"
  },
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "displayName": "Ping"
  }
}
```

Sandbox with network:

```json
{
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "sandbox": true,
    "network": ["api.example.com"]
  }
}
```

Next: [Lifecycle and dependencies](./lifecycle.md).
