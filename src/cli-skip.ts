#!/usr/bin/env node
import { program } from 'commander';
import path from 'node:path';

import { getRepoRootPath } from './git';
import { logJson } from './log';
import { readPackageJson } from './package-json';
import { skip } from './skip';

interface SkipOptions {
  name?: string;
  root?: string;
  silent?: boolean;
  verbose?: boolean;
  workspace?: string;
}

const args = program
  .option('-n, --name <name>', 'dependency / package name (like in package.json)')
  .option('-w, --workspace <path>', 'path to the workspace directory')
  .option('-r, --root <path>', 'path to the monorepo root directory')
  .option('-s, --silent', 'mute output to console')
  .option('-v, --verbose', 'enable debug output')
  .parse()
  .opts<SkipOptions>();

const name = args.name ?? readPackageJson('package.json').name;
if (!name) program.error('Specify --name or set it in package.json.');

const shouldSkip = skip({
  log: args.verbose ? logJson : undefined,
  name,
  root: args.root ? path.resolve(args.root) : getRepoRootPath(),
  workspace: path.resolve(args.workspace ?? process.cwd()),
});

if (!args.silent && !args.verbose) {
  process.stdout.write(`[mvm-skip] ${shouldSkip ? 'skip' : 'continue'}\n`);
}
process.exitCode = shouldSkip ? 0 : 1;
