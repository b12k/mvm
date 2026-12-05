# Turborepo and release-it

This recipe automates the [`core` → `web` example](./monorepo.md). It releases a workspace when there are commits in its directory since its release tag. That includes a new upstream version recorded in `web/mvm.lock`, even if `web/dist` is byte-for-byte identical.

## Set up the workspace

Start with the two package manifests from the example, a working `build` script in each package, and a private root package with a pinned `packageManager`. Install the tools at the root:

```sh
pnpm add -Dw @b12k/mvm turbo release-it
```

```text
pnpm-workspace.yaml
turbo.json
release.config.ts
mvm.config.json
packages/
  core/package.json
  web/package.json
```

```yaml title="pnpm-workspace.yaml"
packages:
  - packages/*
```

```json title="turbo.json"
{
  "tasks": {
    "release": {
      "dependsOn": ["^release"],
      "cache": false,
      "passThroughEnv": ["NODE_AUTH_TOKEN", "NPM_TOKEN", "SSH_AUTH_SOCK"]
    }
  }
}
```

```json title="mvm.config.json"
{ "artifacts": ["dist"] }
```

Add this `release` script to **each publishable package** alongside its existing `build` script:

```json
{ "release": "pnpm run build && release-it patch --ci --config ../../release.config.ts" }
```

## Pin for npm, restore for Git

Use this shared release-it config. The hooks run from the package being released. The lock-staging command uses a POSIX shell and stages only `mvm.lock` files, including newly created downstream locks.

```ts title="release.config.ts"
import type { Config } from 'release-it';

export default {
  git: { tagName: '${npm.name}-v${version}', commitsPath: '.', requireCommits: true, requireCommitsFail: false },
  npm: { versionArgs: ['--workspaces', 'false'] },
  hooks: {
    'before:npm:release': 'mvm pin',
    'after:npm:release': 'mvm unpin',
    'before:git:release': [
      'mvm propagate',
      'mvm seal',
      'git ls-files -z --cached --others --exclude-standard -- ":(top,glob)**/mvm.lock" | git --literal-pathspecs add --pathspec-from-file=- --pathspec-file-nul',
    ],
  },
} satisfies Config;
```

If your build embeds the package version, add `'after:bump': 'pnpm run build'` to `hooks`. If npm publishing fails while a package is pinned, run `mvm unpin` in that workspace before retrying.

## Run from the root

Use a clean checkout with release tags, Git push access and credentials for your npm registry. Use your own publishable package names in place of `@example/*`.

```sh
pnpm exec turbo run release --concurrency=1
```

`^release` orders dependencies before dependents. Serial execution also keeps unrelated releases from writing to the same Git checkout simultaneously. On a `core` release, its new version is committed in `web/mvm.lock`. When `web` runs, it pins that version for npm, then restores `workspace:*` for its Git commit.

For an independent package whose release should depend **only** on its build output, use the [artifact-based recipe](./single-package.md) instead. An artifact-only check on `web/dist` would miss a dependency-only release.

For the original workflow, see [Monorepo Semantic Releases](https://medium.com/valtech-ch/monorepo-semantic-releases-db114811efa5) and the [demo repository](https://github.com/b12k/monorepo-semantic-releases).
