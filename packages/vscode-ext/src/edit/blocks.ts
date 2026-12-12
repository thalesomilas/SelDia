// =============================================================================
// SelDiA — DSL Block Discovery (pure, testable)
// =============================================================================
// Locates ```seldia fenced blocks in a Markdown document and gives each a
// stable id derived from its source, so the preview and the extension host can
// agree on which fence a rendered diagram came from.
//
// Everything here is free of the `vscode` API so it can be unit-tested and
// bundled into both the extension host and the preview build.
// =============================================================================

import { isDelimiterRow, splitRow } from './table-patch.js';
import { isSelDiATableSource } from './seldia-table-patch.js';

/** A ```seldia fenced block located inside a Markdown document. */
export interface SelDiABlockLoc {
  /** Stable id derived from the block source (matches the preview container). */
  blockId: string;
  /** The DSL source between the fences (no fence lines). */
  source: string;
  /** 0-based line index of the opening ``` fence. */
  fenceLine: number;
  /** 0-based line index of the first source line (fenceLine + 1). */
  sourceStartLine: number;
  /** 0-based line index of the closing ``` fence. */
  sourceEndLine: number;
  /** The language token after the fence (e.g. `seldia`, `seldia-flowchart`). */
  lang: string;
}

/** Stable id for a DSL source string. Must match `blockIdForSource` in the
 *  markdown-it plugin so the preview and host agree on block identity.
 *
 *  The two callers reach us with different trailing whitespace for the very
 *  same fence: markdown-it's `token.content` keeps the newline before the
 *  closing fence, while `findSelDiABlocks` joins the lines between the fences
 *  and has none. Both must hash identically or the host cannot find the block
 *  the preview is pointing at, so normalization lives here rather than in the
 *  callers — anything deriving an id is normalized by construction. */
export function blockIdForSource(source: string): string {
  const normalized = source.replace(/\s+$/, '');
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash << 5) - hash + normalized.charCodeAt(i);
    hash |= 0;
  }
  return `seldia-${Math.abs(hash).toString(36)}`;
}

