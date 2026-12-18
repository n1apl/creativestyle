export type Weight = { value: number; unit: 'kg' };
export type Value = string | number | boolean | Weight | null;
export type Product = Record<string, Value>;

export type Change = {
  field: string;
  before: Value;
  after: Value;
  /** Rule ids that produced the change. Ids starting with "ai-" mark AI decisions. */
  rules: string[];
};

export type Issue = {
  stage: number;
  field: string;
  message: string;
};

export type StageLog = {
  stage: number;
  name: string;
  changes: Change[];
};

/** One input row as it travels through the pipeline. */
export type Record_ = {
  /** 1-based data row number in the input CSV (SKU is not trustworthy yet). */
  row: number;
  raw: Product;
  current: Product;
  stages: StageLog[];
  issues: Issue[];
  /** Set when the row is removed from the output (e.g. exact duplicate); says why. */
  dropped?: string;
  /** Final verdict after stage 7: passed validation, needs a human, or removed. */
  status?: 'ok' | 'review' | 'dropped';
};

export type Stage = {
  stage: number;
  name: string;
  /**
   * Optional async step that sees all records before apply() runs, e.g. to send
   * the distinct leftover values to the AI in one batch.
   */
  prepare?: (records: Record_[]) => Promise<void>;
  /** Mutates record.current and returns the changes it made. */
  apply: (record: Record_) => { changes: Change[]; issues?: Issue[] };
};
