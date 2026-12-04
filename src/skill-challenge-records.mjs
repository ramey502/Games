import { SKILLS } from './skill-challenges.mjs';

export const SKILL_RECORD_KEY = 'one-more-skill-challenges-v1';

export function createSkillRecords(storage) {
  const records = new Map();
  try {
    const save = storage.read();
    for (const config of SKILLS) {
      const record = save?.version === 1 ? save.records?.[config.id] : null;
      if (
        record?.version === config.version &&
        Number.isSafeInteger(record.count) &&
        record.count > 0 &&
        Number.isSafeInteger(record.best) &&
        record.best >= 0
      )
        records.set(config.id, { ...record });
    }
  } catch {}
  return {
    get(id) {
      return records.get(id) ?? null;
    },
    complete(config, score) {
      const previous = records.get(config.id);
      records.set(config.id, {
        version: config.version,
        count: Math.min(Number.MAX_SAFE_INTEGER, (previous?.count ?? 0) + 1),
        best: Math.max(previous?.best ?? 0, score),
      });
      try {
        storage.write({ version: 1, records: Object.fromEntries(records) });
        return true;
      } catch {
        return false;
      }
    },
  };
}
