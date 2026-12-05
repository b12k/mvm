# JavaScript API

Import from `@b12k/mvm` to run the same operations as the [CLI](./cli.md) in a release script. The operations return promises; failures reject. `changed()` resolves to a **boolean**, unlike the CLI's printed `0` or `1`.

```ts
import { changed, seal } from '@b12k/mvm';

if (await changed({ name: '@example/web', source: 'artifacts' })) {
  // Run and await your publish step here. Seal only after it succeeds.
  await seal('@example/web');
}
```

| Call                              | Result                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `changed({ name?, source? }?)`    | `true` if changed. Use `'git'` or `'artifacts'` to select one comparison; omit `source` to check both. |
| `seal(name?)`                     | Saves the current artifact hash; resolves without a value.                                             |
| `propagate({ name?, version? }?)` | Records an upstream release in dependent locks; resolves without a value.                              |
| `pin({ name?, range? }?)`         | `true` if the manifest changed, `false` if it did not, `undefined` if the lock is missing.             |
| `unpin(name?)`                    | Restores recorded placeholders, with the same return values as `pin`.                                  |

All five default to the current package. `seal` and `unpin` take a **name string**; the others take an options object.

```ts
import { pin, propagate, unpin } from '@b12k/mvm';

await propagate({ name: '@example/core', version: '1.2.3' });
await pin({ name: '@example/web', range: '~' });
// The manifest now has "~1.2.3". Restore "workspace:*" after packaging.
await unpin('@example/web');
```

The module also exports `defineConfig()` and the `MvmConfig` type for [configuration](./configuration.md).
