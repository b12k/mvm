/* oxlint-disable node/no-sync -- Lock file reads and writes do not yield between steps. */
import { readFileSync, writeFileSync } from 'node:fs';

import { checkIsJsonObject, parseJsonObject } from './json';
import { checkIsDependencyProtocol } from './package-json';

function getLockedDependencies(lockFile: Record<string, unknown>, type: string, file: string) {
  const dependencies = lockFile[type];
  if (dependencies !== undefined && !checkIsJsonObject(dependencies)) throw new Error(`Invalid ${type} in ${file}.`);
  return dependencies;
}

function getLockedDependency(entry: unknown, name: string, file: string) {
  if (!checkIsJsonObject(entry)) throw new Error(`Expected version and protocol for ${name} in ${file}.`);

  const { protocol, version } = entry;
  if (!checkIsDependencyProtocol(protocol)) throw new Error(`Invalid protocol for ${name} in ${file}.`);
  return { protocol, version };
}

function readLockFile(file: string) {
  try {
    const contents = readFileSync(file, 'utf8');
    return { contents, hasLockFile: true, lockFile: contents ? parseJsonObject(contents, file) : undefined };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return { contents: '', hasLockFile: false, lockFile: undefined };
    }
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

function writeLockFile(file: string, prevContents: string, lockFile: Record<string, unknown>) {
  const nextContents = `${JSON.stringify(lockFile, sortLockKeys, 2)}\n`;
  if (nextContents !== prevContents) writeFileSync(file, nextContents);
}

export { getLockedDependencies, getLockedDependency, readLockFile, writeLockFile };
