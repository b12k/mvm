import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { valid } from 'semver';

import { getRepoRootPath, listGitFiles } from './git';
import { parseJsonObject } from './json';

const DEPENDENCY_TYPES = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const;

type DependencyProtocol = '*' | 'workspace:*';

function checkIsDependencyProtocol(entry: unknown): entry is DependencyProtocol {
  return entry === '*' || entry === 'workspace:*';
}

function checkIsPackageVersion(version: unknown): version is string {
  return typeof version === 'string' && Boolean(valid(version));
}

function readPackageJson(manifestPath: string) {
  // oxlint-disable-next-line node/no-sync -- Each caller needs a manifest snapshot before updating a lock file.
  const contents = readFileSync(manifestPath, 'utf8');
  const packageJson = parseJsonObject(contents, manifestPath);
  const { name, version } = packageJson;
  return {
    manifestPath,
    name: typeof name === 'string' ? name : undefined,
    packageJson,
    version: typeof version === 'string' ? version : undefined,
  };
}

function findPackageManifest(manifests: Array<ReturnType<typeof readPackageJson>>, name: string) {
  const matches = manifests.filter((manifest) => manifest.name === name);
  const [manifest] = matches;
  if (!manifest) throw new Error(`Package not found: ${name}.`);
  if (matches.length > 1) throw new Error(`Multiple packages named ${name}.`);
  return manifest;
}

async function listPackageManifests(root: string) {
  const files = await listGitFiles(root, ':(glob)**/package.json', ':(exclude,glob)**/node_modules/**');
  // oxlint-disable-next-line node/no-sync -- Compare manifests against the physical repository path.
  const realRoot = realpathSync(root);
  return files.flatMap((file) => {
    const manifestPath = path.join(root, file);
    // oxlint-disable-next-line node/no-sync -- Tracked paths can be missing or replaced in the working tree.
    if (!lstatSync(manifestPath, { throwIfNoEntry: false })?.isFile()) return [];
    // oxlint-disable-next-line node/no-sync -- Avoid following links in a manifest's parent directories.
    if (path.relative(path.join(realRoot, file), realpathSync(manifestPath))) return [];
    return [readPackageJson(manifestPath)];
  });
}

async function resolvePackage(name?: string) {
  const packageDir = process.cwd();
  const root = getRepoRootPath(packageDir);
  if (name !== undefined) {
    const manifests = await listPackageManifests(root);
    const manifest = findPackageManifest(manifests, name);
    return { manifest, root };
  }

  const manifestPath = path.join(packageDir, 'package.json');
  // oxlint-disable-next-line node/no-sync -- Preserve the same file check as repository-wide discovery.
  if (!lstatSync(manifestPath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Run MVM from a directory with a package.json: ${packageDir}.`);
  }
  const manifest = readPackageJson(manifestPath);
  if (!manifest.name) throw new Error(`Missing package name in ${manifest.manifestPath}.`);
  return { manifest, root };
}

export {
  checkIsDependencyProtocol,
  checkIsPackageVersion,
  DEPENDENCY_TYPES,
  findPackageManifest,
  listPackageManifests,
  readPackageJson,
  resolvePackage,
};
