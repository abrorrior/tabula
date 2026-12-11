import { CURRENT_VERSION } from './types';

type Step = (doc: Record<string, unknown>) => Record<string, unknown>;

const steps: Record<number, Step> = {
  // Version 2 adds the archive (decision 0006).
  1: (doc) => ({ ...doc, archive: { groups: [], tiles: [] } }),
};

export function migrate(
  raw: Record<string, unknown>,
  fromVersion: number,
): Record<string, unknown> {
  let doc = raw;
  for (let version = fromVersion; version < CURRENT_VERSION; version++) {
    const step = steps[version];
    if (!step) throw new Error(`Missing migration from version ${version}`);
    doc = step(doc);
  }
  return doc;
}
