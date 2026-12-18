import type { Change, Issue, Record_, Stage, Value } from '../types.ts';
import { CATEGORIES, COLORS, MATERIALS, SIZES } from '../vocabulary.ts';

/** Attribute columns and what counts as a valid value in each. */
const ATTRS: Record<'color' | 'size' | 'material', (v: string) => boolean> = {
  color: (v) => (COLORS as readonly string[]).includes(v),
  size: (v) => (SIZES as readonly string[]).includes(v),
  material: (v) => v.split(',').every((m) => (MATERIALS as readonly string[]).includes(m.trim())),
};
type Attr = keyof typeof ATTRS;
const ATTR_NAMES = Object.keys(ATTRS) as Attr[];

const isEmpty = (v: Value | undefined) => v === '' || v === null || v === undefined;
const show = (v: Value) => (v !== null && typeof v === 'object' ? `${v.value} ${v.unit}` : String(v));

/** Fixes made in prepare(), handed out by apply(). */
const fixes = new Map<number, { changes: Change[]; issues: Issue[] }>();
const bySku = new Map<string, Record_>();
const childrenOf = new Map<string, Record_[]>();

/**
 * A value that is invalid in its own column but valid in another one sits in
 * the wrong column ("XS" in material). Move it, or drop it if the right column
 * already holds the same value.
 */
function fixWrongColumns(rec: Record_): { changes: Change[]; issues: Issue[] } {
  const changes: Change[] = [];
  const issues: Issue[] = [];
  const cur = rec.current;
  for (const field of ATTR_NAMES) {
    const v = cur[field];
    if (typeof v !== 'string' || v === '' || ATTRS[field](v)) continue;
    const target = ATTR_NAMES.find((t) => t !== field && ATTRS[t](v));
    if (!target) continue; // simply invalid; reported by the checks below
    if (isEmpty(cur[target])) {
      cur[target] = v;
      cur[field] = '';
      changes.push({ field, before: v, after: '', rules: ['move-to-correct-column'] });
      changes.push({ field: target, before: '', after: v, rules: ['move-to-correct-column'] });
    } else if (cur[target] === v) {
      cur[field] = '';
      changes.push({ field, before: v, after: '', rules: ['remove-misplaced-duplicate'] });
    } else {
      issues.push({ stage: 7, field, message: `${JSON.stringify(v)} belongs in ${target}, which already holds ${JSON.stringify(cur[target])}` });
    }
  }
  return { changes, issues };
}

/** Stage 7: final checks. Repairs what is unambiguous, flags the rest for a human. */
export const validate: Stage = {
  stage: 7,
  name: 'Validierung & Ausgabe',

  async prepare(records) {
    const alive = records.filter((r) => !r.dropped);
    for (const rec of alive) fixes.set(rec.row, fixWrongColumns(rec));
    for (const rec of alive) {
      const sku = String(rec.current.sku);
      if (!bySku.has(sku)) bySku.set(sku, rec);
      const parent = rec.current.parent_sku;
      if (typeof parent === 'string' && parent) childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), rec]);
    }
    // A cleared material column can now take the parent's material.
    for (const rec of alive) {
      const parent = bySku.get(String(rec.current.parent_sku ?? ''));
      const pm = parent?.current.material;
      const fix = fixes.get(rec.row)!;
      if (parent && rec.current.material === '' && typeof pm === 'string' && pm !== '' && fix.changes.some((c) => c.field === 'material')) {
        rec.current.material = pm;
        fix.changes.push({ field: 'material', before: '', after: pm, rules: ['inherit-from-parent'] });
      }
    }
  },

  apply(rec) {
    const { changes, issues } = fixes.get(rec.row) ?? { changes: [], issues: [] };
    const cur = rec.current;
    // One finding per field is enough: earlier stages may already have flagged it.
    const flagged = new Set([...rec.issues, ...issues].map((i) => i.field));
    const flag = (field: string, message: string) => {
      if (flagged.has(field)) return;
      flagged.add(field);
      issues.push({ stage: 7, field, message });
    };

    // Required fields.
    const isChild = cur.product_type === 'simple';
    const required = ['sku', 'name', 'price', 'weight', 'categories', 'product_type',
      'meta_title', 'meta_description', 'meta_keywords', 'short_description',
      ...(isChild ? ['parent_sku', 'color', 'size'] : ['description'])];
    for (const field of required) if (isEmpty(cur[field])) flag(field, 'required field is empty');

    // Allowed values and ranges.
    for (const field of ATTR_NAMES) {
      const v = cur[field];
      if (typeof v === 'string' && v !== '' && !ATTRS[field](v)) flag(field, `${JSON.stringify(v)} is not an allowed ${field}`);
    }
    if (typeof cur.categories === 'string' && cur.categories && !(CATEGORIES as readonly string[]).includes(cur.categories))
      flag('categories', `${JSON.stringify(cur.categories)} is not in the category tree`);
    if (typeof cur.price === 'number' && cur.price <= 0) flag('price', `price ${cur.price} is not positive`);
    if (cur.weight && typeof cur.weight === 'object' && cur.weight.value <= 0) flag('weight', 'weight is not positive');

    // Variant links.
    const sku = String(cur.sku);
    if (isChild) {
      const parent = bySku.get(String(cur.parent_sku));
      if (!parent || parent.current.product_type !== 'configurable')
        flag('parent_sku', `parent ${String(cur.parent_sku)} is missing or not configurable`);
      // Two rows for the same variant: show the human exactly where they differ.
      const twins = (childrenOf.get(String(cur.parent_sku)) ?? []).filter(
        (o) => o !== rec && o.current.color === cur.color && o.current.size === cur.size && !isEmpty(cur.color),
      );
      for (const o of twins) {
        const diff = Object.keys(cur)
          .filter((k) => JSON.stringify(cur[k]) !== JSON.stringify(o.current[k]))
          .map((k) => `${k} ${show(cur[k])} ≠ ${show(o.current[k])}`);
        issues.push({ stage: 7, field: 'sku', message: `same variant as row ${o.row}: ${diff.join(', ') || 'no difference'}` });
      }
    } else if (!(childrenOf.get(sku)?.length)) {
      flag('sku', 'configurable product has no variants');
    }

    return { changes, issues };
  },
};