const FENCE_RE = /^(\s*)(`{3,}|~{3,})\s*(seldia(?:-[\w-]+)?|mermaid|plantuml|puml|uml)\s*$/;

/** A fence with no info string: the opener of a `// seldia <type>` hint block
 *  (or of a plain code block, which is skipped whole). */
const BARE_FENCE_RE = /^(\s*)(`{3,}|~{3,})\s*$/;
/** Any other fence opener (```js, ```text title=x, ...). */
const OTHER_FENCE_RE = /^\s*(`{3,}|~{3,})/;
const HINT_RE = /^\s*\/\/\s*seldia\s+(\S+)/;

/** A diagram fence found by the shared scanner. */
export interface DiagramBlockLoc extends SelDiABlockLoc {
  /** `seldia-<type>` suffix, the `// seldia <type>` hint, or `flowchart` for a
   *  plain ```seldia (and for mermaid/plantuml fences, which have no suffix). */
  diagramType: string;
  /** True for a bare fence whose first line is a `// seldia <type>` hint. The
   *  hint line is not part of `source`; `sourceStartLine` is fenceLine + 2. */
  hinted: boolean;
}

function closeFenceRe(fenceChars: string): RegExp {
  return new RegExp('^\\s*' + fenceChars[0] + '{' + fenceChars.length + ',}\\s*$');
}

/** THE block scanner: the single implementation of "which lines of a Markdown
 *  document are a diagram fence". Everything that needs to find a fence
 *  (preview deep links, the block editor, the md visual editor, and the
 *  host's CodeLens/decorations via BlockDetector) goes through here so they
 *  cannot disagree.
 *
 *  Rules (aligned with markdown-it):
 *  - A closing fence is the same character, at least as long as the opener,
 *    with nothing after it. A missing close runs to the end of the document.
 *  - A fence that is not a diagram fence (```js, a bare ``` code block) is
 *    skipped whole, so a diagram-looking fence nested inside it, or the
 *    closing fence of a plain block, is never mistaken for a new opener.
 *  - CRLF is normalized, so `source` never carries a trailing `\r`.
 *  - `hints: true` additionally recognizes a bare fence whose first line is
 *    `// seldia <type>`. */
export function scanDiagramBlocks(markdown: string, opts: { hints?: boolean } = {}): DiagramBlockLoc[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: DiagramBlockLoc[] = [];

  for (let i = 0; i < lines.length; i++) {
    const m = FENCE_RE.exec(lines[i]);
    let lang = '';
    let fenceChars: string;
    let bodyStart = i + 1;
    let diagramType = 'flowchart';
    let hinted = false;
    if (m) {
      fenceChars = m[2];
      lang = m[3];
      if (lang.startsWith('seldia-')) diagramType = lang.slice('seldia-'.length);
    } else {
      const bare = BARE_FENCE_RE.exec(lines[i]);
      const other = bare ?? OTHER_FENCE_RE.exec(lines[i]);
      if (!other) continue;
      fenceChars = bare ? bare[2] : other[1];
      const hint = bare && opts.hints && i + 1 < lines.length ? HINT_RE.exec(lines[i + 1]) : null;
      if (!hint) {
        // Non-diagram code block: skip it whole.
        const skipRe = closeFenceRe(fenceChars);
        let j = i + 1;
        while (j < lines.length && !skipRe.test(lines[j])) j++;
        i = j;
        continue;
      }
      diagramType = hint[1];
      hinted = true;
      bodyStart = i + 2;
    }
    const closeRe = closeFenceRe(fenceChars);
    let j = bodyStart;
    for (; j < lines.length; j++) {
      if (closeRe.test(lines[j])) break;
    }
    const endLine = j < lines.length ? j : lines.length; // tolerate missing close
    const source = lines.slice(bodyStart, endLine).join('\n');
    blocks.push({
      blockId: blockIdForSource(source),
      source,
      fenceLine: i,
      sourceStartLine: bodyStart,
      sourceEndLine: endLine,
      lang,
      diagramType,
      hinted,
    });
    i = endLine; // continue scanning after the block
  }
  return blocks;
}

/** Locate every ```seldia, ```mermaid, and ```plantuml fenced block in a Markdown document. */
export function findSelDiABlocks(markdown: string): SelDiABlockLoc[] {
  return scanDiagramBlocks(markdown);
}

/** The block containing `line` (opening fence through closing fence,
 *  inclusive), or undefined. Works on any scanner result. */
export function findBlockAtLine<T extends Pick<SelDiABlockLoc, 'fenceLine' | 'sourceEndLine'>>(blocks: readonly T[], line: number): T | undefined {
  return blocks.find((b) => line >= b.fenceLine && line <= b.sourceEndLine);
}

/** Scan `markdown` and return the block under `line`. */
export function blockAtLine(markdown: string, line: number, opts: { hints?: boolean } = {}): DiagramBlockLoc | undefined {
  return findBlockAtLine(scanDiagramBlocks(markdown, opts), line);
}

/** Find the block whose id matches, or undefined. */
export function findBlockById(markdown: string, blockId: string): SelDiABlockLoc | undefined {
  return findSelDiABlocks(markdown).find((b) => b.blockId === blockId);
}

// ── GFM pipe tables ───────────────────────────────────────────────────────

/** A GFM pipe table located inside a Markdown document. */
export interface GfmTableLoc {
  /** Stable id: `blockIdForSource` over the table's source lines — the same
   *  hash the markdown-it plugin stamps on the preview wrapper. */
  tableId: string;
  /** The table's source lines (header, delimiter, body), joined with '\n'. */
  source: string;
  /** 0-based line index of the header row. */
  startLine: number;
  /** 0-based line index one past the last body row (exclusive, like
   *  markdown-it's `token.map[1]`). */
  endLine: number;
}

/** Lines that end a table body even without a blank line in between — the
 *  same block starts markdown-it's table rule treats as terminators. Only
 *  html_block types 1-6 interrupt; an inline tag like `<b>x</b> | y` is a row. */
const TABLE_TERMINATOR_RE = /^ {0,3}(?:`{3,}|~{3,}|#{1,6}(?:\s|$)|>|(?:[-*_]\s*){3,}$|[-*+]\s|\d{1,9}[.)]\s|<(?:script|pre|style|textarea)(?:\s|>|$)|<!--|<\?|<![A-Za-z]|<\/?(?:address|article|aside|blockquote|details|div|dl|fieldset|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|section|table|tbody|td|th|thead|tr|ul)(?:\s|\/?>|$))/i;

const ANY_FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;

/** Stable id for a table's source. Same hash as diagram blocks, so there is
 *  exactly one hashing implementation; tables and fences never collide in
 *  practice because their ids live in different attributes / lookups. */
export function tableIdForSource(source: string): string {
  return blockIdForSource(source);
}

/** Locate every top-level GFM pipe table in a Markdown document, skipping
 *  anything inside a fenced code block and the YAML front-matter. The column
 *  count of the header must match the delimiter row (as in markdown-it and
 *  GFM), which is what keeps a `a | b` line followed by `---` from reading as
 *  a table. Tables nested in blockquotes are not editable and not returned. */
export function findGfmTables(markdown: string): GfmTableLoc[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const tables: GfmTableLoc[] = [];
  let i = 0;
  // Front-matter: a leading `---` block.
  if (lines[0] === '---') {
    const close = lines.findIndex((l, k) => k > 0 && (l === '---' || l === '...'));
    if (close > 0) i = close + 1;
  }
  for (; i < lines.length; i++) {
    const line = lines[i];
    const fence = ANY_FENCE_RE.exec(line);
    if (fence) {
      const ch = fence[1][0];
      const closeRe = new RegExp('^ {0,3}' + (ch === '`' ? '`' : '~') + '{' + fence[1].length + ',}\\s*$');
      let j = i + 1;
      while (j < lines.length && !closeRe.test(lines[j])) j++;
      i = j;
      continue;
    }
    if (i + 1 >= lines.length || !line.includes('|')) continue;
    if (/^(?: {4}|\t)/.test(line) || /^(?: {4}|\t)/.test(lines[i + 1])) continue;
    if (!isDelimiterRow(lines[i + 1])) continue;
    if (splitRow(line).length !== splitRow(lines[i + 1]).length) continue;
    let end = i + 2;
    while (end < lines.length && lines[end].trim() && !/^(?: {4}|\t)/.test(lines[end]) && !TABLE_TERMINATOR_RE.test(lines[end])) {
      end++;
    }
    const source = lines.slice(i, end).join('\n');
    tables.push({ tableId: tableIdForSource(source), source, startLine: i, endLine: end });
    i = end - 1;
  }
  return tables;
}

/** Find a table by id, falling back to the table nearest `line` (within
 *  `maxDist` lines) — hand edits change the hash-derived id, the start line
 *  rarely moves far. */
export function locateGfmTable(markdown: string, tableId: string | undefined, line: number, maxDist = 50): GfmTableLoc | undefined {
  const tables = findGfmTables(markdown);
  if (tableId) {
    const byId = tables.filter((t) => t.tableId === tableId);
    if (byId.length === 1) return byId[0];
    // Duplicate identical tables: the one nearest the remembered line.
    if (byId.length > 1) return nearest(byId, line);
  }
  if (line < 0) return undefined;
  const near = nearest(tables, line);
  return near && Math.abs(near.startLine - line) <= maxDist ? near : undefined;
}

function nearest(tables: GfmTableLoc[], line: number): GfmTableLoc | undefined {
  let best: GfmTableLoc | undefined;
  let bestDist = Infinity;
  for (const t of tables) {
    const d = Math.abs(t.startLine - line);
    if (d < bestDist) { best = t; bestDist = d; }
  }
  return best;
}

// ── SelDiA `table` fences ─────────────────────────────────────────────────

/** True for a standalone SelDiA source file (the whole file is one diagram). */
export function isSelDiAFilePath(path: string): boolean {
  return /\.(seldia|sld)$/i.test(path);
}

/** Every SelDiA `table` diagram in a document, shaped like a GfmTableLoc so the
 *  table editor can follow either kind with the same machinery: `source` is
 *  the fence body (or the whole file), [startLine, endLine) its line range. */
export function findSelDiATables(text: string, wholeFile: boolean): GfmTableLoc[] {
  if (wholeFile) {
    const source = text.replace(/\r\n/g, '\n');
    if (!isSelDiATableSource(source)) return [];
    return [{ tableId: blockIdForSource(source), source, startLine: 0, endLine: source.split('\n').length }];
  }
  return findSelDiABlocks(text)
    .filter((b) => b.lang === 'seldia' && isSelDiATableSource(b.source))
    .map((b) => ({ tableId: b.blockId, source: b.source, startLine: b.sourceStartLine, endLine: b.sourceEndLine }));
}

export function locateSelDiATable(text: string, wholeFile: boolean, tableId: string | undefined, line: number, maxDist = 50): GfmTableLoc | undefined {
  const tables = findSelDiATables(text, wholeFile);
  if (wholeFile) return tables[0];
  if (tableId) {
    const byId = tables.filter((t) => t.tableId === tableId);
    if (byId.length === 1) return byId[0];
    if (byId.length > 1) return nearest(byId, line);
  }
  if (line < 0) return undefined;
  const near = nearest(tables, line);
  return near && Math.abs(near.startLine - line) <= maxDist ? near : undefined;
}
