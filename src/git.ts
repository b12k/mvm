/* oxlint-disable node/no-sync -- The Git helpers back the synchronous CLI and API. */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

function runGit(args: Array<string>, cwd?: string) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function getRepoRootPath() {
  return path.resolve(runGit(['rev-parse', '--show-toplevel']).trim());
}

export { getRepoRootPath, runGit };
