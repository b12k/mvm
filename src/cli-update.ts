#!/usr/bin/env node
import { program } from 'commander';
import path from 'node:path';

import { getRepoRootPath } from './git';
import { logJson } from './log';
import { readPackageJson } from './package-json';
import { update } from './update';

interface UpdateOptions {
  name?: string;
  root?: string;
  verbose?: boolean;
  version?: string;
}

const args = program
  .option('-n, --name <name>', 'dependency / package name (like in package.json)')
  .option('-v, --version <version>', 'dependency / package version (like in package.json)')
  .option('-r, --root <path>', 'path to the monorepo root directory')
  .option('--verbose', 'enable debug output')
  .parse()
  .opts<UpdateOptions>();

const packageJson = args.name && args.version ? undefined : readPackageJson('package.json');
const name = args.name ?? packageJson?.name;
const version = args.version ?? packageJson?.version;
if (!name || !version) program.error('Specify --name and --version or set them in package.json.');

update({
  log: args.verbose ? logJson : undefined,
  name,
  root: args.root ? path.resolve(args.root) : getRepoRootPath(),
  version,
});
