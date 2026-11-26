function checkIsJsonObject(entry: unknown): entry is Record<string, unknown> {
  return typeof entry === 'object' && Boolean(entry) && !Array.isArray(entry);
}

function parseJsonObject(contents: string, file: string) {
  const entry: unknown = JSON.parse(contents.startsWith('\uFEFF') ? contents.slice(1) : contents);
  if (!checkIsJsonObject(entry)) throw new Error(`Expected a JSON object in ${file}.`);
  return entry;
}

export { checkIsJsonObject, parseJsonObject };
