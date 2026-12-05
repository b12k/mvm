# Release one package

Suppose an npm package ships `dist/`. A README edit can create a new Git commit without changing a single shipped byte. Use `changed --artifacts` when the build output should decide whether to publish.

## Choose what counts as a release

In `mvm.config.ts`:

```ts
import { defineConfig } from '@b12k/mvm';

export default defineConfig({ artifacts: ['dist'] });
```

If you also ship files outside `dist/`, include them when changes to those files should trigger a release. For a container workflow, the artifact can instead be a file holding the image digest.

## Decide before bumping the version

Build first. Then read the result in a release script (POSIX shell):

```sh
set -eu
pnpm run build
result=$(pnpm exec mvm changed --artifacts)
if [ "$result" = 1 ]; then
  echo "No changed artifacts; skipping publish."
  exit 0
fi
```

The first build with matching files prints `0`. With no matching files at all, MVM prints `1`, even on the first run. An invalid config fails the command; `set -e` stops the script rather than treating the error as an unchanged build.

## Save what actually shipped

Continue the same script with your normal version bump. Once `package.json` contains the intended unpublished version, the final steps are:

```sh
# Rebuild here if the build embeds the new version.
npm publish
pnpm exec mvm seal
git add mvm.lock
```

Include the staged lock in your release commit. If `npm publish` fails, the script stops before `seal`: the baseline still describes the previous release. On the next run with identical output, the comparison prints `1` and the publish is skipped.
