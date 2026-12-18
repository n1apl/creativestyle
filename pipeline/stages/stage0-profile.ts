import type { Product } from '../types.ts';

export type ColumnProfile = {
  column: string;
  empty: number;
  distinct: number;
  /** Value "shapes": digit runs -> 9, letter runs -> a, so "52 EUR" and "60 EUR" share "9 a". */
  shapes: { shape: string; count: number; example: string }[];
  /** All values with counts, only for low-cardinality columns. */
  values?: { value: string; count: number }[];
  leadingOrTrailingSpace: number;
  doubleSpace: number;
  htmlEntities: number;
  /** Groups of values that only differ by case (Black/black). Synonyms like BLK are stage 3's job. */
  caseVariants: string[][];
};

export type Profile = {
  rows: number;
  columns: ColumnProfile[];
};

const shapeOf = (v: string): string =>
  v.length > 40 ? `<text ${v.length < 200 ? 'short' : 'long'}>` : v.replace(/\d+/g, '9').replace(/[A-Za-z]+/g, 'a');

const countBy = (vs: string[]) => {
  const m = new Map<string, number>();
  for (const v of vs) m.set(v, (m.get(v) ?? 0) + 1);
  return m;
};

/** Stage 0: describe the data, change nothing. */
export function profile(columns: string[], rows: Product[]): Profile {
  return {
    rows: rows.length,
    columns: columns.map((column) => {
      const values = rows.map((r) => String(r[column] ?? ''));
      const nonEmpty = values.filter((v) => v.trim() !== '');

      const shapes = new Map<string, { count: number; example: string }>();
      for (const v of nonEmpty) {
        const s = shapeOf(v);
        const entry = shapes.get(s) ?? { count: 0, example: v };
        entry.count++;
        shapes.set(s, entry);
      }

      const byLower = new Map<string, Set<string>>();
      for (const v of nonEmpty) {
        const key = v.trim().toLowerCase();
        if (!byLower.has(key)) byLower.set(key, new Set());
        byLower.get(key)!.add(v.trim());
      }

      return {
        column,
        empty: values.length - nonEmpty.length,
        distinct: new Set(nonEmpty).size,
        shapes: [...shapes.entries()]
          .map(([shape, e]) => ({ shape, ...e }))
          .sort((a, b) => b.count - a.count),
        values:
          new Set(nonEmpty).size <= 12
            ? [...countBy(nonEmpty)].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count)
            : undefined,
        leadingOrTrailingSpace: nonEmpty.filter((v) => v !== v.trim()).length,
        doubleSpace: nonEmpty.filter((v) => / {2,}/.test(v)).length,
        htmlEntities: nonEmpty.filter((v) => /&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(v)).length,
        caseVariants: [...byLower.values()].filter((s) => s.size > 1).map((s) => [...s]),
      };
    }),
  };
}

export function printProfile(p: Profile): void {
  console.log(`\n=== Stage 0: Profiling (${p.rows} rows, no changes) ===`);
  for (const c of p.columns) {
    const flags = [
      c.empty && `${c.empty} empty`,
      c.leadingOrTrailingSpace && `${c.leadingOrTrailingSpace} untrimmed`,
      c.doubleSpace && `${c.doubleSpace} double-space`,
      c.htmlEntities && `${c.htmlEntities} HTML entities`,
      c.caseVariants.length && `${c.caseVariants.length} case-variant groups`,
    ].filter(Boolean);
    console.log(`\n${c.column}: ${c.distinct} distinct${flags.length ? ' | ' + flags.join(', ') : ''}`);
    if (c.values && c.values.length > 1) {
      console.log('  values:  ' + c.values.map((v) => `${JSON.stringify(v.value)}×${v.count}`).join('  '));
    } else if (c.shapes.length > 1 && c.shapes.length <= 12) {
      console.log('  formats: ' + c.shapes.map((s) => `${JSON.stringify(s.example)}×${s.count}`).join('  '));
    }
    if (c.caseVariants.length) {
      console.log('  case variants: ' + c.caseVariants.slice(0, 6).map((g) => g.join('/')).join('  '));
    }
  }
}
