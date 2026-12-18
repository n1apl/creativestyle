// Serves the raw input export as a static download. Built at build time from the
// same file the pipeline reads, so the download is always the exact source data.
import { readFileSync } from 'node:fs';

const INPUT_FILE = 'data/input/magento_messy_input_100.csv';

export function GET() {
  return new Response(readFileSync(INPUT_FILE), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
}
