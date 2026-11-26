/* oxlint-disable node/no-sync -- Preserve the synchronous update API and finish writes before release-it stages them. */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { Logger } from './log';

import { checkIsJsonObject, parseJsonObject } from './json';
import { readPackageJson } from './package-json';

interface UpdateConfig {
  log?: Logger | undefined;
  name: string;
  root: string;
  version: string;
}

const DEPENDENCY_TYPES = ['dependencies', 'devDependencies'] as const;

function getDependencyType(packageJson: ReturnType<typeof readPackageJson>, name: string) {
  return DEPENDENCY_TYPES.find((type) => {
    const dependency = packageJson[type]?.[name];
    return dependency === '*' || dependency === 'workspace:*';
  });
}

function readLockContents(file: string) {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return '';
    throw error;
  }
}

function sortLockKeys(_key: string, entry: unknown) {
  if (!checkIsJsonObject(entry)) return entry;

  return Object.fromEntries(
    Object.keys(entry)
      .toSorted()
      .map((key) => [key, entry[key]]),
  );
}

function update(config: UpdateConfig) {
  const { log, name, root, version } = config;
  log?.({ config });

  const packageJsonFilesPaths = globSync('**/package.json', {
    cwd: root,
    exclude: ['**/node_modules', '**/node_modules/**'],
  }).map((file) => path.join(root, file));

  log?.({ packageJsonFilesPaths });

  const lockFilesPaths = packageJsonFilesPaths.flatMap((filePath) => {
    const dependencyType = getDependencyType(readPackageJson(filePath), name);
    return dependencyType ? [{ dependencyType, lockFilePath: path.join(path.dirname(filePath), 'mvm.lock') }] : [];
  });

  log?.({ lockFilesPaths });

  for (const { dependencyType, lockFilePath } of lockFilesPaths) {
    const prevContents = readLockContents(lockFilePath);
    const lockFile = parseJsonObject(prevContents || '{}', lockFilePath);
    for (const type of DEPENDENCY_TYPES) {
      const group = lockFile[type];
      if (type === dependencyType || group !== undefined) {
        if (group !== undefined && !checkIsJsonObject(group)) throw new Error(`Invalid ${type} in ${lockFilePath}.`);
        const nextGroup = Object.fromEntries(Object.entries(group ?? {}).filter(([key]) => key !== name));
        lockFile[type] = type === dependencyType ? { ...nextGroup, [name]: version } : nextGroup;
      }
    }

    const nextContents = `${JSON.stringify(lockFile, sortLockKeys, 2)}\n`;
    if (nextContents !== prevContents) writeFileSync(lockFilePath, nextContents);
  }
}

export type { UpdateConfig };
export { update };
