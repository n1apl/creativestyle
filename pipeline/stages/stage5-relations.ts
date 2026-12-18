import { loadGenerated, requestGenerated } from '../generated.ts';
import type { Change, Issue, Record_, Stage } from '../types.ts';
import { CATEGORIES } from '../vocabulary.ts';
import { parseVariantSku } from './stage4-extract.ts';

const FILE = 'stage5-categories.json';
const ROOT = 'Default Category';

/** Generated: raw category path -> canonical path from the category tree (null = no clear match). */
const generated = loadGenerated<string | null>(FILE);

/** "Men > Tops > Jackets", "Men>Tops>Jackets" -> "Default Category/Men/Tops/Jackets" */
function normalizePath(raw: string): string {
  const segs = raw.split(/\s*[/>]\s*/).filter(Boolean);
  if (segs[0] === ROOT) segs.shift();
  return [ROOT, ...segs].join('/');
}

const isCategory = (p: string) => (CATEGORIES as readonly string[]).includes(p);

/** SKU -> configurable parent record, filled in prepare(). */
const parents = new Map<string, Record_>();
/** Row numbers of exact duplicates to drop, and of SKUs that occur with conflicting data. */
const exactDuplicates = new Set<number>();
const conflictingSkus = new Set<string>();
/** SKU -> other SKUs that are probably the same product with a typo. */
const nearDuplicates = new Map<string, string[]>();

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** Stage 5: variant -> parent links, one category tree, duplicates. */
export const relations: Stage = {
  stage: 5,
  name: 'Beziehungen & Dubletten',

  async prepare(records) {
    const bySku = new Map<string, Record_[]>();
    for (const rec of records) {
      const sku = String(rec.current.sku);
      bySku.set(sku, [...(bySku.get(sku) ?? []), rec]);
      if (!sku.includes('-')) parents.set(sku, rec);
    }
    // Near-duplicates: SKUs of the same parent and size that differ by a typo ("MH01-XS-Gry" vs "MH01-XS-Gray").
    // Two well-formed variant SKUs are distinct products even when close ("MH01-XS-Red" vs "MH01-S-Red").
    const skus = [...bySku.keys()];
    for (const a of skus) {
      for (const b of skus) {
        const [pa, sa] = a.split('-');
        const [pb, sb] = b.split('-');
        if (a < b && pa === pb && sa === sb && editDistance(a, b) <= 2 && !(parseVariantSku(a) && parseVariantSku(b))) {
          nearDuplicates.set(a, [...(nearDuplicates.get(a) ?? []), b]);
          nearDuplicates.set(b, [...(nearDuplicates.get(b) ?? []), a]);
        }
      }
    }

    for (const [sku, group] of bySku) {
      if (group.length < 2) continue;
      const first = JSON.stringify(group[0].current);
      for (const rec of group.slice(1)) {
        if (JSON.stringify(rec.current) === first) exactDuplicates.add(rec.row);
        else conflictingSkus.add(sku);
      }
    }
  },

  apply(rec) {
    const changes: Change[] = [];
    const issues: Issue[] = [];
    const cur = rec.current;
    const sku = String(cur.sku);

    if (exactDuplicates.has(rec.row)) {
      rec.dropped = 'exact duplicate';
      return { changes: [{ field: 'sku', before: sku, after: null, rules: ['drop-exact-duplicate'] }] };
    }
    if (conflictingSkus.has(sku)) {
      issues.push({ stage: 5, field: 'sku', message: 'SKU occurs more than once with different data' });
    }
    const similar = nearDuplicates.get(sku);
    if (similar) {
      issues.push({ stage: 5, field: 'sku', message: `possible duplicate of ${similar.join(', ')} (SKU typo?)` });
    }

    // Rules: variant -> configurable parent by SKU prefix.
    const isChild = sku.includes('-');
    const prefix = sku.split('-')[0];
    const type = isChild ? 'simple' : 'configurable';
    changes.push({ field: 'product_type', before: null, after: type, rules: ['type-from-sku'] });
    cur.product_type = type;
    if (isChild) {
      const parent = parents.get(prefix);
      if (!parent) {
        issues.push({ stage: 5, field: 'parent_sku', message: `no configurable parent ${prefix} in the export` });
      } else {
        cur.parent_sku = prefix;
        changes.push({ field: 'parent_sku', before: null, after: prefix, rules: ['link-parent-by-sku-prefix'] });
        if (cur.material === '' && typeof parent.current.material === 'string' && parent.current.material !== '') {
          cur.material = parent.current.material;
          changes.push({ field: 'material', before: '', after: cur.material, rules: ['inherit-from-parent'] });
        }
      }
    }

    // Rules: one path format. Generated: translations and typos mapped onto the tree.
    const raw = cur.categories;
    if (typeof raw === 'string' && raw !== '') {
      const normalized = normalizePath(raw);
      let after: string | undefined;
      let rule = 'normalize-category-path';
      if (isCategory(normalized)) {
        after = normalized;
      } else if (!(raw in generated)) {
        requestGenerated(FILE, raw, { raw, tree: CATEGORIES });
        issues.push({ stage: 5, field: 'categories', message: `no mapping for ${JSON.stringify(raw)} yet` });
      } else if (generated[raw] && isCategory(generated[raw])) {
        after = generated[raw];
        rule = 'ai-match-category';
      } else {
        issues.push({ stage: 5, field: 'categories', message: `${JSON.stringify(raw)} matches no category` });
      }
      if (after && after !== raw) {
        cur.categories = after;
        changes.push({ field: 'categories', before: raw, after, rules: [rule] });
      }
    }
    return { changes, issues };
  },
};
