// The cleaned catalog as a CSV, built from results.json at build time.
// Same columns as the input export plus the two the pipeline added, in the
// formats Magento's importer expects, and two review columns at the end.
import { products, reviewReasons, type Product } from './results';

export const RESULT_FILE = 'magento_clean_output.csv';

export const RESULT_COLUMNS = [
  'sku', 'product_type', 'parent_sku', 'name', 'color', 'size', 'material', 'price', 'weight', 'product_online',
  'categories', 'description', 'short_description', 'meta_title', 'meta_description', 'meta_keywords',
  'pipeline_status', 'review_reason',
] as const;

/** Dropped duplicates are not part of the result. */
export const resultProducts = products.filter((p) => p.status !== 'dropped');

/** One product as export cells: decimal point, weight in kg as a number, online as 1/0. */
export function resultRow(p: Product): Record<(typeof RESULT_COLUMNS)[number], string> {
  const f = p.final;
  const weight = f.weight as { value: number; unit: string } | null;
  const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  return {
    sku: str(f.sku),
    product_type: str(f.product_type),
    parent_sku: str(f.parent_sku),
    name: str(f.name),
    color: str(f.color),
    size: str(f.size),
    material: str(f.material),
    price: typeof f.price === 'number' ? f.price.toFixed(2) : '',
    weight: weight ? String(weight.value) : '',
    product_online: f.product_online === true ? '1' : f.product_online === false ? '0' : '',
    categories: str(f.categories),
    description: str(f.description),
    short_description: str(f.short_description),
    meta_title: str(f.meta_title),
    meta_description: str(f.meta_description),
    meta_keywords: str(f.meta_keywords),
    pipeline_status: p.status === 'review' ? 'review' : 'ok',
    review_reason: reviewReasons(p).join('; '),
  };
}

const quote = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function resultCsv(): string {
  const lines = [RESULT_COLUMNS.join(',')];
  for (const p of resultProducts) {
    const r = resultRow(p);
    lines.push(RESULT_COLUMNS.map((c) => quote(r[c])).join(','));
  }
  return lines.join('\n') + '\n';
}
