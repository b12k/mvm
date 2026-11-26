/* oxlint-disable node/no-sync -- Both public operations use synchronous manifest reads. */
import { readFileSync } from 'node:fs';

import { checkIsJsonObject, parseJsonObject } from './json';

function readPackageJson(file: string) {
  const { dependencies, devDependencies, name, version } = parseJsonObject(readFileSync(file, 'utf8'), file);
  return {
    dependencies: checkIsJsonObject(dependencies) ? dependencies : undefined,
    devDependencies: checkIsJsonObject(devDependencies) ? devDependencies : undefined,
    name: typeof name === 'string' ? name : undefined,
    version: typeof version === 'string' ? version : undefined,
  };
}

export { readPackageJson };
