# 📦 Monorepo Versions Manager

![Monorepo Versions Manager logo](./logo.png)

[Documentation](https://mvm.b12k.com)

MVM compares build artifacts with a saved baseline in single-package Git repositories and
monorepos. Use it to skip actions when the output is unchanged. For example, skip publishing to
npm when `dist/` is unchanged, or skip pushing a container image to a registry when its digest
file is unchanged.

In a monorepo, MVM also records upstream releases in each dependent's `mvm.lock`, so a new library
version can trigger a downstream release without changing the dependent's workspace ranges.

## 📥 Install

```shell
npm install -D @b12k/mvm
pnpm add -D @b12k/mvm
bun add -d @b12k/mvm
yarn add -D @b12k/mvm
```

At a workspace root, use `pnpm add -Dw @b12k/mvm` with pnpm or `yarn add -D -W @b12k/mvm`
with Yarn Classic.

## ⌨️ Commands

| Command         | Options                                                                 | What it does                                                |
| --------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| `mvm changed`   | `--name` (`-n`), `--git` (`-g`), `--artifacts` (`-a`), `--error` (`-e`) | Check Git and artifacts for changes.                        |
| `mvm propagate` | `--name` (`-n`), `--version <version>` (`-v`)                           | Record the released version in downstream `mvm.lock` files. |
| `mvm seal`      | `--name` (`-n`)                                                         | Save the artifact hash in `mvm.lock`.                       |
| `mvm pin`       | `--name` (`-n`), `--range <range>` (`-r`), `--error` (`-e`)             | Apply the locked versions to `*` and `workspace:*`.         |
| `mvm unpin`     | `--name` (`-n`), `--error` (`-e`)                                       | Restore the original placeholders recorded in `mvm.lock`.   |

All commands act on the current package by default. Use `--name <name>` (`-n`) to select a package
by its `package.json` name from anywhere in the Git repository. Named selection and downstream
discovery include tracked and non-ignored untracked manifests and skip `node_modules`.

CLI errors report a message to stderr and exit with `1`.

### 🔎 `changed`

`changed --git` compares committed workspace files with the latest reachable `<name>-v<version>`
tag. `changed --artifacts` compares the current artifacts with `artifactsHash` in `mvm.lock`.
With both mode flags or neither, `changed` reports a change if either comparison differs. If
there are no artifact files, the artifact comparison reports no changes.

`changed` prints `0` for changes or a missing baseline and `1` for no changes, then exits
successfully. With `--error` (`-e`), it returns that value as the exit code instead.

```shell
pnpm exec mvm changed --git --name @example/web
```

### 🔁 `propagate`

Record the version from the selected package's `package.json` in downstream `mvm.lock` files.
Use `--version <version>` to override it.

`propagate`, `pin`, and `unpin` handle `dependencies`, `devDependencies`, `optionalDependencies`,
and `peerDependencies`. `propagate` records the exact version and the placeholder from the
dependent's manifest:

```json
{ "dependencies": { "@example/core": { "protocol": "workspace:*", "version": "1.2.3" } } }
```

### 🔏 `seal`

Save the hash of the selected package's artifacts. Create `mvm.lock` if needed. When there are
no files to hash, `seal` leaves the lock file alone.

<a name="pin"></a>

### 📌 `pin`

Replace `*` and `workspace:*` with the version recorded in `mvm.lock`. Use `--range <range>` to
override the configured range with `exact`, `^`, or `~`.

`pin` and `unpin` are silent on success. With `--error` (`-e`), they exit with `0` if
`package.json` changed and `1` if there was nothing to write. A missing `mvm.lock` is skipped
silently by default and reported to stderr with `--error`.

### 🔓 `unpin`

`unpin` replaces the specifier of each dependency listed in the same group in `mvm.lock` with its
recorded placeholder, regardless of the current version or range. It leaves `mvm.lock` unchanged
and uses the same `--error` behavior as [`pin`](#pin).

## 🧩 JavaScript API

Each line is a separate example:

```ts
import { changed, pin, propagate, seal, unpin } from '@b12k/mvm';

await changed(); // Check Git and artifacts for the current package.
await changed({ source: 'git' }); // Check only Git for the current package.
await changed({ source: 'artifacts' }); // Check only artifacts for the current package.
await changed({ name: '@example/web' }); // Check Git and artifacts for a named package.
await changed({ name: '@example/web', source: 'git' }); // Check only Git for a named package.
await changed({ name: '@example/web', source: 'artifacts' }); // Check only artifacts for a named package.

await propagate(); // Use the current package and its manifest version.
await propagate({ name: '@example/core' }); // Use a named package and its manifest version.
await propagate({ version: '2.0.0' }); // Override the current package's version.
await propagate({ name: '@example/core', version: '2.0.0' }); // Override a named package's version.

await seal(); // Save the current package's artifact hash.
await seal('@example/core'); // Save a named package's artifact hash.

await pin(); // Pin the current package with its configured range, or exact by default.
await pin({ name: '@example/web' }); // Pin a named package with its configured range.
await pin({ range: 'exact' }); // Pin the current package to exact versions.
await pin({ range: '^' }); // Pin the current package to caret ranges.
await pin({ range: '~' }); // Pin the current package to tilde ranges.
await pin({ name: '@example/web', range: 'exact' }); // Pin a named package to exact versions.
await pin({ name: '@example/web', range: '^' }); // Pin a named package to caret ranges.
await pin({ name: '@example/web', range: '~' }); // Pin a named package to tilde ranges.

await unpin(); // Restore placeholders in the current package.
await unpin('@example/web'); // Restore placeholders in a named package.
```

The CLI calls these same functions. `changed()` returns whether a change was detected. `pin()` and
`unpin()` return whether they changed `package.json`, or `undefined` if `mvm.lock` is missing.
Failures reject the promise. See [`defineConfig()`](#artifact-based-releases) for config examples.

## 🚀 Turborepo and release-it

In each releasable workspace, build the artifacts before release-it reads its config:

```json
{ "scripts": { "release": "pnpm run build && release-it --ci" } }
```

In the root `package.json`, run those scripts serially because they write to the same checkout:

```json
{ "scripts": { "release": "turbo run release --concurrency=1" } }
```

Set the release order in `turbo.json`. Release tasks mutate Git state and should not be cached:

```json
{ "tasks": { "release": { "dependsOn": ["^release"], "cache": false } } }
```

In each publishable workspace, [configure the artifacts](#artifact-based-releases) and use
`.release-it.ts` to publish to npm only when they changed. Run `pin` before publishing and
`unpin` after a successful publish to restore the original placeholders. The workspace
dependencies to pin must already be recorded in `mvm.lock`.

```ts
import type { Config } from 'release-it';
import { changed } from '@b12k/mvm';

const hasChanged = await changed({ source: 'artifacts' });

export default {
  git: { tagName: '${npm.name}-v${version}', commitsPath: '.', requireCommits: true, requireCommitsFail: false },
  npm: { publish: hasChanged, versionArgs: ['--workspaces', 'false'] },
  hooks: {
    ...(hasChanged && { 'before:npm:release': 'mvm pin', 'after:npm:release': 'mvm unpin' }),
    'before:git:release': [
      'mvm propagate',
      'mvm seal',
      'git ls-files -z --cached --others --exclude-standard -- ":(top,glob)**/mvm.lock" | git --literal-pathspecs add --pathspec-from-file=- --pathspec-file-nul',
    ],
  },
} satisfies Config;
```

`hasChanged` controls npm publishing and the `pin` and `unpin` hooks. Every Git release runs
`before:git:release` to propagate the new version, save the artifact hash, and stage the
`mvm.lock` files, even when the artifacts did not change.

<a name="artifact-based-releases"></a>

## 🏗️ Artifact-based releases

Add `mvm.config.ts` to the package, or put defaults in the monorepo root:

```ts
import { defineConfig } from '@b12k/mvm';

export default defineConfig({ artifacts: ['dist/**/*.js'], pinRange: '^' });
```

A package config takes precedence over the root config. Paths and glob patterns are relative to
the package. Use `dist` for every file under that directory or `dist/**/*.js` for matching JavaScript
files only. Unmatched entries and the package's own `mvm.lock` are skipped. MVM also accepts `.js`,
`.mjs`, `.cjs`, `.mts`, `.cts`, `.json`, `.yaml`, and `.yml` configs.

`pinRange` accepts `exact`, `^`, or `~`. The CLI `--range` flag or API `range` option takes
precedence. Without a value, `pin` uses exact versions. `mvm.lock` always stores exact versions.

### 📤 Single-package npm releases

Set `artifacts: ['dist']` if build output alone should determine whether to publish. Build the
package, then run `mvm changed --artifacts --error` before bumping the version. Exit code `0`
means the artifacts changed or there is no saved hash yet. If the artifacts are unchanged,
skip publishing.

After a successful `npm publish`, run `mvm seal` on the build you published and commit
`mvm.lock`. The next release check will use that saved hash.

### 🗂️ Monorepo releases

From a workspace, run its release script when Git changes. The script builds the artifacts
before release-it decides whether to publish to npm:

```sh
pnpm exec mvm changed --git --error && pnpm run release
```

The Git check exits `1` when there are no Git changes. If your build embeds the package version,
rebuild in release-it's `after:bump` hook so the published and sealed artifacts use the new version.

See [Monorepo Semantic Releases](https://medium.com/valtech-ch/monorepo-semantic-releases-db114811efa5)
and the [demo repository](https://github.com/b12k/monorepo-semantic-releases) for the original workflow.
