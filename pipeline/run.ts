// Product data pipeline. Runs locally, writes static JSON for the site.
// Usage: npm run pipeline
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseCsv } from './csv.ts';
import { profile, printProfile } from './stages/stage0-profile.ts';
import { syntactic } from './stages/stage1-syntactic.ts';
import { format } from './stages/stage2-format.ts';
import { standardize } from './stages/stage3-standardize.ts';
import { extract } from './stages/stage4-extract.ts';
import { relations } from './stages/stage5-relations.ts';
import { enrich } from './stages/stage6-enrich.ts';
import { validate } from './stages/stage7-validate.ts';
import { writePending } from './generated.ts';
import type { Product, Record_, Stage, Value } from './types.ts';

const INPUT = 'data/input/magento_messy_input_100.csv';
const OUTPUT = 'src/data/results.json';

const STAGES: Stage[] = [syntactic, format, standardize, extract, relations, enrich, validate];

const [header, ...body] = parseCsv(readFileSync(INPUT, 'utf8'));
const rows: Product[] = body
  .filter((cells) => cells.some((c) => c !== ''))
  .map((cells) => Object.fromEntries(header.map((col, i) => [col, cells[i] ?? ''])));

const prof = profile(header, rows);
printProfile(prof);

const records: Record_[] = rows.map((raw, i) => ({
  row: i + 1,
  raw,
  current: structuredClone(raw),
  stages: [],
  issues: [],
}));

const show = (v: Value) => (v !== null && typeof v === 'object' ? `${v.value} ${v.unit}` : JSON.stringify(v));

/** For long strings, show only a window around the first difference. */
function showChange(before: Value, after: Value): string {
  if (typeof before !== 'string' || typeof after !== 'string' || (before.length < 70 && after.length < 70)) {
    return `${show(before)} -> ${show(after)}`;
  }
  let i = 0;
  while (i < before.length && before[i] === after[i]) i++;
  const from = Math.max(0, i - 25);
  const cut = (s: string) => (from > 0 ? '…' : '') + JSON.stringify(s.slice(from, from + 60)).slice(1, -1) + '…';
  return `"${cut(before)}" -> "${cut(after)}"`;
}

for (const stage of STAGES) {
  await stage.prepare?.(records);
  const ruleCounts = new Map<string, { count: number; examples: { field: string; text: string }[] }>();
  for (const rec of records) {
    if (rec.dropped) continue;
    const { changes, issues = [] } = stage.apply(rec);
    rec.stages.push({ stage: stage.stage, name: stage.name, changes });
    rec.issues.push(...issues);
    for (const ch of changes) {
      for (const rule of ch.rules) {
        const e = ruleCounts.get(rule) ?? { count: 0, examples: [] };
        e.count++;
        e.examples.push({ field: ch.field, text: `row ${rec.row} ${ch.field}: ${showChange(ch.before, ch.after)}` });
        ruleCounts.set(rule, e);
      }
    }
  }
  const touched = records.filter((r) => r.stages.at(-1)?.stage === stage.stage && r.stages.at(-1)!.changes.length > 0).length;
  console.log(`\n=== Stage ${stage.stage}: ${stage.name} (${touched}/${records.length} rows changed) ===`);
  for (const [rule, e] of ruleCounts) {
    const fields = [...new Set(e.examples.map((x) => x.field))];
    // 3 examples: first one of each field, then fill up in input order.
    const firstPerField = fields.map((f) => e.examples.find((x) => x.field === f)!);
    const picked = [...new Set([...firstPerField, ...e.examples])].slice(0, 3);
    console.log(`\n  ${rule}: ${e.count} fields (${fields.join(', ')})`);
    for (const ex of picked) console.log(`    ${ex.text}`);
  }
}

// Any finding that no later stage resolved means a human has to look at the row.
for (const rec of records) rec.status = rec.dropped ? 'dropped' : rec.issues.length ? 'review' : 'ok';
const summary = { ok: 0, review: 0, dropped: 0 };
for (const rec of records) summary[rec.status!]++;
console.log(`\n=== Result: ${summary.ok} passed validation, ${summary.review} need review, ${summary.dropped} dropped ===`);

const allIssues = records.filter((r) => !r.dropped).flatMap((r) => r.issues.map((i) => ({ row: r.row, ...i })));
if (allIssues.length) {
  console.log(`\n=== Open issues for review: ${allIssues.length} ===`);
  for (const i of allIssues.slice(0, 10)) console.log(`  row ${i.row} [stage ${i.stage}] ${i.field}: ${i.message}`);
}

const pendingCount = writePending();
if (pendingCount) console.log(`\n=== ${pendingCount} generated values missing: see data/generated/pending.json ===`);

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      generatedFrom: INPUT,
      profile: prof,
      summary,
      products: records.map(({ current, ...r }) => ({ ...r, final: current })),
    },
    null,
    2,
  ) + '\n',
);
console.log(`\nWrote ${records.length} products to ${OUTPUT}`);
