// Serves the cleaned catalog as a static download, generated from results.json at build time.
import { resultCsv } from '../lib/export';

export function GET() {
  return new Response(resultCsv(), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
}
