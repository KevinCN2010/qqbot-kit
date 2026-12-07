# 发布 core 0.1.4（hotfix）

## 内容

- 修复 npm 插件包使用 `exports` 且未导出 `./package.json` 时无法解析入口的问题。
- 修复沙箱模块黑名单可被裸标识符（`import "http"`、`require("child_process")`）绕过的问题；同时拦截 `process.getBuiltinModule`，并收紧 `@qqbot-kit/*` 框架白名单。

## 发布

```bash
node scripts/publish.mjs
```

脚本会跳过已发布的 0.1.3 包，只发布 core 0.1.4。

---

# 发布 0.1.3

## 前置

- npm 账号已登录，且拥有 `@qqbot-kit` 组织。
- 已执行 `pnpm install && pnpm build && pnpm test`。

## 方式一：交互式终端（推荐）

```bash
node scripts/publish.mjs
```

脚本按依赖顺序发布：

1. `@qqbot-kit/core`
2. `@qqbot-kit/testing`
3. `@qqbot-kit/plugin-admin`
4. `@qqbot-kit/plugin-health`
5. `@qqbot-kit/plugin-scheduler`
6. `@qqbot-kit/plugin-bing-image`
7. `@qqbot-kit/plugin-fun`（0.1.0，新增）
8. `@qqbot-kit/plugin-lab`（0.1.0，新增）
9. `@qqbot-kit/plugin-lab-sandbox`（0.1.0，新增）
10. `@qqbot-kit/cli`
11. `create-qqbot-kit`

如果 npm 要求 OTP，脚本会在终端中交互式询问。

## 方式二：传入 OTP

```bash
node scripts/publish.mjs --otp=123456
```

OTP 有效期很短，建议在交互式终端执行方式一。

## 方式三：手动逐包

```bash
pnpm --filter @qqbot-kit/core publish --access public --no-git-checks
pnpm --filter @qqbot-kit/testing publish --access public --no-git-checks
pnpm --filter @qqbot-kit/plugin-admin publish --access public --no-git-checks
pnpm --filter @qqbot-kit/plugin-health publish --access public --no-git-checks
pnpm --filter @qqbot-kit/plugin-scheduler publish --access public --no-git-checks
pnpm --filter @qqbot-kit/cli publish --access public --no-git-checks
pnpm --filter create-qqbot-kit publish --access public --no-git-checks
```

## 发布后验证

```bash
npm view @qqbot-kit/cli version
npm view @qqbot-kit/core version
pnpm dlx @qqbot-kit/cli --version
pnpm create qqbot-kit demo-bot --no-install --no-git
```
