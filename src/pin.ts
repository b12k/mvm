import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { PinRange } from './config';

import { checkIsPinRange, loadPackageConfig } from './config';
import { checkIsJsonObject, parseJsonObject } from './json';
import { getLockedDependencies, getLockedDependency, readLockFile } from './lock-file';
import { checkIsDependencyProtocol, checkIsPackageVersion, DEPENDENCY_TYPES, resolvePackage } from './package-json';

type MapDependencySpecifier = (specifier: string, entry: unknown, name: string) => string;

interface PinConfig {
  name?: string | undefined;
  range?: PinRange | undefined;
}

function formatPackageJson(packageJson: Record<string, unknown>, contents: string) {
  const indent = /^[ \t]+(?=")/mu.exec(contents)?.[0] ?? (contents.includes('\n') ? 2 : undefined);
  const bom = contents.startsWith('\uFEFF') ? '\uFEFF' : '';
  const trailingNewline = contents.endsWith('\n') ? '\n' : '';
  const formatted = `${bom}${JSON.stringify(packageJson, undefined, indent)}${trailingNewline}`;
  return contents.includes('\r\n') ? formatted.replaceAll('\n', '\r\n') : formatted;
}

async function readPackageLock(name?: string) {
  const { manifest, root } = await resolvePackage(name);
  const packageDir = path.dirname(manifest.manifestPath);
  const lockFilePath = path.join(packageDir, 'mvm.lock');
  const { hasLockFile, lockFile } = readLockFile(lockFilePath);
  return { hasLockFile, lockFile, lockFilePath, packageDir, root };
}

function rewriteDependencySpecifiers(
  packageDir: string,
  lockFile: Record<string, unknown>,
  lockFilePath: string,
  mapSpecifier: MapDependencySpecifier,
) {
  const manifestPath = path.join(packageDir, 'package.json');
  // oxlint-disable-next-line node/no-sync -- Read the manifest immediately before applying the edits.
  const manifestContents = readFileSync(manifestPath, 'utf8');
  const packageJson = parseJsonObject(manifestContents, manifestPath);
  let hasChanges = false;

  for (const type of DEPENDENCY_TYPES) {
    const entries = getLockedDependencies(lockFile, type, lockFilePath);
    const dependencies = packageJson[type];
    if (entries && checkIsJsonObject(dependencies)) {
      for (const [name, entry] of Object.entries(entries)) {
        const prev = dependencies[name];
        const next = typeof prev === 'string' ? mapSpecifier(prev, entry, name) : prev;
        if (prev !== next) {
          dependencies[name] = next;
          hasChanges = true;
        }
      }
    }
  }

  // oxlint-disable-next-line node/no-sync -- Write the fully validated manifest in one step.
  if (hasChanges) writeFileSync(manifestPath, formatPackageJson(packageJson, manifestContents));
  return hasChanges;
}

async function pin({ name, range }: PinConfig = {}) {
  const { hasLockFile, lockFile, lockFilePath, packageDir, root } = await readPackageLock(name);
  if (!lockFile) return hasLockFile ? false : undefined;

  const config = range === undefined ? await loadPackageConfig(packageDir, root) : undefined;
  const configuredRange = range ?? config?.['pinRange'];
  const pinRange = configuredRange === undefined ? 'exact' : configuredRange;
  if (!checkIsPinRange(pinRange)) throw new Error('Pin range must be exact, ^, or ~.');

  return rewriteDependencySpecifiers(packageDir, lockFile, lockFilePath, (specifier, entry, dependencyName) => {
    if (!checkIsDependencyProtocol(specifier)) return specifier;

    const { version } = getLockedDependency(entry, dependencyName, lockFilePath);
    if (!checkIsPackageVersion(version)) throw new Error(`Invalid version for ${dependencyName} in ${lockFilePath}.`);
    return pinRange === 'exact' ? version : `${pinRange}${version}`;
  });
}

async function unpin(name?: string) {
  const { hasLockFile, lockFile, lockFilePath, packageDir } = await readPackageLock(name);
  if (!lockFile) return hasLockFile ? false : undefined;

  return rewriteDependencySpecifiers(
    packageDir,
    lockFile,
    lockFilePath,
    (_, entry, dependencyName) => getLockedDependency(entry, dependencyName, lockFilePath).protocol,
  );
}

export { pin, unpin };
