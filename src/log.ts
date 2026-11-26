export type Logger = (entry: Record<string, unknown>) => void;

export function logJson(entry: Record<string, unknown>) {
  process.stdout.write(`${JSON.stringify(entry, undefined, 2)}\n`);
}
