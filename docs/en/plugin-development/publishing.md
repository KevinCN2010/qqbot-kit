# Build and Publish

Plugins are published as npm packages or used as local directories. Before publishing, verify the entry, types, manifest, and file list.

## 1. Build

```bash
pnpm build
```

Equivalent to:

```bash
tsup src/index.ts --format esm --dts --clean
```

Output:

```text
dist/
├─ index.js
└─ index.d.ts
```

Multiple entries:

```bash
tsup src/index.ts src/worker.ts --format esm --dts --clean
```

## 2. Inspect the package

```bash
npm pack --dry-run
```

Include:

- `dist/`
- `package.json`
- `README.md`
- `LICENSE`

Exclude:

- `src/` (unless intentional)
- `test/`
- `node_modules/`
- `.env`
- secrets, logs, caches

`files` controls the contents:

```json
{
  "files": ["dist", "README.md", "LICENSE"]
}
```

## 3. Versioning

Follow semver:

| Change | Version |
|---|---|
| Bug fix | patch |
| Backward-compatible feature | minor |
| Breaking change | major |

During `0.x`, breaking changes may go in a minor release; document them in the README.

Update:

- `package.json` `version`
- `qqbot.core` range if needed
- `peerDependencies` core range

## 4. Publish

```bash
pnpm build
npm pack --dry-run
npm publish --access public
```

Scoped packages default to private; `--access public` is required.

With 2FA:

```text
npm notice Please provide a one-time password
```

Use an interactive terminal, a granular access token, or an automation token in CI.

## 5. Verify

```bash
npm view @acme/qqbot-plugin-hello version
npm view @acme/qqbot-plugin-hello dist.tarball
```

Install in a temporary project:

```bash
mkdir /tmp/plugin-check && cd /tmp/plugin-check
npm init -y
npm install @acme/qqbot-plugin-hello
node -e "import('@acme/qqbot-plugin-hello').then(m => console.log(m.default.name))"
```

## 6. Install in a bot project

```bash
qqbot plugin add @acme/qqbot-plugin-hello --yes
qqbot plugin lock
qqbot plugin doctor
```

`plugin add` checks npm, writes `qqbot.plugins.json`, installs dependencies, and updates `qqbot.lock.json`.

## 7. Lockfile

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

Local plugins record `path` and `local: true`. Commit `qqbot.lock.json`.

## 8. Local plugins

```bash
qqbot plugin link ../my-plugin
```

Or manually:

```json
{
  "plugins": ["file:../my-plugin"]
}
```

The local `package.json` still needs a valid `main`. Rebuild after changes.

## 9. Private registry

```bash
npm publish --registry https://npm.example.com
```

Configure the bot project too:

```bash
pnpm config set registry https://npm.example.com
```

## 10. Checklist

```text
[ ] pnpm build passes
[ ] pnpm typecheck passes
[ ] pnpm test passes
[ ] npm pack --dry-run looks right
[ ] files includes dist
[ ] main / types / exports point to real files
[ ] peerDependencies declares core
[ ] qqbot.core range is correct
[ ] README has install and config examples
[ ] version bumped
[ ] no secrets, test data, or caches
[ ] npm publish --access public succeeded
[ ] temporary install works
[ ] qqbot plugin add / lock / doctor passes
```

## 11. Compatibility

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

The runtime checks `qqbot.core`; the package manager checks `peerDependencies`.

When core 0.2.0 ships:

- If compatible, widen to `^0.1.0 || ^0.2.0`.
- If breaking, release a plugin major.

## 12. Common npm errors

| Error | Cause |
|---|---|
| `E404` | Unknown package or wrong registry |
| `E403` | No permission, name taken, not logged in |
| `EOTP` | 2FA required |
| `EPUBLISHCONFLICT` | Version already exists |
| `ENEEDAUTH` | Not logged in |
| `Cannot find module` after install | `files` missing `dist` or wrong `main` |

## 13. Automation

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

## 14. Updating

```bash
pnpm build
pnpm test
npm version patch
npm publish --access public
```

In the bot project:

```bash
qqbot plugin update
qqbot plugin lock
```

Next: [Best practices](./best-practices.md).
