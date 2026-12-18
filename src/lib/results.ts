// Build-time access to the pipeline output. Imported only from .astro
// frontmatter, so none of this (nor the JSON) is shipped to the browser.
import raw from '../data/results.json';
import type { Change, Issue, Product as Row, StageLog, Value } from '../../pipeline/types';
import type { ColumnProfile, Profile } from '../../pipeline/stages/stage0-profile';

export type { Change, ColumnProfile, Value };

export type Product = {
  row: number;
  raw: Row;
  final: Row;
  stages: StageLog[];
  issues: Issue[];
  status: 'ok' | 'review' | 'dropped';
  dropped?: string;
};

type Results = {
  generatedFrom: string;
  profile: Profile;
  summary: { ok: number; review: number; dropped: number };
  products: Product[];
};

export const data = raw as unknown as Results;
export const products = data.products;

export const column = (name: string): ColumnProfile => data.profile.columns.find((c) => c.column === name)!;

/** All changes one stage made, across all products. */
export const changesIn = (stage: number) =>
  products.flatMap((p) => (p.stages.find((s) => s.stage === stage)?.changes ?? []).map((c) => ({ p, c })));

export const countRule = (stage: number, rule: string) => changesIn(stage).filter(({ c }) => c.rules.includes(rule)).length;

export const rowsChanged = (stage: number) =>
  products.filter((p) => (p.stages.find((s) => s.stage === stage)?.changes.length ?? 0) > 0).length;

export type Example = { row: number; sku: string; changes: Change[]; issues: Issue[] };

/**
 * One real product per rule: the first product whose stage `stage` applied
 * that rule (not picked yet), with only the changes made by the showcased rules.
 * Picking by rule instead of row number keeps the page right when the input changes.
 */
export function examples(
  stage: number,
  rules: string[],
  opts: { skip?: (p: Product) => boolean; /** Rules whose changes to show; default: `rules`. */ show?: string[] } = {},
): Example[] {
  const show = opts.show ?? rules;
  const picked = new Set<number>();
  const out: Example[] = [];
  for (const rule of rules) {
    const p = products.find(
      (p) =>
        !picked.has(p.row) &&
        !opts.skip?.(p) &&
        p.stages.find((s) => s.stage === stage)?.changes.some((c) => c.rules.includes(rule)),
    );
    if (!p) continue;
    picked.add(p.row);
    out.push({
      row: p.row,
      sku: String(p.final.sku ?? p.raw.sku).trim(),
      changes: p.stages.find((s) => s.stage === stage)!.changes.filter((c) => c.rules.some((r) => show.includes(r))),
      issues: p.issues.filter((i) => i.stage === stage),
    });
  }
  return out;
}

/** Products with an open finding from `stage`, as examples without changes. */
export function flagged(stage: number, match: (i: Issue) => boolean, limit: number): Example[] {
  return products
    .filter((p) => !p.dropped && p.issues.some((i) => i.stage === stage && match(i)))
    .slice(0, limit)
    .map((p) => ({
      row: p.row,
      sku: String(p.final.sku),
      changes: [],
      issues: p.issues.filter((i) => i.stage === stage && match(i)),
    }));
}

// ---- Display helpers -------------------------------------------------------

/** Markers for invisible characters; Mono.astro highlights them. */
export const WS_MARK = '·';
export const NL_MARK = '↵';

/** Make invisible whitespace visible: leading/trailing and doubled spaces become WS_MARK. */
export function visible(s: string): string {
  return s
    .replace(/^ +| +$/g, (m) => WS_MARK.repeat(m.length))
    .replace(/ {2,}/g, (m) => WS_MARK.repeat(m.length))
    .replace(/\n/g, NL_MARK);
}

export function formatValue(v: Value | undefined): { text: string; empty: boolean } {
  // Typed values are shown in their stored form (decimal point), so the change is visible.
  if (v === '' || v === undefined) return { text: 'leer', empty: true };
  if (v === null) return { text: 'fehlt (null)', empty: true };
  if (typeof v === 'object') return { text: `${v.value} ${v.unit}`, empty: false };
  if (typeof v === 'boolean') return { text: v ? 'true' : 'false', empty: false };
  if (typeof v === 'number') return { text: v.toFixed(2), empty: false };
  return { text: visible(v), empty: false };
}

