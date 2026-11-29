#!/usr/bin/env node
import { CommanderError, program } from 'commander';

import { changed, pin, propagate, seal, unpin } from './index';

interface ChangedOptions extends ErrorOptions {
  artifacts?: boolean;
  git?: boolean;
}

interface ErrorOptions extends NameOptions {
  error?: boolean;
}

interface NameOptions {
  name?: string;
}

type PinOptions = ErrorOptions & NonNullable<Parameters<typeof pin>[0]>;

interface PropagateOptions extends NameOptions {
  version?: string;
}

const LOCK_ERROR_OPTION = ['-e, --error', 'exit with code 1 if mvm.lock is missing or no file changed'] as const;

function getResultCode(hasChanges: boolean) {
  return hasChanges ? 0 : 1;
}

async function handleChanged(args: ChangedOptions) {
  const gitSource = args.git && !args.artifacts ? 'git' : undefined;
  const source = args.artifacts && !args.git ? 'artifacts' : gitSource;
  const hasChanges = await changed({ name: args.name, source });
  const result = getResultCode(hasChanges);
  if (args.error) process.exitCode = result;
  else process.stdout.write(`${result}\n`);
}

function reportMutation(hasChanges: boolean | undefined, error?: boolean) {
  if (!error) return;
  if (hasChanges === undefined) process.stderr.write('No mvm.lock found for the selected package.\n');
  process.exitCode = getResultCode(hasChanges ?? false);
}

program.name('mvm').description('Monorepo Versions Manager').helpCommand(false).exitOverride();

program
  .command('propagate')
  .description('record a released version in downstream mvm.lock files')
  .option('-n, --name <name>', 'package name (defaults to the current package)')
  .option('-v, --version <version>', 'version to record (defaults to the package.json version)')
  .action(({ name, version }: PropagateOptions) => propagate(name, version));

program
  .command('seal')
  .description('record the hash of the package artifacts in its mvm.lock')
  .option('-n, --name <name>', 'package name (defaults to the current package)')
  .action(({ name }: NameOptions) => seal(name));

program
  .command('changed')
  .description('report 0 if Git or artifacts changed since the last release, or 1 otherwise')
  .option('-g, --git', 'compare workspace files with the last Git release tag')
  .option('-a, --artifacts', 'compare artifacts with the hash saved in mvm.lock')
  .option('-e, --error', 'use the result as the exit code instead of printing it')
  .option('-n, --name <name>', 'package name (defaults to the current package)')
  .action(handleChanged);

program
  .command('pin')
  .description('apply dependency versions from mvm.lock to package.json')
  .option('-n, --name <name>', 'package name (defaults to the current package)')
  .option('-r, --range <range>', 'version range: exact, ^ or ~')
  .option(...LOCK_ERROR_OPTION)
  .action(async ({ error, name, range }: PinOptions) => reportMutation(await pin({ name, range }), error));

program
  .command('unpin')
  .description('restore dependency placeholders from mvm.lock')
  .option('-n, --name <name>', 'package name (defaults to the current package)')
  .option(...LOCK_ERROR_OPTION)
  .action(async ({ error, name }: ErrorOptions) => reportMutation(await unpin(name), error));

try {
  await program.parseAsync();
} catch (error) {
  if (error instanceof CommanderError) {
    process.exitCode = error.exitCode === 0 ? 0 : 1;
  } else {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
