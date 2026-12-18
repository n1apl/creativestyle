import { loadGenerated, requestGenerated } from '../generated.ts';
import type { Change, Issue, Stage } from '../types.ts';
import { COLORS, MATERIALS, SIZES } from '../vocabulary.ts';

const FILE = 'stage4-material.json';

/**
 * Generated per product (by SKU): the materials the description names, plus the
 * exact sentence fragment it was read from. An empty list means the text does not say.
 */
type MaterialAnswer = { material: string[]; evidence: string | null };
const generated = loadGenerated<MaterialAnswer>(FILE);

/** "MH01-XS-Black" -> { size: "XS", color: "Black" } (Magento's configurable child SKU pattern). */
export function parseVariantSku(sku: string): { size: string; color: string } | undefined {
  const m = /^[A-Z0-9]+-([A-Z]+)-([A-Za-z]+)$/.exec(sku);
  if (!m) return undefined;
  const size = (SIZES as readonly string[]).find((s) => s === m[1].toUpperCase());
  const color = (COLORS as readonly string[]).find((c) => c.toLowerCase() === m[2].toLowerCase());
  return size && color ? { size, color } : undefined;
}

export function plainText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Stage 4: move attributes that hide in SKU and description into their own fields. */
export const extract: Stage = {
  stage: 4,
  name: 'Attribut-Extraktion',
  apply(rec) {
    const changes: Change[] = [];
    const issues: Issue[] = [];
    const cur = rec.current;

    // Rules: color/size from the variant SKU.
    const variant = typeof cur.sku === 'string' ? parseVariantSku(cur.sku) : undefined;
    if (!variant && String(cur.sku).includes('-')) {
      issues.push({ stage: 4, field: 'sku', message: `variant SKU ${cur.sku} does not match PARENT-SIZE-COLOR` });
    }
    if (variant) {
      for (const field of ['size', 'color'] as const) {
        const before = cur[field];
        if (before === '' || before == null) {
          cur[field] = variant[field];
          changes.push({ field, before, after: variant[field], rules: ['extract-from-sku'] });
        } else if (before !== variant[field]) {
          issues.push({ stage: 4, field, message: `${field} ${JSON.stringify(before)} contradicts SKU ${cur.sku}` });
        }
      }
    }

    // Generated: material from the free-text description.
    const desc = typeof cur.description === 'string' ? plainText(cur.description) : '';
    if (desc && cur.material === '' && typeof cur.sku === 'string') {
      const answer = generated[cur.sku];
      if (!answer) {
        requestGenerated(FILE, cur.sku, { name: cur.name, description: desc, options: MATERIALS });
        issues.push({ stage: 4, field: 'material', message: 'no extraction result yet' });
      } else if (answer.material.length === 0) {
        issues.push({ stage: 4, field: 'material', message: 'description names no material' });
      } else if (answer.material.some((m) => !(MATERIALS as readonly string[]).includes(m))) {
        issues.push({ stage: 4, field: 'material', message: `unknown material in ${JSON.stringify(answer.material)}` });
      } else if (!answer.evidence || !desc.toLowerCase().includes(answer.evidence.toLowerCase())) {
        // Guard against invented values: the quoted evidence must really be in the text.
        issues.push({ stage: 4, field: 'material', message: `evidence not found in description: ${JSON.stringify(answer.evidence)}` });
      } else {
        const after = answer.material.join(', ');
        cur.material = after;
        changes.push({ field: 'material', before: '', after, rules: ['ai-extract-from-description'] });
      }
    }
    return { changes, issues };
  },
};
