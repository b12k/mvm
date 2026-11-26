import path from 'node:path';
import { rcompare, valid } from 'semver';

import type { Logger } from './log';

import { runGit } from './git';

export interface SkipConfig {
  log?: Logger | undefined;
  name: string;
  root: string;
  workspace: string;
}

export function skip(config: SkipConfig) {
  const { log, name, root, workspace } = config;
  log?.({ config });

  const workspacePath = path.relative(root, workspace);
  if (path.isAbsolute(workspacePath) || workspacePath === '..' || workspacePath.startsWith(`..${path.sep}`)) {
    throw new Error('The workspace must be inside the monorepo root.');
  }

  const prefix = `${name}-v`;
  const releases = runGit(['tag', '--list'], root)
    .split('\n')
    .flatMap((tag) => {
      if (!tag.startsWith(prefix)) return [];
      const version = tag.slice(prefix.length);
      return valid(version) === version && !version.includes('-') ? [{ tag, version }] : [];
    });
  const [latest] = releases.toSorted((first, second) => rcompare(first.version, second.version));
  if (!latest) {
    log?.({ message: 'no related tags found', skip: false });
    return false;
  }

  const workspaceName = workspacePath.split(path.sep).join('/');
  log?.({ latestTag: latest.tag, latestVersion: latest.version, workspaceName });

  const touchedFiles = runGit(['diff', '--name-only', '--no-renames', '-z', `${latest.tag}..HEAD`, '--'], root)
    .split('\0')
    .filter((file) => file !== '' && (workspaceName === '' || file.startsWith(`${workspaceName}/`)));

  if (touchedFiles.length > 0) {
    log?.({ message: 'files touched since last release', skip: false, touchedFiles });
    return false;
  }

  log?.({ message: 'no files touched since last release', skip: true });
  return true;
}
