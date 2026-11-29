import { expect, test } from '@rstest/core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { runGit } from '../src/git';
import { parseJsonObject } from '../src/json';
import { runMvm, writeFixture } from './fixture';

test('discovers tracked and non-ignored packages while skipping build output', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-discovery-'));
  try {
    runGit(['init', '-q'], root);
    await writeFixture(root, '.packages/core/package.json', '{"name":"core","version":"2.0.0"}');
    const removedManifest = await writeFixture(root, 'packages/removed/package.json', '{"name":"removed"}');
    await writeFixture(root, 'packages/app/node_modules/example/package.json', 'This manifest must be ignored.');
    runGit(
      [
        'add',
        '-f',
        '--',
        '.packages/core/package.json',
        'packages/removed/package.json',
        'packages/app/node_modules/example/package.json',
      ],
      root,
    );
    await rm(removedManifest);
    await writeFixture(root, '.gitignore', '.packages/core/\n');
    await writeFixture(root, 'packages/.gitignore', 'dist/\n');
    const manifest = '{"name":"app","dependencies":{"core":"workspace:*"}}';
    const manifestPath = await writeFixture(root, 'packages/app/package.json', manifest);
    await writeFixture(root, 'packages/app/dist/package.json', manifest);

    expect(runMvm(root, 'propagate', '-n', 'core')).toMatchObject({ status: 0, stderr: '' });
    await expect(readFile(path.join(root, 'packages/app/dist/mvm.lock'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    });
    expect(runMvm(root, 'pin', '-n', 'app')).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(await readFile(manifestPath, 'utf8'))).toEqual({ dependencies: { core: '2.0.0' }, name: 'app' });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('local commands do not read unrelated manifests', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-discovery-'));
  try {
    runGit(['init', '-q'], root);
    const manifestPath = await writeFixture(root, 'app/package.json', '{"name":"app"}');
    await writeFixture(root, 'fixtures/package.json', '{');
    await writeFixture(root, 'app/mvm.config.json', '{"artifacts":["dist/index.js"]}');
    await writeFixture(root, 'app/dist/index.js', 'build output');
    const workspace = path.dirname(manifestPath);

    expect(runMvm(workspace, 'pin')).toMatchObject({ status: 0, stderr: '', stdout: '' });
    expect(runMvm(workspace, 'unpin')).toMatchObject({ status: 0, stderr: '', stdout: '' });
    expect(runMvm(workspace, 'seal')).toMatchObject({ status: 0, stderr: '', stdout: '' });
    const lockFile = path.join(workspace, 'mvm.lock');
    const lockContents = parseJsonObject(await readFile(lockFile, 'utf8'), lockFile);
    expect(lockContents['artifactsHash']).toMatch(/^[\da-f]{64}$/u);
    expect(runMvm(workspace, 'changed', '-a')).toMatchObject({ status: 0, stderr: '', stdout: '1\n' });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
