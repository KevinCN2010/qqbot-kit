# 构建与发布

插件以 npm 包发布，也可以作为本地目录使用。发布前要确保入口、类型、清单和文件列表正确。

## 1. 构建

模板使用 `tsup`：

```bash
pnpm build
```

等价于：

```bash
tsup src/index.ts --format esm --dts --clean
```

产物：

```text
dist/
├─ index.js
└─ index.d.ts
```

如果插件有多个入口：

```bash
tsup src/index.ts src/worker.ts --format esm --dts --clean
```

## 2. 检查发布内容

```bash
npm pack --dry-run
```

确认包含：

- `dist/`
- `package.json`
- `README.md`
- `LICENSE`

不应包含：

- `src/`（除非有意发布源码）
- `test/`
- `node_modules/`
- `.env`
- 密钥、日志、缓存

`files` 字段控制发布内容：

```json
{
  "files": ["dist", "README.md", "LICENSE"]
}
```

`package.json`、`README`、`LICENSE` 通常会自动包含。

## 3. 版本

遵循 semver：

| 变更 | 版本 |
|---|---|
| 修复 bug | patch |
| 新增向后兼容功能 | minor |
| 破坏性变更 | major |

`0.x` 阶段可以按 minor 发布破坏性变更，但要在 README 中说明。

同时更新：

- `package.json` 的 `version`
- `qqbot.core` 兼容范围（如有变化）
- `peerDependencies` 的 core 范围

## 4. 发布

```bash
pnpm build
npm pack --dry-run
npm publish --access public
```

scoped 包默认私有，必须加 `--access public`。

如果 npm 账号启用了 2FA：

```text
npm notice Please provide a one-time password
```

需要在交互终端输入 OTP。CI 中使用 granular access token 或 npm automation token。

## 5. 发布后验证

```bash
npm view @acme/qqbot-plugin-hello version
npm view @acme/qqbot-plugin-hello dist.tarball
```

在临时目录安装：

```bash
mkdir /tmp/plugin-check && cd /tmp/plugin-check
npm init -y
npm install @acme/qqbot-plugin-hello
node -e "import('@acme/qqbot-plugin-hello').then(m => console.log(m.default.name))"
```

## 6. 在机器人项目中安装

```bash
qqbot plugin add @acme/qqbot-plugin-hello --yes
qqbot plugin lock
qqbot plugin doctor
```

`plugin add` 会：

1. 检查 npm 上的包。
2. 写入 `qqbot.plugins.json`。
3. 安装依赖。
4. 更新 `qqbot.lock.json`。

## 7. 锁文件

`qqbot.lock.json` 记录：

```json
{
  "lockfileVersion": 1,
  "core": "<core-version>",
  "plugins": {
    "@acme/qqbot-plugin-hello": {
      "spec": "@acme/qqbot-plugin-hello@^1.0.0",
      "version": "1.0.0",
      "resolved": "https://registry.npmjs.org/...",
      "integrity": "sha512-...",
      "local": false
    }
  }
}
```

本地插件记录 `path` 和 `local: true`。

提交 `qqbot.lock.json`，确保部署时版本一致。

## 8. 本地插件

不发布也可以使用：

```bash
qqbot plugin link ../my-plugin
```

或手动：

```json
{
  "plugins": ["file:../my-plugin"]
}
```

本地插件的 `package.json` 仍需 `main` 指向构建产物。修改后重新 `pnpm build`。

## 9. 私有 registry

```bash
npm publish --registry https://npm.example.com
```

机器人项目安装时也需要配置 registry：

```bash
pnpm config set registry https://npm.example.com
```

或使用 `.npmrc`。

## 10. 发布检查清单

```text
[ ] pnpm build 通过
[ ] pnpm typecheck 通过
[ ] pnpm test 通过
[ ] npm pack --dry-run 内容正确
[ ] package.json files 包含 dist
[ ] main / types / exports 指向正确
[ ] peerDependencies 声明 core
[ ] qqbot.core 范围正确
[ ] README 包含安装和配置示例
[ ] 版本号已更新
[ ] 没有密钥、测试数据、缓存
[ ] npm publish --access public 成功
[ ] 临时项目安装验证通过
[ ] qqbot plugin add / lock / doctor 通过
```

## 11. 版本兼容

插件声明：

```json
{
  "peerDependencies": {
    "@qqbot-kit/core": "^0.1.0"
  },
  "qqbot": {
    "core": "^0.1.0"
  }
}
```

运行时只校验 `qqbot.core`。`peerDependencies` 由包管理器校验。

core 发布 0.2.0 时：

- 如果 API 兼容，插件可以把范围改为 `^0.1.0 || ^0.2.0`。
- 如果有破坏性变更，发布插件大版本。

## 12. 发布到 npm 的常见错误

| 错误 | 原因 |
|---|---|
| `E404` | 包名不存在或 registry 错误 |
| `E403` | 无权限、包名被占用、未登录 |
| `EOTP` | 需要 2FA 验证码 |
| `EPUBLISHCONFLICT` | 版本已存在，不能覆盖 |
| `ENEEDAUTH` | 未登录 npm |
| 发布后 `Cannot find module` | `files` 未包含 `dist` 或 `main` 路径错误 |

## 13. 自动化发布

GitHub Actions 示例：

```yaml
name: publish
on:
  release:
    types: [published]
jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          registry-url: https://registry.npmjs.org
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm test
      - run: npm publish --access public --provenance
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

使用 provenance 时，包必须是 public，且仓库信息完整。

## 14. 发布后更新

```bash
# 修改代码
pnpm build
pnpm test
npm version patch
npm publish --access public
```

在机器人项目：

```bash
qqbot plugin update
qqbot plugin lock
```

下一章：[最佳实践](./best-practices.md)。
