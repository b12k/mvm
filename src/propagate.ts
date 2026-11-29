import path from 'node:path';

import { getRepoRootPath } from './git';
import { checkIsJsonObject } from './json';
import { getLockedDependencies, readLockFile, writeLockFile } from './lock-file';
import {
  checkIsDependencyProtocol,
  checkIsPackageVersion,
  DEPENDENCY_TYPES,
  findPackageManifest,
  listPackageManifests,
  readPackageJson,
} from './package-json';

interface PropagateConfig {
  name?: string | undefined;
  version?: string | undefined;
}

async function propagate({ name, version }: PropagateConfig = {}) {
  const packageDir = process.cwd();
  const manifests = await listPackageManifests(getRepoRootPath(packageDir));
  const selectedManifest =
    name === undefined ? readPackageJson(path.join(packageDir, 'package.json')) : findPackageManifest(manifests, name);
  const packageName = selectedManifest.name;
  const releaseVersion = version ?? selectedManifest.version;
  if (!packageName) throw new Error('Package name is missing from package.json.');
  if (!checkIsPackageVersion(releaseVersion)) throw new Error(`Expected an exact semantic version for ${packageName}.`);

  const updates = manifests.flatMap((manifest) => {
    if (manifest.manifestPath === selectedManifest.manifestPath) return [];
    const specifiers = DEPENDENCY_TYPES.map((type) => {
      const dependencies = manifest.packageJson[type];
      return { specifier: checkIsJsonObject(dependencies) ? dependencies[packageName] : undefined, type };
    });
    if (!specifiers.some(({ specifier }) => checkIsDependencyProtocol(specifier))) return [];

    const lockFilePath = path.join(path.dirname(manifest.manifestPath), 'mvm.lock');
    const { contents, lockFile = {} } = readLockFile(lockFilePath);
    for (const { specifier, type } of specifiers) {
      const group = getLockedDependencies(lockFile, type, lockFilePath);
      if (checkIsDependencyProtocol(specifier)) {
        lockFile[type] = { ...group, [packageName]: { protocol: specifier, version: releaseVersion } };
      }
    }
    return [{ contents, lockFile, lockFilePath }];
  });

  for (const { contents, lockFile, lockFilePath } of updates) {
    writeLockFile(lockFilePath, contents, lockFile);
  }
}

export { propagate };
