import { loadGenerated, requestGenerated } from '../generated.ts';
import type { Change, Issue, Stage } from '../types.ts';
import { ALIASES, VOCAB } from '../vocabulary.ts';

type Field = keyof typeof VOCAB;
const FIELDS = Object.keys(VOCAB) as Field[];
const FILE = 'stage3-values.json';

/** Deterministic match: exact canonical value, case variant, or known alias. */
function matchRule(field: Field, raw: string): { value: string; rule: string } | undefined {
  const vocab: readonly string[] = VOCAB[field];
  if (vocab.includes(raw)) return { value: raw, rule: 'already-canonical' };
  const ci = vocab.find((v) => v.toLowerCase() === raw.toLowerCase());
  if (ci) return { value: ci, rule: 'case-normalize' };
  const alias = ALIASES[field][raw.toLowerCase()];
  if (alias) return { value: alias, rule: 'alias-table' };
  return undefined;
}

/** Generated answers for values no rule could map: field -> raw -> canonical, or null for "no clear match". */
const generated = loadGenerated<Record<string, string | null>>(FILE);

/** Stage 3: map color/size spellings to the canonical vocabulary. Rules first, generated mapping for the leftovers. */
export const standardize: Stage = {
  stage: 3,
  name: 'Werte-Standardisierung',
  apply(rec) {
    const changes: Change[] = [];
    const issues: Issue[] = [];
    for (const field of FIELDS) {
      const before = rec.current[field];
      if (typeof before !== 'string' || before === '') continue;

      const ruled = matchRule(field, before);
      if (ruled) {
        if (ruled.value !== before) {
          rec.current[field] = ruled.value;
          changes.push({ field, before, after: ruled.value, rules: [ruled.rule] });
        }
        continue;
      }

      const answers = generated[field] ?? {};
      if (!(before in answers)) {
        requestGenerated(FILE, `${field}:${before}`, { field, raw: before, options: VOCAB[field] });
        issues.push({ stage: 3, field, message: `no mapping for ${JSON.stringify(before)} yet` });
        continue;
      }
      const value = answers[before];
      if (value === null || !(VOCAB[field] as readonly string[]).includes(value)) {
        issues.push({ stage: 3, field, message: `no canonical ${field} for ${JSON.stringify(before)}` });
        continue;
      }
      rec.current[field] = value;
      changes.push({ field, before, after: value, rules: ['ai-map-to-vocabulary'] });
    }
    return { changes, issues };
  },
};
