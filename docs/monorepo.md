# Release dependent packages

`@example/web` depends on `@example/core`. Keep `workspace:*` for local development, but publish `web` with a version consumers can install. MVM records the version in **the dependent's** lock file.

## Start with two workspaces

In a pnpm workspace with `@b12k/mvm` installed at the root, use these two manifests:

```json title="packages/core/package.json"
{ "name": "@example/core", "version": "1.2.3" }
```

```json title="packages/web/package.json"
{ "name": "@example/web", "version": "1.0.0", "dependencies": { "@example/core": "workspace:*" } }
```

## Record the upstream release

After releasing `core`, run this from the root:

```sh
pnpm exec mvm propagate --name @example/core
```

`packages/web/package.json` still says `workspace:*`. The new `packages/web/mvm.lock` records:

```json
{ "dependencies": { "@example/core": { "protocol": "workspace:*", "version": "1.2.3" } } }
```

Commit the lock in the upstream release. The change is inside `packages/web`, so `mvm changed --git --name @example/web` can pick it up even if the application code didn't change.

## Prepare the dependent for publishing

```sh
pnpm exec mvm pin --name @example/web
# packages/web/package.json now depends on "@example/core": "1.2.3"

# Package or publish web here, while its manifest is pinned.

pnpm exec mvm unpin --name @example/web
# The manifest again depends on "@example/core": "workspace:*"
```

Only the manifest changes during this round trip. The lock keeps the exact version, including when you use `pin --range "^"` to publish a range. If publishing fails after `pin`, run `unpin` before resuming local development.

See [Turborepo and release-it](./turborepo.md) to automate the order of these steps.
