import { expect, test } from '@rstest/core';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { runGit } from '../src/git';
import { runMvm, writeFixture } from './fixture';

test('records and restores both placeholders across all dependency groups', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-protocol-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, 'packages/core/package.json', '{"name":"@demo/core","version":"1.2.3"}');
    const manifest = {
      dependencies: { '@demo/core': 'workspace:*', manual: '^4.0.0' },
      devDependencies: { '@demo/core': '*' },
      name: '@demo/app',
      optionalDependencies: { '@demo/core': 'workspace:*' },
      peerDependencies: { '@demo/core': '*' },
    };
    const manifestPath = await writeFixture(root, 'packages/app/package.json', JSON.stringify(manifest));
    const lockFile = await writeFixture(
      root,
      'packages/app/mvm.lock',
      '{"dependencies":{"manual":{"protocol":"*","version":"3.0.0"}}}',
    );

    expect(runMvm(root, 'propagate', '-n', '@demo/core')).toMatchObject({ status: 0, stderr: '' });
    const lockContents = await readFile(lockFile, 'utf8');
    const localProtocol = { protocol: 'workspace:*', version: '1.2.3' };
    const wildcardProtocol = { protocol: '*', version: '1.2.3' };
    expect(JSON.parse(lockContents)).toEqual({
      dependencies: { '@demo/core': localProtocol, manual: { protocol: '*', version: '3.0.0' } },
      devDependencies: { '@demo/core': wildcardProtocol },
      optionalDependencies: { '@demo/core': localProtocol },
      peerDependencies: { '@demo/core': wildcardProtocol },
    });

    expect(runMvm(root, 'pin', '-n', '@demo/app', '-r', '^', '--error')).toMatchObject({
      status: 0,
      stderr: '',
      stdout: '',
    });
    const pinnedManifest = {
      dependencies: { '@demo/core': '^1.2.3', manual: '^4.0.0' },
      devDependencies: { '@demo/core': '^1.2.3' },
      name: '@demo/app',
      optionalDependencies: { '@demo/core': '^1.2.3' },
      peerDependencies: { '@demo/core': '^1.2.3' },
    };
    expect(JSON.parse(await readFile(manifestPath, 'utf8'))).toEqual(pinnedManifest);
    expect(runMvm(root, 'pin', '-n', '@demo/app', '-e')).toMatchObject({ status: 1, stderr: '', stdout: '' });

    pinnedManifest.optionalDependencies['@demo/core'] = '~1.2.3';
    pinnedManifest.peerDependencies['@demo/core'] = '1.2.3';
    await writeFile(manifestPath, JSON.stringify(pinnedManifest));
    expect(runMvm(root, 'unpin', '-n', '@demo/app', '-e')).toMatchObject({ status: 0, stderr: '', stdout: '' });
    expect(JSON.parse(await readFile(manifestPath, 'utf8'))).toEqual({
      ...manifest,
      dependencies: { ...manifest.dependencies, manual: '*' },
    });
    expect(await readFile(lockFile, 'utf8')).toBe(lockContents);
    expect(runMvm(root, 'unpin', '-n', '@demo/app', '--error')).toMatchObject({ status: 1, stderr: '', stdout: '' });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('unpin uses the locked placeholder without validating the locked version', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-protocol-'));
  try {
    runGit(['init', '-q'], root);
    const manifestPath = await writeFixture(root, 'package.json', '{"name":"app","dependencies":{"core":"^2.0.0"}}');
    const lockContents = '{"dependencies":{"core":{"protocol":"workspace:*","version":"not-semver"}}}';
    const lockFile = await writeFixture(root, 'mvm.lock', lockContents);

    expect(runMvm(root, 'unpin')).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(await readFile(manifestPath, 'utf8'))).toEqual({
      dependencies: { core: 'workspace:*' },
      name: 'app',
    });
    expect(await readFile(lockFile, 'utf8')).toBe(lockContents);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test.each([
  ['pin', '*'],
  ['unpin', '^1.2.3'],
] as const)('%s rejects version-only entries before modifying the manifest', async (command, specifier) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-protocol-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, 'mvm.lock', '{"dependencies":{"core":"1.2.3"}}');
    const manifest = JSON.stringify({ dependencies: { core: specifier }, name: 'app' });
    const manifestPath = await writeFixture(root, 'package.json', manifest);
    const result = runMvm(root, command, '-e');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Expected version and protocol for core');
    expect(await readFile(manifestPath, 'utf8')).toBe(manifest);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('unpin restores a placeholder after propagate updates another dependency group', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-protocol-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, 'package.json', '{"name":"core","version":"2.0.0"}');
    const manifest = { dependencies: { core: '*' }, name: 'app', peerDependencies: { core: '^1.0.0' } };
    const manifestPath = await writeFixture(root, 'app/package.json', JSON.stringify(manifest));
    const peerDependencies = { core: { protocol: 'workspace:*', version: '1.0.0' } };
    const lockFile = await writeFixture(root, 'app/mvm.lock', JSON.stringify({ peerDependencies }));

    expect(runMvm(root, 'propagate')).toMatchObject({ status: 0, stderr: '' });
    const lockContents = await readFile(lockFile, 'utf8');
    expect(JSON.parse(lockContents)).toEqual({
      dependencies: { core: { protocol: '*', version: '2.0.0' } },
      peerDependencies,
    });
    expect(await readFile(manifestPath, 'utf8')).toBe(JSON.stringify(manifest));

    expect(runMvm(path.dirname(manifestPath), 'unpin')).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(await readFile(manifestPath, 'utf8'))).toEqual({
      ...manifest,
      peerDependencies: { core: 'workspace:*' },
    });
    expect(await readFile(lockFile, 'utf8')).toBe(lockContents);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
