import path from 'node:path';

import { checkHasArtifactChanges } from './artifacts';
import { checkHasGitChanges } from './git';
import { resolvePackage } from './package-json';

interface ChangedConfig {
  name?: string | undefined;
  source?: ChangeSource | undefined;
}

type ChangeSource = 'artifacts' | 'git';

async function changed({ name, source }: ChangedConfig = {}) {
  const { manifest, root } = await resolvePackage(name);
  const packageDir = path.dirname(manifest.manifestPath);
  if (source === 'artifacts') return checkHasArtifactChanges(packageDir, root);

  if (!manifest.name) throw new Error('Package name is missing from package.json.');
  const hasGitChanges = checkHasGitChanges({ name: manifest.name, packageDir, root });
  if (source === 'git') return hasGitChanges;

  const hasArtifactChanges = await checkHasArtifactChanges(packageDir, root);
  return hasGitChanges || hasArtifactChanges;
}

export { changed };
