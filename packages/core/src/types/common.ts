// =============================================================================
// SelDiA — Common Types
// =============================================================================

/** A 2D point in the coordinate system */
export interface Point {
  x: number;
  y: number;
}

/** A rectangle defined by position and dimensions */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A size/ dimension pair */
export interface Size {
  width: number;
  height: number;
}

/** Padding (CSS-like shorthand: top right bottom left) */
export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** RGBA color representation */
export interface Color {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
  a: number; // 0-1
}

/** A unique identifier (string) */
export type ID = string;

/** Source location in the DSL file */
export interface SourceLocation {
  file: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  offset: number;
}

/** Severity levels for diagnostics */
export enum DiagnosticSeverity {
  ERROR = 'error',
  WARNING = 'warning',
  INFO = 'info',
  HINT = 'hint',
}

/** A diagnostic message with source location */
export interface Diagnostic {
  severity: DiagnosticSeverity;
  message: string;
  source: SourceLocation;
  code?: string; // error code e.g. "E0001"
  helpUrl?: string;
}

/** Result wrapper for operations that can fail. `warnings` is the non-fatal
 *  channel: findings that did not stop the stage (a layout engine that fell
 *  back, a skipped statement) but that the user should still see. Absent or
 *  empty means none, so every pre-existing consumer keeps working unchanged. */
export type Result<T, E = Diagnostic[]> =
  | { ok: true; value: T; warnings?: Diagnostic[] }
  | { ok: false; errors: E; warnings?: Diagnostic[] };

/** Warnings carried by a result ([] when it has none). */
export function warningsOf(r: { warnings?: Diagnostic[] }): Diagnostic[] {
  return r.warnings ?? [];
}

/** `r` with `extra` appended to its warnings (returns `r` itself if there is nothing to add). */
export function withWarnings<R extends { warnings?: Diagnostic[] }>(r: R, ...extra: Array<Diagnostic[] | undefined>): R {
  const add = extra.flatMap((e) => e ?? []);
  return add.length ? { ...r, warnings: [...(r.warnings ?? []), ...add] } : r;
}

/** Direction enum for layout and edges */
export enum Direction {
  TOP_TO_BOTTOM = 'TB',
  BOTTOM_TO_TOP = 'BT',
  LEFT_TO_RIGHT = 'LR',
  RIGHT_TO_LEFT = 'RL',
}

/** Alignment */
export enum Alignment {
  START = 'start',
  CENTER = 'center',
  END = 'end',
  STRETCH = 'stretch',
}
