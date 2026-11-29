import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { runGit } from '../src/git';

function commit(root: string, message: string) {
  runGit(['add', '.'], root);
  runGit(['-c', 'user.name=MVM Test', '-c', 'user.email=mvm@example.invalid', 'commit', '-qm', message], root);
}

function runMvm(cwd: string, ...args: Array<string>) {
  const cli = path.join(process.cwd(), 'src/cli.ts');
  const loader = import.meta.resolve('tsx');
  // oxlint-disable-next-line node/no-sync -- Capture the CLI output and exit code after it exits.
  return spawnSync(process.execPath, ['--import', loader, cli, ...args], { cwd, encoding: 'utf8' });
}

async function writeFixture(root: string, file: string, contents: string) {
  const filePath = path.join(root, file);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, contents);
  return filePath;
}

export { commit, runMvm, writeFixture };
