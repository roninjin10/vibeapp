export interface LowerInput {
  readonly fileName: string;
  readonly source: string;
}
export interface Position {
  readonly line: number;
  readonly column: number;
  readonly length: number;
}
export interface Segment {
  readonly source: Position;
  readonly lowered: Position;
}
export interface LowerDiagnostic {
  readonly fileName: string;
  readonly code: string;
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
export interface LowerOutput {
  readonly code: string;
  readonly diagnostics: ReadonlyArray<LowerDiagnostic>;
  readonly segments: ReadonlyArray<Segment>;
}
export function lower(input: LowerInput): LowerOutput;
export interface ValidationSchema {
  readonly keys: ReadonlyArray<string>;
  readonly fields: Readonly<Record<string, string | ReadonlyArray<string>>>;
}
export function validate(
  schema: ValidationSchema,
  row: unknown,
  seed?: boolean,
): boolean;
