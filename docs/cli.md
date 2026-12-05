# CLI

Run commands from the directory containing the selected `package.json`, or pass `--name` (`-n`) with its package name from anywhere in the Git repository. Named discovery includes tracked and non-ignored untracked manifests and skips `node_modules`.

## `changed`

```sh
pnpm exec mvm changed --git --name @example/web
pnpm exec mvm changed --artifacts
```

`--git` (`-g`) compares committed files in the package with the highest reachable stable `<name>-v<version>` tag. For `@example/web` that could be `@example/web-v1.0.0`. No matching tag counts as changed. Uncommitted edits are outside this comparison. In CI, fetch the tags and history you need.

`--artifacts` (`-a`) compares configured files on disk with the saved hash. With both flags or neither, either comparison can report a change. The command writes no files.

| Result            | Default: stdout / exit     | With `--error` (`-e`): exit |
| ----------------- | -------------------------- | --------------------------- |
| Changed           | `0` / `0`                  | `0`                         |
| Unchanged         | `1` / `0`                  | `1`                         |
| Operational error | diagnostic on stderr / `1` | `1`                         |

Use the default form if your script needs to distinguish an unchanged result from a failure.

## `seal`

```sh
pnpm exec mvm seal -n @example/web
```

Writes the current `artifactsHash` to the selected package's `mvm.lock`, preserving dependency records. With no artifact files, it leaves the lock alone.

## `propagate`

```sh
pnpm exec mvm propagate -n @example/core --version 1.2.3
```

Writes the version and original placeholder into each matching dependent's `mvm.lock`. `--version` (`-v`) overrides the version in the selected manifest and must be an exact semantic version. Only `*` and `workspace:*` qualify, in `dependencies`, `devDependencies`, `optionalDependencies`, or `peerDependencies`.

## `pin` and `unpin`

```sh
pnpm exec mvm pin -n @example/web --range "^"
pnpm exec mvm unpin -n @example/web
```

`pin` rewrites locked placeholders in the selected `package.json`. `--range` (`-r`) accepts `exact`, `^`, or `~`. `unpin` restores the recorded placeholder for a dependency still present in the same group, even if its current specifier was edited. Neither command updates the lock.

Both are silent on success and skip a missing lock by default. With `--error` (`-e`), they exit `0` if they rewrote the manifest or `1` if nothing changed; a missing lock also produces a message on stderr.
