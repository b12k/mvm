import { cosmiconfig } from 'cosmiconfig';

import { findRepoRootPath } from './git';
import { checkIsJsonObject } from './json';

const CONFIG_EXTENSIONS = ['js', 'ts', 'mjs', 'cjs', 'mts', 'cts', 'json', 'yaml', 'yml'];

interface MvmConfig {
  artifacts?: Array<string>;
  pinRange?: PinRange;
}

type PinRange = '^' | 'exact' | '~';

function checkIsPinRange(range: unknown): range is PinRange {
  return range === 'exact' || range === '^' || range === '~';
}

function defineConfig(config: MvmConfig) {
  return config;
}

async function loadConfig(packageDir: string) {
  const result = await cosmiconfig('mvm', {
    searchPlaces: CONFIG_EXTENSIONS.map((extension) => `mvm.config.${extension}`),
    searchStrategy: 'none',
  }).search(packageDir);
  const config: unknown = result?.config;
  const isConfigObject = checkIsJsonObject(config);
  if (result && !isConfigObject) throw new Error(`Expected a configuration object in ${result.filepath}.`);
  return isConfigObject ? config : undefined;
}

async function loadPackageConfig(packageDir: string, root?: string) {
  const localConfig = await loadConfig(packageDir);
  const fallbackRoot = localConfig === undefined ? (root ?? findRepoRootPath(packageDir)) : undefined;
  return fallbackRoot && fallbackRoot !== packageDir ? loadConfig(fallbackRoot) : localConfig;
}

export type { MvmConfig, PinRange };
export { checkIsPinRange, defineConfig, loadConfig, loadPackageConfig };
