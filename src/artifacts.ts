import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { glob } from 'tinyglobby';

import { loadPackageConfig } from './config';
import { readLockFile, writeLockFile } from './lock-file';
import { resolvePackage } from './package-json';

function checkIsArtifactPath(entry: unknown): entry is string {
  return typeof entry === 'string' && entry.trim() !== '';
}

function checkIsOutsidePackage(file: string, root: string) {
  const relativePath = path.relative(root, file);
  return path.isAbsolute(relativePath) || relativePath === '..' || relativePath.startsWith(`..${path.sep}`);
}

async function listGlobFiles(pattern: string, root: string) {
  const files = await glob(pattern.split(path.sep).join('/'), {
    absolute: true,
    cwd: root,
    expandDirectories: false,
    followSymbolicLinks: false,
  });
  if (files.some((file) => checkIsOutsidePackage(file, root))) {
    throw new Error(`Artifact matches a path outside the package: ${pattern}`);
  }
  return files;
}

async function listArtifactFiles(artifact: string, root: string) {
  const artifactPath = path.resolve(root, artifact);
  if (path.isAbsolute(artifact) || checkIsOutsidePackage(artifactPath, root)) {
    throw new Error(`Artifact must be relative to the package directory: ${artifact}`);
  }

  if (artifactPath === path.join(root, 'mvm.lock')) return [];
  const entry = await lstat(artifactPath).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) return;
    throw error;
  });
  if (!entry) return listGlobFiles(artifact, root);
  if (entry.isFile()) return [artifactPath];
  if (!entry.isDirectory()) throw new Error(`Artifact is not a regular file or directory: ${artifact}`);

  const entries = await readdir(artifactPath, { recursive: true, withFileTypes: true });
  return entries.flatMap((child) => {
    if (child.isDirectory()) return [];
    const file = path.join(child.parentPath, child.name);
    if (!child.isFile()) throw new Error(`Artifact is not a regular file: ${file}`);
    return [file];
  });
}

async function hashArtifacts(packageDir: string, root?: string) {
  const config = await loadPackageConfig(packageDir, root);
  const artifacts = config?.['artifacts'];
  if (artifacts === undefined) return '';
  if (!Array.isArray(artifacts) || !artifacts.every((entry: unknown) => checkIsArtifactPath(entry))) {
    throw new Error('Set artifacts to an array of paths or glob patterns in mvm.config.');
  }

  const groups = await Promise.all(artifacts.map((artifact) => listArtifactFiles(artifact, packageDir)));
  const files = new Set(groups.flat().map((file) => path.relative(packageDir, file).split(path.sep).join('/')));
  files.delete('mvm.lock');
  if (files.size === 0) return '';

  const hash = createHash('sha256');
  for (const file of [...files].toSorted()) {
    // Read one artifact at a time so memory use does not grow with the number of files.
    // oxlint-disable-next-line eslint/no-await-in-loop
    const contents = await readFile(path.join(packageDir, file));
    const fileHash = createHash('sha256').update(contents).digest('hex');
    hash.update(`${JSON.stringify([file, fileHash])}\n`);
  }
  return hash.digest('hex');
}

async function checkHasArtifactChanges(packageDir: string, root?: string) {
  const artifactsHash = await hashArtifacts(packageDir, root);
  if (!artifactsHash) return false;
  const { lockFile } = readLockFile(path.join(packageDir, 'mvm.lock'));
  return lockFile?.['artifactsHash'] !== artifactsHash;
}

async function seal(name?: string) {
  const { manifest, root } = await resolvePackage(name);
  const packageDir = path.dirname(manifest.manifestPath);
  const artifactsHash = await hashArtifacts(packageDir, root);
  if (!artifactsHash) return;

  const lockFilePath = path.join(packageDir, 'mvm.lock');
  const { contents, lockFile = {} } = readLockFile(lockFilePath);
  lockFile['artifactsHash'] = artifactsHash;
  writeLockFile(lockFilePath, contents, lockFile);
}

export { checkHasArtifactChanges, seal };
