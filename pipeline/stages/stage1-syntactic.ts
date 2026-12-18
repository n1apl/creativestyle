import type { Change, Stage } from '../types.ts';

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  bull: '•', trade: '™', reg: '®', copy: '©', ndash: '–', mdash: '—',
  hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€', deg: '°',
};

/** Entities that carry markup meaning: decoding them inside HTML would change the HTML. */
const HTML_SIGNIFICANT = new Set(['amp', 'lt', 'gt', 'quot']);

/** Columns whose value is HTML markup rather than plain text. */
const HTML_COLUMNS = new Set(['description']);

function decodeEntities(v: string, keepMarkupEntities: boolean): string {
  return v.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    const name = code.toLowerCase();
    if (keepMarkupEntities && HTML_SIGNIFICANT.has(name)) return m;
    return NAMED[name] ?? m;
  });
}

/** Stage 1: whitespace and HTML entities. Pure text hygiene, no meaning changes. */
export const syntactic: Stage = {
  stage: 1,
  name: 'Syntaktische Bereinigung',
  apply(rec) {
    const changes: Change[] = [];
    for (const [field, before] of Object.entries(rec.current)) {
      if (typeof before !== 'string' || before === '') continue;
      const rules: string[] = [];
      let v = before;

      const decoded = decodeEntities(v, HTML_COLUMNS.has(field));
      if (decoded !== v) rules.push('decode-html-entities');
      v = decoded;

      // Spaces/tabs only: line breaks inside descriptions are kept.
      const collapsed = v.replace(/[ \t\u00a0]{2,}/g, ' ');
      if (collapsed !== v) rules.push('collapse-spaces');
      v = collapsed;

      const trimmed = v.trim();
      if (trimmed !== v) rules.push('trim');
      v = trimmed;

      if (v !== before) {
        rec.current[field] = v;
        changes.push({ field, before, after: v, rules });
      }
    }
    return { changes };
  },
};
