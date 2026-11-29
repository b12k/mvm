/* oxlint-disable node/no-sync -- The checks use a single Git commit as their comparison point. */
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { rcompare, valid } from 'semver';

interface GitChangeParams {
  name: string;
  packageDir: string;
  root: string;
}

function runGit(args: Array<string>, cwd?: string) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' });
}

function checkHasGitChanges({ name, packageDir, root }: GitChangeParams) {
  const workspacePath = path.relative(realpathSync.native(root), realpathSync.native(packageDir));
  if (path.isAbsolute(workspacePath) || workspacePath === '..' || workspacePath.startsWith(`..${path.sep}`)) {
    throw new Error('The package must be inside the Git repository.');
  }

  const head = runGit(['rev-parse', '--revs-only', 'HEAD'], root).trim();
  if (!head) return true;

  const prefix = `${name}-v`;
  const releases = runGit(['tag', '--list', '--merged', head, '--', `${prefix}*`], root)
    .split('\n')
    .flatMap((tag) => {
      if (!tag.startsWith(prefix)) return [];
      const version = tag.slice(prefix.length);
      return valid(version) === version && !version.includes('-') ? [{ tag, version }] : [];
    });
  const [latest] = releases.toSorted((first, second) => rcompare(first.version, second.version));
  if (!latest) return true;

  const workspacePaths = workspacePath ? [`:(literal)${workspacePath.split(path.sep).join('/')}`] : [];
  const result = spawnSync(
    'git',
    ['diff', '--quiet', '--no-renames', `refs/tags/${latest.tag}..${head}`, '--', ...workspacePaths],
    { cwd: root, encoding: 'utf8' },
  );
  if (result.error) throw result.error;
  if (result.status === 0 || result.status === 1) return result.status === 1;
  throw new Error(result.stderr.trim() || 'Could not compare the package with its release tag.');
}

function findRepoRootPath(cwd = process.cwd()) {
  const { status, stdout } = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' });
  return status === 0 ? path.resolve(cwd, stdout.trim()) : undefined;
}

function getRepoRootPath(cwd = process.cwd()) {
  const root = findRepoRootPath(cwd);
  if (!root) throw new Error('Run MVM inside a Git repository.');
  return root;
}

async function listGitFiles(cwd: string, ...pathspecs: Array<string>) {
  const args = ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', '--', ...pathspecs];
  const { stdout } = await promisify(execFile)('git', args, { cwd, encoding: 'utf8' });
  return stdout.split('\0').filter(Boolean);
}

export { checkHasGitChanges, findRepoRootPath, getRepoRootPath, listGitFiles, runGit };
