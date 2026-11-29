import { expect, test } from '@rstest/core';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { checkHasGitChanges, runGit } from '../src/git';
import { commit, runMvm, writeFixture } from './fixture';

test('checks both change sources by default and uses the exit code with --error', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-changed-'));
  try {
    runGit(['init', '-q'], root);
    const config = await writeFixture(root, 'app/mvm.config.json', '{"artifacts":["dist/index.js"]}');
    await writeFixture(root, 'app/package.json', '{"name":"app","version":"1.0.0"}');
    const artifact = await writeFixture(root, 'app/dist/index.js', 'first build');
    const workspace = path.dirname(config);
    expect(runMvm(workspace, 'changed')).toMatchObject({ status: 0, stderr: '', stdout: '0\n' });
    expect(runMvm(workspace, 'changed', '-a', '-e')).toMatchObject({ status: 0, stderr: '', stdout: '' });

    expect(runMvm(workspace, 'seal')).toMatchObject({ status: 0, stderr: '' });
    commit(root, 'First release');
    runGit(['tag', 'app-v1.0.0'], root);
    expect(runMvm(workspace, 'changed')).toMatchObject({ status: 0, stderr: '', stdout: '1\n' });
    expect(runMvm(workspace, 'changed', '--error')).toMatchObject({ status: 1, stderr: '', stdout: '' });

    await writeFile(artifact, 'second build');
    expect(runMvm(workspace, 'changed', '-g', '-e').status).toBe(1);
    expect(runMvm(root, 'changed', '-n', 'app', '-a', '-e').status).toBe(0);
    expect(runMvm(workspace, 'changed', '-g', '-a', '-e').status).toBe(0);

    await writeFile(artifact, 'first build');
    await writeFixture(root, 'app/README.md', 'Documentation change');
    commit(root, 'Update README');
    expect(runMvm(workspace, 'changed', '-a', '-e').status).toBe(1);
    expect(runMvm(workspace, 'changed', '-e').status).toBe(0);

    await writeFile(config, '{"artifacts":[]}');
    expect(runMvm(workspace, 'changed', '-a', '-e').status).toBe(1);
    expect(runMvm(workspace, 'changed', '-e').status).toBe(0);

    await writeFile(config, '["dist"]');
    const invalid = runMvm(workspace, 'changed', '-a', '-e');
    expect(invalid.status).toBe(1);
    expect(invalid.stdout).toBe('');
    expect(invalid.stderr).toContain('Expected a configuration object');
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('compares exact package tags and workspace paths in the supplied git root', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-git-changes-'));
  try {
    const packageDir = path.join(root, 'packages/ui');
    await writeFixture(root, 'packages/ui/index.txt', 'Original');
    runGit(['init', '-q'], root);
    commit(root, 'Initial commit');
    runGit(['tag', 'ui-v1.0.0'], root);

    await writeFixture(root, 'examples/packages/ui/index.txt', 'Example');
    commit(root, 'Edit only the example');
    expect(checkHasGitChanges({ name: 'ui', packageDir, root })).toBe(false);
    runGit(['tag', 'root-v1.0.0'], root);

    await writeFixture(root, 'README.md', 'Root change');
    expect(checkHasGitChanges({ name: 'root', packageDir: root, root })).toBe(false);
    commit(root, 'Edit the root');
    expect(checkHasGitChanges({ name: 'root', packageDir: root, root })).toBe(true);

    await writeFixture(root, 'packages/ui/index.txt', 'Updated');
    commit(root, 'Edit UI');
    runGit(['tag', 'admin-ui-v2.0.0'], root);
    expect(checkHasGitChanges({ name: 'ui', packageDir, root })).toBe(true);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('compares a package reached through a different path to the Git root', async () => {
  const fixture = await mkdtemp(path.join(os.tmpdir(), 'mvm-git-path-'));
  try {
    const root = path.join(fixture, 'repo');
    const alias = path.join(fixture, 'repo-alias');
    await writeFixture(root, 'app/index.txt', 'Original');
    runGit(['init', '-q'], root);
    commit(root, 'First release');
    runGit(['tag', 'app-v1.0.0'], root);
    await symlink(root, alias, 'junction');

    expect(checkHasGitChanges({ name: 'app', packageDir: path.join(alias, 'app'), root })).toBe(false);
  } finally {
    await rm(fixture, { force: true, recursive: true });
  }
});

test('uses only release tags reachable from the current Git commit', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mvm-git-release-'));
  try {
    const file = await writeFixture(root, 'packages/app/index.txt', 'Original');
    const config = { name: 'app', packageDir: path.dirname(file), root };
    runGit(['init', '-q'], root);
    expect(checkHasGitChanges(config)).toBe(true);

    commit(root, 'Initial commit');
    runGit(['tag', 'app-v1.0.0'], root);
    runGit(['switch', '-qc', 'other-release'], root);
    await writeFile(file, 'Updated');
    commit(root, 'Release on another branch');
    runGit(['tag', 'app-v2.0.0'], root);

    runGit(['switch', '-q', '-'], root);
    await writeFile(file, 'Updated');
    commit(root, 'Update on the current branch');
    expect(checkHasGitChanges(config)).toBe(true);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
