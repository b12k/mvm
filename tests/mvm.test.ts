import { expect, test } from '@rstest/core';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { runGit } from '../src/git';
import { skip, update } from '../src/index';

function commit(root: string, message: string) {
  runGit(['add', '.'], root);
  runGit(['-c', 'user.name=MVM Test', '-c', 'user.email=mvm@example.invalid', 'commit', '-qm', message], root);
}

async function writeFixture(root: string, file: string, contents: string) {
  const filePath = path.join(root, file);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, contents);
  return filePath;
}

test('records workspace releases without changing dependency declarations', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-update-'));
  try {
    const manifest = '{"dependencies":{"@demo/core":"workspace:*"}}';
    const packageJson = await writeFixture(root, 'packages/app/package.json', manifest);
    const lockFile = await writeFixture(
      root,
      'packages/app/mvm.lock',
      '{"devDependencies":{"@demo/core":"1.0.0","@demo/tools":"3.0.0"}}',
    );
    await writeFixture(root, 'node_modules/example/package.json', 'This invalid manifest must be ignored.');

    update({ name: '@demo/core', root, version: '2.0.0' });

    expect(await readFile(packageJson, 'utf8')).toBe(manifest);
    expect(JSON.parse(await readFile(lockFile, 'utf8'))).toEqual({
      dependencies: { '@demo/core': '2.0.0' },
      devDependencies: { '@demo/tools': '3.0.0' },
    });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('compares exact package tags and workspace paths in the supplied git root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-skip-'));
  try {
    const workspace = path.join(root, 'packages/ui');
    await writeFixture(root, 'packages/ui/index.txt', 'Original');
    runGit(['init', '-q'], root);
    commit(root, 'Initial commit');
    runGit(['tag', 'ui-v1.0.0'], root);

    await writeFixture(root, 'examples/packages/ui/index.txt', 'Example');
    commit(root, 'Edit only the example');
    expect(skip({ name: 'ui', root, workspace })).toBe(true);
    runGit(['tag', 'root-v1.0.0'], root);

    await writeFixture(root, 'README.md', 'Root change');
    expect(skip({ name: 'root', root, workspace: root })).toBe(true);
    commit(root, 'Edit the root');
    expect(skip({ name: 'root', root, workspace: root })).toBe(false);

    await writeFixture(root, 'packages/ui/index.txt', 'Updated');
    commit(root, 'Edit UI');
    runGit(['tag', 'admin-ui-v2.0.0'], root);
    expect(skip({ name: 'ui', root, workspace })).toBe(false);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
