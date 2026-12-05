# Configuration

Place `mvm.config.ts` beside the package's `package.json`, or at the Git root as a fallback for packages without their own config. A package config **replaces** the root config; their fields are not merged.

```ts
import { defineConfig } from '@b12k/mvm';

export default defineConfig({ artifacts: ['dist/**/*.js', 'schema.json'], pinRange: '^' });
```

## `artifacts`

An array of file paths, directories, or glob patterns. Even in a shared root config, each path is relative to the **selected package**. `dist` includes the directory's files recursively; `dist/**/*.js` selects JavaScript files only. Paths must stay inside the package.

MVM hashes relative file names and contents, so renaming a file changes the hash. Overlapping patterns count a file once. Unmatched entries and the package's own `mvm.lock` are skipped. With no configured or matching files, the artifact check reports unchanged and `seal` does nothing.

## `pinRange`

Controls the specifier that `pin` writes to the manifest:

| Setting           | Manifest for locked version `1.2.3` |
| ----------------- | ----------------------------------- |
| `exact` (default) | `1.2.3`                             |
| `^`               | `^1.2.3`                            |
| `~`               | `~1.2.3`                            |

`pin --range` and the API's `range` option override this setting. The lock always stores the exact version.

## File formats

MVM accepts `mvm.config` with `.js`, `.ts`, `.mjs`, `.cjs`, `.mts`, `.cts`, `.json`, `.yaml`, or `.yml`. A JSON config needs no import:

```json
{ "artifacts": ["dist"], "pinRange": "exact" }
```
