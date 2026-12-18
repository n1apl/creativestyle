import type { Change, Issue, Stage, Value, Weight } from '../types.ts';

type Parsed<T> = { value: T; rules: string[] } | { error: string };

/** "€52", "52 EUR", "52,00", "1.234,56", "1,234.56" -> 52 / 1234.56 */
export function parsePrice(raw: string): Parsed<number> {
  const rules: string[] = [];
  let s = raw;
  const noCurrency = s.replace(/€|\bEUR\b/gi, '').trim();
  if (noCurrency !== s) rules.push('strip-currency');
  s = noCurrency.replace(/\s/g, '');

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    // Comma is the decimal separator, dots (if any) group thousands.
    s = s.replace(/\./g, '').replace(',', '.');
    rules.push('comma-decimal');
  } else if (lastComma !== -1) {
    // Dot is decimal, commas group thousands.
    s = s.replace(/,/g, '');
  }

  if (!/^\d+(\.\d+)?$/.test(s)) return { error: `price not parseable: ${JSON.stringify(raw)}` };
  rules.push('to-decimal');
  return { value: Math.round(Number(s) * 100) / 100, rules };
}

const TO_KG: Record<string, number> = { kg: 1, g: 0.001, lb: 0.45359237, lbs: 0.45359237 };

/** "1 kg", "1000g", "1000 g", "1" -> { value: 1, unit: 'kg' } */
export function parseWeight(raw: string): Parsed<Weight> {
  const m = /^(\d+(?:[.,]\d+)?)\s*([a-z]*)$/i.exec(raw);
  if (!m) return { error: `weight not parseable: ${JSON.stringify(raw)}` };
  const n = Number(m[1].replace(',', '.'));
  const unit = m[2].toLowerCase();
  if (unit === '') {
    // Magento stores weight as a bare number in the shop's weight unit (kg here).
    return { value: { value: n, unit: 'kg' }, rules: ['assume-shop-unit-kg'] };
  }
  const factor = TO_KG[unit];
  if (factor === undefined) return { error: `unknown weight unit: ${JSON.stringify(raw)}` };
  return {
    value: { value: Math.round(n * factor * 1000) / 1000, unit: 'kg' },
    rules: unit === 'kg' ? ['split-number-unit'] : ['split-number-unit', `convert-${unit}-to-kg`],
  };
}

const TRUE = new Set(['1', 'yes', 'y', 'true', 'on', 'enabled', 'ja']);
const FALSE = new Set(['0', 'no', 'n', 'false', 'off', 'disabled', 'nein']);

export function parseBoolean(raw: string): Parsed<boolean> {
  const k = raw.toLowerCase();
  if (TRUE.has(k)) return { value: true, rules: ['to-boolean'] };
  if (FALSE.has(k)) return { value: false, rules: ['to-boolean'] };
  return { error: `not a yes/no value: ${JSON.stringify(raw)}` };
}

const PARSERS: Record<string, (raw: string) => Parsed<Value>> = {
  price: parsePrice,
  weight: parseWeight,
  product_online: parseBoolean,
};

/** Stage 2: give typed columns a real type. Empty stays empty (null) and is flagged. */
export const format: Stage = {
  stage: 2,
  name: 'Format & Datentyp',
  apply(rec) {
    const changes: Change[] = [];
    const issues: Issue[] = [];
    for (const [field, parse] of Object.entries(PARSERS)) {
      const before = rec.current[field];
      if (typeof before !== 'string') continue;
      if (before === '') {
        rec.current[field] = null;
        changes.push({ field, before, after: null, rules: ['empty-to-null'] });
        issues.push({ stage: 2, field, message: 'missing value' });
        continue;
      }
      const result = parse(before);
      if ('error' in result) {
        issues.push({ stage: 2, field, message: result.error });
        continue;
      }
      rec.current[field] = result.value;
      changes.push({ field, before, after: result.value, rules: result.rules });
    }
    return { changes, issues };
  },
};
