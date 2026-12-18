// Generative results are NOT produced by this script. They were written once,
// offline, by Claude Code and committed as static JSON in data/generated/.
// This module only loads them; the stages validate every value before use.
//
// When a stage needs a value that is not in the file yet, it records the clean
// input in data/generated/pending.json and flags the product. Fill the answers
// into the stage's file, re-run, and pending.json disappears.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const DIR = 'data/generated';
const PENDING = `${DIR}/pending.json`;

export function loadGenerated<T>(file: string): Record<string, T> {
  const path = `${DIR}/${file}`;
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

const pending: Record<string, Record<string, unknown>> = {};

/** Remember that `file` needs an answer for `key`, generated from `input`. */
export function requestGenerated(file: string, key: string, input: unknown) {
  (pending[file] ??= {})[key] = input;
}

export function writePending(): number {
  const count = Object.values(pending).reduce((n, p) => n + Object.keys(p).length, 0);
  if (count === 0) rmSync(PENDING, { force: true });
  else writeFileSync(PENDING, JSON.stringify(pending, null, 2) + '\n');
  return count;
}
