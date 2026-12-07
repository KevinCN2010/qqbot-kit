# 插件包与清单

插件以 npm 包名作为唯一标识，也可以是本地文件或目录。运行时通过 `package.json` 找到入口和 `qqbot` 清单。

## 1. 包结构

推荐的插件包结构：

```text
@acme/qqbot-plugin-weather/
├─ package.json
├─ tsconfig.json
├─ src/
│  ├─ index.ts          # definePlugin 入口
│  ├─ weather.ts        # 业务逻辑
│  └─ types.ts
├─ test/
│  └─ plugin.test.ts
├─ dist/                # 构建产物，发布时包含
├─ README.md
└─ LICENSE
```

`src/index.ts` 必须默认导出或具名导出 `definePlugin` 对象。运行时同时兼容：

```ts
export default definePlugin({ ... });
```

```ts
export const plugin = definePlugin({ ... });
export default plugin;
```

如果模块本身就是一个带 `apply` 的对象，也可以直接导出：

```ts
export default {
  name: "@acme/plugin",
  apply(ctx) { /* ... */ },
};
```

但推荐使用 `definePlugin`，以获得类型提示。

## 2. package.json 必需字段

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
    "displayName": "天气查询",
    "description": "查询城市天气",
    "capabilities": ["commands", "storage", "network"],
    "sandbox": false,
    "network": []
  }
}
```

字段说明：

| 字段 | 必需 | 说明 |
|---|---|---|
| `name` | 是 | 插件标识，建议使用 scoped 包名 |
| `version` | 是 | semver 版本 |
| `type` | 建议 | `module`，与 ESM 构建一致 |
| `main` / `exports` | 是 | 运行时入口 |
| `types` | 建议 | TypeScript 类型入口 |
| `files` | 是 | 发布内容，至少包含 `dist` |
| `peerDependencies` | 建议 | 声明兼容的 `@qqbot-kit/core`，避免重复安装 |
| `qqbot` | 建议 | 插件清单 |

## 3. qqbot 清单字段

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `kind` | `"plugin"` | - | 标识这是一个插件包 |
| `scope` | `"app"` \| `"bot"` | `app` | 加载作用域 |
| `core` | semver range | 不校验 | 兼容的 core 版本 |
| `displayName` | string | 包名 | 日志和 `plugin list` 中的展示名 |
| `description` | string | - | 描述，文档用途 |
| `capabilities` | string[] | - | 能力声明，文档用途 |
| `sandbox` | boolean | `false` | 是否在沙箱子进程运行 |
| `network` | string[] | `[]` | 沙箱内允许访问的域名 |

### scope

- `app`：整个应用加载一次。适合注册中间件、跨 bot 服务、全局命令。
- `bot`：每个启用的 Bot 各加载一次，`ctx.bot` 指向当前 Bot。适合需要直接操作某个 Bot 的插件。

`scope` 只影响加载次数和 `ctx.bot` 是否存在，不改变命令注册表——命令注册表是全局的。

### core

启动时用 `semver.satisfies(coreVersion, range, { includePrerelease: true })` 校验。版本不匹配会直接阻止应用启动：

```text
插件 @acme/plugin 要求 @qqbot-kit/core ^0.1.0，当前版本 0.2.0
```

### displayName 与运行时名称

运行时名称按以下优先级确定：

1. `definePlugin({ name })`
2. `qqbot.displayName`
3. `package.json` 的 `name`

配置中的 `disabled` 可以匹配包名或运行时名称；`options` 会依次尝试运行时名称、包名、清单名称，后面的覆盖前面的。

## 4. 入口解析

### npm 包

运行时以机器人项目根目录为基准，通过 `createRequire(...).resolve()` 解析：

```text
require.resolve("@acme/qqbot-plugin-weather")
```

因此插件必须已经安装到项目的 `node_modules`，或在 pnpm workspace 中可解析。

### 本地目录

支持三种写法：

```json
{
  "plugins": [
    "./src/plugins/welcome.ts",
    "../my-plugin",
    "file:../my-plugin"
  ]
}
```

目录入口解析顺序：

1. `package.json` 的 `exports`（字符串形式）
2. `package.json` 的 `main`
3. `package.json` 的 `module`
4. 目录下的 `index.ts`

如果目录没有 `package.json`，直接找 `index.ts`。此时没有清单，`scope` 默认为 `app`，无法声明 `sandbox` 和 `network`。

### 本地单文件

```json
{
  "plugins": ["./src/plugins/welcome.ts"]
}
```

单文件插件没有 `package.json`，运行时名称取 `definePlugin({ name })`。沙箱对单文件插件也可用，但文件读取白名单只包含该文件所在目录。

## 5. 依赖与 peerDependencies

插件应把 `@qqbot-kit/core` 放在 `peerDependencies`，不要直接打包进 `dist`：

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

原因：

- 避免插件和宿主各自持有一份 core，导致 `instanceof`、单例、DI 容器不一致。
- 让宿主决定实际版本。
- 发布体积更小。

`zod` 可以作为普通依赖，也可以作为 peer dependency。当前模板把它放在 `dependencies`。

## 6. 构建配置

模板使用 `tsup`：

```json
{
  "scripts": {
    "build": "tsup src/index.ts --format esm --dts --clean",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  }
}
```

如果插件有多个入口：

```bash
tsup src/index.ts src/worker.ts --format esm --dts --clean
```

`tsconfig.json` 至少需要：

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

## 7. 命名建议

- 官方插件：`@qqbot-kit/plugin-*`
- 社区插件：`@your-scope/qqbot-plugin-*` 或 `qqbot-plugin-*`
- 本地实验：`./src/plugins/*.ts`
- 命令名避免与官方插件冲突：`admin-*`、`health`、`image`、`scheduler` 等已被占用。

命令重复注册会抛错：

```text
命令重复注册：hello
```

插件加载失败会阻止应用启动，日志会带上插件名和入口路径。

## 8. 最小清单示例

只注册一个命令、不需要沙箱：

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

需要沙箱和网络：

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

下一章：[生命周期](./lifecycle.md)。
