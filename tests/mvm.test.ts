import { expect, test } from '@rstest/core';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { checkHasArtifactChanges } from '../src/artifacts';
import { loadConfig } from '../src/config';
import { runGit } from '../src/git';
import { defineConfig } from '../src/index';
import { parseJsonObject } from '../src/json';
import { runMvm, writeFixture } from './fixture';

test('loads JavaScript and TypeScript configs from the requested directory', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-config-'));
  try {
    await writeFixture(root, 'mvm.config.js', 'module.exports = { artifacts: ["root"] };');
    const typescriptConfig = await writeFixture(
      root,
      'package/mvm.config.ts',
      'const artifacts: Array<string> = ["workspace"]; export default { artifacts };',
    );
    const nestedFile = await writeFixture(root, 'package/src/index.ts', '');

    expect(await loadConfig(root)).toEqual(defineConfig({ artifacts: ['root'] }));
    expect(await loadConfig(path.dirname(typescriptConfig))).toEqual(defineConfig({ artifacts: ['workspace'] }));
    expect(await loadConfig(path.dirname(nestedFile))).toBeUndefined();
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('records workspace releases without changing dependency declarations', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-update-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, 'packages/core/package.json', '{"name":"@demo/core","version":"1.1.0"}');
    const manifest = '{"dependencies":{"@demo/core":"workspace:*"}}';
    const packageJson = await writeFixture(root, 'packages/app/package.json', manifest);
    const lockFile = await writeFixture(
      root,
      'packages/app/mvm.lock',
      JSON.stringify({
        artifactsHash: 'saved-hash',
        devDependencies: {
          '@demo/core': { protocol: '*', version: '1.0.0' },
          '@demo/tools': { protocol: '*', version: '3.0.0' },
        },
      }),
    );
    await writeFixture(root, 'node_modules/example/package.json', 'This invalid manifest must be ignored.');

    const invalid = runMvm(root, 'propagate', '-n', '@demo/core', '-v', 'latest');
    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toContain('exact semantic version');
    expect(JSON.parse(await readFile(lockFile, 'utf8'))).toEqual({
      artifactsHash: 'saved-hash',
      devDependencies: {
        '@demo/core': { protocol: '*', version: '1.0.0' },
        '@demo/tools': { protocol: '*', version: '3.0.0' },
      },
    });
    expect(runMvm(root, 'propagate', '-n', '@demo/core', '-v', '2.0.0')).toMatchObject({ status: 0, stderr: '' });

    expect(await readFile(packageJson, 'utf8')).toBe(manifest);
    expect(JSON.parse(await readFile(lockFile, 'utf8'))).toEqual({
      artifactsHash: 'saved-hash',
      dependencies: { '@demo/core': { protocol: 'workspace:*', version: '2.0.0' } },
      devDependencies: {
        '@demo/core': { protocol: '*', version: '1.0.0' },
        '@demo/tools': { protocol: '*', version: '3.0.0' },
      },
    });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('does not write downstream lock files when validation fails', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-update-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, 'package.json', '{"name":"core","version":"2.0.0"}');
    await writeFixture(root, 'a/package.json', '{"dependencies":{"core":"*"}}');
    await writeFixture(root, 'z/package.json', '{"dependencies":{"core":"*"}}');
    await writeFixture(root, 'z/mvm.lock', '{"dependencies":false}');

    const result = runMvm(root, 'propagate');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Invalid dependencies');
    await expect(readFile(path.join(root, 'a/mvm.lock'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('propagates versions and seals artifacts in separate steps', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-artifacts-'));
  try {
    runGit(['init', '-q'], root);
    const lockContents = '{"dependencies":{"core":{"protocol":"*","version":"2.0.0"}}}';
    const lockFile = await writeFixture(root, 'mvm.lock', lockContents);
    await writeFixture(root, 'mvm.config.json', '{"artifacts":["dist","package.json","missing"]}');
    await writeFixture(root, 'package.json', '{"name":"app","version":"1.0.0"}');
    await writeFixture(root, 'downstream/package.json', '{"dependencies":{"app":"workspace:*"}}');
    const artifact = await writeFixture(root, 'dist/nested/index.js', 'first build');

    await expect(checkHasArtifactChanges(root)).resolves.toBe(true);
    expect(runMvm(root, 'propagate')).toMatchObject({ status: 0, stderr: '' });
    const downstreamLock = path.join(root, 'downstream/mvm.lock');
    expect(parseJsonObject(await readFile(downstreamLock, 'utf8'), downstreamLock)).toEqual({
      dependencies: { app: { protocol: 'workspace:*', version: '1.0.0' } },
    });
    expect(await readFile(lockFile, 'utf8')).toBe(lockContents);

    expect(runMvm(root, 'seal')).toMatchObject({ status: 0, stderr: '' });
    const savedContents = await readFile(lockFile, 'utf8');
    const record = parseJsonObject(savedContents, lockFile);
    expect(record['artifactsHash']).toMatch(/^[\da-f]{64}$/u);
    expect(record['dependencies']).toEqual({ core: { protocol: '*', version: '2.0.0' } });
    await expect(checkHasArtifactChanges(root)).resolves.toBe(false);

    await writeFixture(
      root,
      'mvm.config.json',
      '{"artifacts":["package.json","dist/nested/index.js","dist","mvm.lock"]}',
    );
    await expect(checkHasArtifactChanges(root)).resolves.toBe(false);

    await writeFile(artifact, 'second build');
    await expect(checkHasArtifactChanges(root)).resolves.toBe(true);
    expect(await readFile(lockFile, 'utf8')).toBe(savedContents);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('hashes files matched by artifact globs', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-artifacts-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, 'package.json', '{"name":"app","version":"1.0.0"}');
    await writeFixture(root, 'mvm.config.json', '{"artifacts":["dist/**/*.{js,mjs}","dist/**/*.js","missing/*.js"]}');
    const javascript = await writeFixture(root, 'dist/nested/index.js', 'build output');
    const sourceMap = await writeFixture(root, 'dist/nested/index.js.map', 'source map');
    const nestedText = await writeFixture(root, 'dist/matched.js/note.txt', 'not a JavaScript file');
    expect(runMvm(root, 'seal')).toMatchObject({ status: 0, stderr: '' });
    await expect(checkHasArtifactChanges(root)).resolves.toBe(false);

    await writeFile(sourceMap, 'updated source map');
    await writeFile(nestedText, 'updated text');
    await expect(checkHasArtifactChanges(root)).resolves.toBe(false);

    await writeFile(javascript, 'updated build output');
    await expect(checkHasArtifactChanges(root)).resolves.toBe(true);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('uses root config as a fallback and skips missing artifacts', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-artifacts-'));
  try {
    const manifest = await writeFixture(root, 'packages/app/package.json', '{"name":"app"}');
    const workspace = path.dirname(manifest);
    const lockFile = path.join(workspace, 'mvm.lock');
    runGit(['init', '-q'], root);
    await writeFixture(root, 'package.json', '{"name":"root"}');

    expect(runMvm(root, 'seal', '-n', 'app')).toMatchObject({ status: 0, stderr: '' });
    await expect(readFile(lockFile, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });

    await writeFixture(root, 'mvm.config.json', '{"artifacts":["dist/**/*.js","root-only"]}');
    await writeFixture(root, 'package.json', '{"name":"root"}');
    await writeFixture(root, 'root-only', 'not a package artifact');
    expect(runMvm(workspace, 'seal')).toMatchObject({ status: 0, stderr: '' });
    await expect(readFile(lockFile, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });

    await writeFixture(workspace, 'dist/index.js', 'build output');
    expect(runMvm(root, 'seal', '--name', 'app')).toMatchObject({ status: 0, stderr: '' });
    const savedContents = await readFile(lockFile, 'utf8');
    await expect(checkHasArtifactChanges(workspace)).resolves.toBe(false);

    await writeFixture(workspace, 'mvm.config.json', '{"artifacts":["missing"]}');
    expect(runMvm(workspace, 'seal')).toMatchObject({ status: 0, stderr: '' });
    await expect(checkHasArtifactChanges(workspace)).resolves.toBe(false);
    expect(await readFile(lockFile, 'utf8')).toBe(savedContents);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('pins only wildcard dependencies in the current package', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-lock-'));
  try {
    runGit(['init', '-q'], root);
    const manifest = {
      dependencies: { core: '*', pinned: '^1.0.0', unlisted: '*' },
      devDependencies: { tools: 'workspace:*' },
      name: 'app',
    };
    const lockContents = JSON.stringify({
      dependencies: { core: { protocol: '*', version: '2.0.0' }, pinned: { protocol: '*', version: '2.0.0' } },
      devDependencies: { tools: { protocol: 'workspace:*', version: '3.1.0' } },
    });
    const rootManifest = await writeFixture(root, 'package.json', '{"name":"root"}');
    const workspaceManifest = await writeFixture(
      root,
      'packages/app/package.json',
      `${JSON.stringify(manifest, undefined, '\t')}\n`.replaceAll('\n', '\r\n'),
    );
    const lockFile = await writeFixture(root, 'packages/app/mvm.lock', lockContents);

    expect(runMvm(path.dirname(workspaceManifest), 'pin')).toMatchObject({ status: 0, stderr: '' });

    manifest.dependencies.core = '2.0.0';
    manifest.devDependencies.tools = '3.1.0';
    const expected = `${JSON.stringify(manifest, undefined, '\t')}\n`.replaceAll('\n', '\r\n');
    expect(await readFile(workspaceManifest, 'utf8')).toBe(expected);
    expect(await readFile(rootManifest, 'utf8')).toBe('{"name":"root"}');
    expect(await readFile(lockFile, 'utf8')).toBe(lockContents);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('pins all dependencies in the named workspace using the selected range', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-pin-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, 'package.json', '{"name":"root"}');
    const manifest = '{"name":"@demo/app","dependencies":{"core":"*"},"devDependencies":{"tools":"workspace:*"}}';
    const workspaceManifest = await writeFixture(root, 'packages/app/package.json', manifest);
    const lockContents = JSON.stringify({
      dependencies: { core: { protocol: '*', version: '2.0.0' } },
      devDependencies: { tools: { protocol: 'workspace:*', version: '3.1.0' } },
    });
    const lockFile = await writeFixture(root, 'packages/app/mvm.lock', lockContents);
    await writeFixture(root, 'mvm.config.json', '{"pinRange":"^"}');

    expect(runMvm(root, 'pin', '-n', '@demo/app')).toMatchObject({ status: 0, stderr: '' });
    expect(await readFile(workspaceManifest, 'utf8')).toContain('"core":"^2.0.0"');
    expect(await readFile(workspaceManifest, 'utf8')).toContain('"tools":"^3.1.0"');

    await writeFile(workspaceManifest, manifest);
    await writeFixture(root, 'packages/app/mvm.config.json', '{"pinRange":"~"}');
    expect(runMvm(root, 'pin', '-n', '@demo/app')).toMatchObject({ status: 0, stderr: '' });
    expect(await readFile(workspaceManifest, 'utf8')).toContain('"core":"~2.0.0"');

    await writeFile(workspaceManifest, manifest);
    expect(runMvm(root, 'pin', '-n', '@demo/app', '--range', 'exact')).toMatchObject({ status: 0, stderr: '' });
    expect(await readFile(workspaceManifest, 'utf8')).toContain('"core":"2.0.0"');
    expect(await readFile(lockFile, 'utf8')).toBe(lockContents);

    const missing = runMvm(root, 'pin', '-n', '@demo/missing');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('Package not found: @demo/missing');

    await writeFixture(root, 'duplicate/package.json', manifest);
    const duplicate = runMvm(root, 'pin', '-n', '@demo/app');
    expect(duplicate.status).toBe(1);
    expect(duplicate.stderr).toContain('Multiple packages named @demo/app');
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test.each([
  ['pin', '*'],
  ['unpin', '^2.0.0'],
] as const)('%s only reports a missing local lock file with --error', async (command, specifier) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-lock-'));
  try {
    const manifest = JSON.stringify({ dependencies: { core: specifier }, name: 'app' });
    const manifestPath = await writeFixture(root, 'packages/app/package.json', manifest);
    const workspace = path.dirname(manifestPath);
    runGit(['init', '-q'], root);
    await writeFixture(root, 'mvm.lock', '{"dependencies":{"core":{"protocol":"workspace:*","version":"2.0.0"}}}');

    expect(runMvm(workspace, command)).toMatchObject({ status: 0, stderr: '', stdout: '' });
    const result = runMvm(workspace, command, '-e');
    expect(result).toMatchObject({ status: 1, stdout: '' });
    expect(result.stderr).toContain('No mvm.lock found');
    const lockFilePath = path.join(workspace, 'mvm.lock');
    await expect(readFile(lockFilePath, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });

    await writeFile(lockFilePath, '');
    expect(runMvm(workspace, command, '-e')).toMatchObject({ status: 1, stderr: '', stdout: '' });
    expect(await readFile(manifestPath, 'utf8')).toBe(manifest);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