/** For long text, cut both sides to a window around the first difference. */
export function displayPair(before: Value, after: Value, width = 90): [ReturnType<typeof formatValue>, ReturnType<typeof formatValue>] {
  const b = formatValue(before);
  const a = formatValue(after);
  // Text that became a typed value: quote the text so "true" -> true reads as a change.
  if (typeof before === 'string' && before !== '' && after !== null && typeof after !== 'string') b.text = `"${b.text}"`;
  if (b.empty || a.empty || typeof before !== 'string' || typeof after !== 'string') return [b, a];
  if (before.length <= width && after.length <= width) return [b, a];
  let i = 0;
  while (i < before.length && before[i] === after[i]) i++;
  const from = Math.max(0, i - 30);
  const cut = (s: string) => (from > 0 ? '…' : '') + visible(s.slice(from, from + width)) + (s.length > from + width ? '…' : '');
  return [{ text: cut(before), empty: false }, { text: cut(after), empty: false }];
}

/** German labels for rule ids. Ids starting with "ai-" were generated offline by Claude Code. */
const RULE_LABELS: Record<string, string> = {
  'decode-html-entities': 'HTML-Entities dekodiert',
  trim: 'Leerzeichen am Rand entfernt',
  'collapse-spaces': 'Doppelte Leerzeichen zusammengefasst',
  'to-decimal': 'Als Dezimalzahl gespeichert',
  'strip-currency': 'Währung entfernt',
  'comma-decimal': 'Dezimalkomma umgewandelt',
  'split-number-unit': 'Zahl und Einheit getrennt',
  'convert-g-to-kg': 'Gramm in Kilogramm',
  'assume-shop-unit-kg': 'Shop-Einheit kg angenommen',
  'to-boolean': 'Als Ja/Nein gespeichert',
  'empty-to-null': 'Leer markiert',
  'case-normalize': 'Schreibweise vereinheitlicht',
  'alias-table': 'Bekanntes Kürzel aufgelöst',
  'ai-map-to-vocabulary': 'Unbekannte Schreibweise zugeordnet',
  'extract-from-sku': 'Aus der SKU gelesen',
  'ai-extract-from-description': 'Aus der Beschreibung gelesen',
  'type-from-sku': 'Produkttyp bestimmt',
  'link-parent-by-sku-prefix': 'Mit Hauptprodukt verknüpft',
  'inherit-from-parent': 'Vom Hauptprodukt übernommen',
  'normalize-category-path': 'Kategoriepfad vereinheitlicht',
  'ai-match-category': 'Kategorie zugeordnet',
  'drop-exact-duplicate': 'Exakte Dublette entfernt',
  'ai-generate-copy': 'Text generiert',
  'derive-from-parent-copy': 'Vom Hauptprodukt abgeleitet',
  'move-to-correct-column': 'In die richtige Spalte verschoben',
  'remove-misplaced-duplicate': 'Falsch platzierten Wert entfernt',
};

export const ruleLabel = (id: string) => RULE_LABELS[id] ?? id;
export const isAi = (id: string) => id.startsWith('ai-');

/** German labels for column names. */
const FIELD_LABELS: Record<string, string> = {
  sku: 'SKU', name: 'Name', color: 'Farbe', size: 'Größe', material: 'Material', price: 'Preis',
  weight: 'Gewicht', product_online: 'Online', categories: 'Kategorie', description: 'Beschreibung',
  short_description: 'Kurzbeschreibung', meta_title: 'Meta-Titel', meta_description: 'Meta-Beschreibung',
  meta_keywords: 'Meta-Keywords', product_type: 'Produkttyp', parent_sku: 'Hauptprodukt',
};
export const fieldLabel = (f: string) => FIELD_LABELS[f] ?? f;

/**
 * Why a row needs a human, in plain German. The first four are the reasons the
 * validation section counts; anything else falls back to the field it concerns.
 */
export const REVIEW_REASONS: [string, (message: string, field: string) => boolean][] = [
  ['Preis fehlt im Export', (m, f) => f === 'price'],
  ['Beschreibung nennt kein Material', (m, f) => f === 'material'],
  ['Widersprüchliche Dublette', (m) => m.startsWith('SKU occurs') || m.startsWith('same variant')],
  ['SKU mit Tippfehler', (m) => m.startsWith('possible duplicate') || m.includes('does not match')],
];

export function reviewReasons(p: Product): string[] {
  const labels = p.issues.map((i) => {
    const hit = REVIEW_REASONS.find(([, match]) => match(i.message, i.field));
    if (hit) return hit[0];
    return i.message.startsWith('required field') ? `Pflichtfeld leer: ${fieldLabel(i.field)}` : `Prüfen: ${fieldLabel(i.field)}`;
  });
  return [...new Set(labels)];
}
