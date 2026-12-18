import { loadGenerated, requestGenerated } from '../generated.ts';
import type { Change, Issue, Record_, Stage, Value } from '../types.ts';
import { COLORS_DE } from '../vocabulary.ts';
import { plainText } from './stage4-extract.ts';

const FILE = 'stage6-enrichment.json';
const FIELDS = ['meta_title', 'meta_description', 'meta_keywords', 'short_description'] as const;
type Field = (typeof FIELDS)[number];
type Copy = Record<Field, string>;

/**
 * Generated per configurable product (by SKU): German storefront copy, plus the
 * passages of the existing description it is based on. The copy may only say
 * what those passages say; the script checks each passage is really there.
 */
type Generated = Copy & { sources: string[] };
const generated = loadGenerated<Generated>(FILE);

/**
 * Fields the copy is written from. An open issue on one of them blocks generation.
 * (Material is optional: "description names no material" must not block.)
 */
const SOURCE_FIELDS = ['name', 'categories', 'description'];

/** Limits that search engines and Magento's admin hints use, and the grounding check. */
function checkCopy(c: Generated, description: string): string[] {
  const problems: string[] = [];
  if (!c.sources?.length) problems.push('no source passages from the description');
  const text = description.toLowerCase();
  for (const s of c.sources ?? []) {
    if (!text.includes(s.toLowerCase())) problems.push(`source not in description: ${JSON.stringify(s)}`);
  }
  if (c.meta_title.length > 60) problems.push(`meta_title is ${c.meta_title.length} chars (max 60)`);
  if (c.meta_description.length < 70 || c.meta_description.length > 160)
    problems.push(`meta_description is ${c.meta_description.length} chars (70-160)`);
  const kw = c.meta_keywords.split(',').map((k) => k.trim()).filter(Boolean);
  if (kw.length < 3 || kw.length > 10) problems.push(`${kw.length} meta_keywords (3-10)`);
  if (c.short_description.length < 50 || c.short_description.length > 400)
    problems.push(`short_description is ${c.short_description.length} chars (50-400)`);
  return problems;
}

const parents = new Map<string, Record_>();

/** Stage 6: fill empty SEO and teaser fields, on clean data only. */
export const enrich: Stage = {
  stage: 6,
  name: 'Anreicherung',

  async prepare(records) {
    for (const rec of records) if (rec.current.product_type === 'configurable') parents.set(String(rec.current.sku), rec);
  },

  apply(rec) {
    const changes: Change[] = [];
    const issues: Issue[] = [];
    const cur = rec.current;
    const parentSku = cur.product_type === 'configurable' ? String(cur.sku) : String(cur.parent_sku ?? '');
    const parent = parents.get(parentSku);
    if (!parent) {
      issues.push({ stage: 6, field: 'meta_title', message: 'no configurable parent to write copy from' });
      return { changes, issues };
    }

    const blocking = parent.issues.filter((i) => SOURCE_FIELDS.includes(i.field));
    if (blocking.length) {
      issues.push({ stage: 6, field: 'meta_title', message: `parent source data unresolved: ${blocking[0].message}` });
      return { changes, issues };
    }

    const copy = generated[parentSku];
    if (!copy) {
      if (rec === parent) {
        requestGenerated(FILE, parentSku, {
          name: parent.current.name,
          category: String(parent.current.categories).split('/').pop(),
          material: parent.current.material || null,
          description: plainText(String(parent.current.description)),
        });
      }
      issues.push({ stage: 6, field: 'meta_title', message: 'no generated copy yet' });
      return { changes, issues };
    }
    const problems = checkCopy(copy, plainText(String(parent.current.description)));
    if (problems.length) {
      issues.push({ stage: 6, field: 'meta_title', message: `generated copy rejected: ${problems.join('; ')}` });
      return { changes, issues };
    }

    // Variants reuse the parent's copy; only the title names the variant.
    let values: Copy = copy;
    // `sources` is evidence for review, not a product field.
    let rule = 'ai-generate-copy';
    if (rec !== parent) {
      if (!cur.color || !cur.size) {
        issues.push({ stage: 6, field: 'meta_title', message: 'variant has no color/size to name in its title' });
        return { changes, issues };
      }
      const colorDe = COLORS_DE[cur.color as keyof typeof COLORS_DE] ?? String(cur.color);
      values = {
        ...copy,
        meta_title: `${parent.current.name} in ${colorDe}, Größe ${cur.size}`,
        meta_keywords: `${copy.meta_keywords}, ${colorDe}`,
      };
      rule = 'derive-from-parent-copy';
    }

    for (const field of FIELDS) {
      const before: Value = cur[field];
      if (before !== '') continue; // never overwrite existing shop content
      cur[field] = values[field];
      changes.push({ field, before, after: values[field], rules: [rule] });
    }
    return { changes, issues };
  },
};
