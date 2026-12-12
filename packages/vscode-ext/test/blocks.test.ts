// =============================================================================
// SelDiA VS Code — DSL block discovery tests
// =============================================================================
import { describe, it, expect } from 'vitest';
import MarkdownIt from 'markdown-it';
import { blockIdForSource, findSelDiABlocks, findBlockById, scanDiagramBlocks, findBlockAtLine, blockAtLine } from '../src/edit/blocks.js';

describe('findSelDiABlocks', () => {
  it('locates a single fenced block and its source lines', () => {
    const md = ['# Title', '', '```seldia', 'diagram flowchart "T" {', '  a: (S)', '}', '```', 'after'].join('\n');
    const blocks = findSelDiABlocks(md);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].fenceLine).toBe(2);
    expect(blocks[0].sourceStartLine).toBe(3);
    expect(blocks[0].sourceEndLine).toBe(6);
    expect(blocks[0].source).toContain('diagram flowchart');
  });

  it('locates multiple blocks and language suffixes', () => {
    const md = ['```seldia', 'a', '```', 'x', '```seldia-flowchart', 'b', '```'].join('\n');
    const blocks = findSelDiABlocks(md);
    expect(blocks).toHaveLength(2);
    expect(blocks[1].lang).toBe('seldia-flowchart');
  });

  it('ignores non-seldia fences', () => {
    const md = ['```js', 'const a = 1;', '```'].join('\n');
    expect(findSelDiABlocks(md)).toHaveLength(0);
  });

  it('tolerates a missing closing fence', () => {
    const md = ['```seldia', 'diagram flowchart "T" { a: (S) }'].join('\n');
    const blocks = findSelDiABlocks(md);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].source).toContain('diagram flowchart');
  });

  it('block id matches blockIdForSource of its source', () => {
    const md = ['```seldia', 'diagram flowchart "T" { a: (S) }', '```'].join('\n');
    const b = findSelDiABlocks(md)[0];
    expect(b.blockId).toBe(blockIdForSource(b.source));
    expect(findBlockById(md, b.blockId)?.source).toBe(b.source);
  });
});

describe('block id agreement between preview and host', () => {
  // Regression: the plugin hashed markdown-it's `token.content` (which keeps the
  // newline before the closing fence) while the host hashed the joined lines
  // between the fences (which does not). The ids never matched, so every deep
  // link the preview emitted failed with "could not locate this diagram block in
  // its Markdown source". Hashing a hand-written string on both sides hid this —
  // these tests must go through a real markdown-it parse to be worth anything.
  const parseFence = (md: string): string => {
    const tokens = new MarkdownIt().parse(md, {});
    const fence = tokens.find((t) => t.type === 'fence');
    if (!fence) throw new Error('no fence parsed');
    return fence.content;
  };

  it('agrees on a block ending with a newline before the closing fence', () => {
    const md = ['# Doc', '', '```seldia', 'diagram flowchart "T" {', '  a: (A) --> b: (B)', '}', '```', ''].join('\n');
    expect(blockIdForSource(parseFence(md))).toBe(findSelDiABlocks(md)[0].blockId);
  });

  it('agrees when the block has trailing blank lines', () => {
    const md = ['```seldia', 'diagram flowchart "T" { a: (S) }', '', '', '```'].join('\n');
    expect(blockIdForSource(parseFence(md))).toBe(findSelDiABlocks(md)[0].blockId);
  });

  it('a rendered block id is findable in the source document', () => {
    const md = ['intro', '', '```seldia', 'diagram flowchart "T" {', '  a: (A)', '}', '```', '', 'outro'].join('\n');
    // What the preview stamps into its deep link:
    const rendered = blockIdForSource(parseFence(md));
    // What the host does when that link is clicked:
    expect(findBlockById(md, rendered)).toBeDefined();
  });

  it('still distinguishes genuinely different blocks', () => {
    const a = blockIdForSource('diagram flowchart "A" { a: (S) }');
    const b = blockIdForSource('diagram flowchart "B" { a: (S) }');
    expect(a).not.toBe(b);
  });
});

// The host's BlockDetector (CodeLens / decorations) and the preview / block
// editor used to run two independent fence scanners. BlockDetector now maps
// scanDiagramBlocks, so these cases pin the behaviour they used to disagree on.
describe('scanDiagramBlocks (shared by BlockDetector and the block editor)', () => {
  it('strips CRLF: source never carries a trailing \\r', () => {
    const b = scanDiagramBlocks('```seldia\r\na\r\nb\r\n```\r\n');
    expect(b).toHaveLength(1);
    expect(b[0].source).toBe('a\nb');
  });

  it('derives diagramType from the lang suffix, defaulting to flowchart', () => {
    const md = ['```seldia', 'a', '```', '```seldia-sequence', 'b', '```', '```mermaid', 'c', '```'].join('\n');
    expect(scanDiagramBlocks(md).map((b) => b.diagramType)).toEqual(['flowchart', 'sequence', 'flowchart']);
  });

  it('honors fence length and tildes: a longer opener is not closed by a shorter fence', () => {
    const md = ['````seldia', 'a', '```', 'still inside', '````', 'after'].join('\n');
    const [b] = scanDiagramBlocks(md);
    expect(b.source).toBe('a\n```\nstill inside');
    expect(b.sourceEndLine).toBe(4);
    const tilde = scanDiagramBlocks(['~~~seldia', 'x', '~~~'].join('\n'));
    expect(tilde).toHaveLength(1);
    expect(tilde[0].source).toBe('x');
  });

  it('accepts indented fences', () => {
    const b = scanDiagramBlocks(['  ```seldia', '  a', '  ```'].join('\n'));
    expect(b).toHaveLength(1);
    expect(b[0].sourceEndLine).toBe(2);
  });

  it('does not detect a seldia fence nested inside another code block', () => {
    const md = ['````md', '```seldia', 'a', '```', '````', '```seldia', 'real', '```'].join('\n');
    const b = scanDiagramBlocks(md);
    expect(b).toHaveLength(1);
    expect(b[0].source).toBe('real');
    expect(b[0].fenceLine).toBe(5);
  });

  it('does not treat the closing fence of a plain block as an opener (hint blocks)', () => {
    // Old detector: the closing ``` of the plain block looked like a bare
    // opener, so the following hint line produced a phantom block.
    const md = ['```', 'plain', '```', '// seldia flowchart', 'not a hint block'].join('\n');
    expect(scanDiagramBlocks(md, { hints: true })).toHaveLength(0);
  });

  it('hint blocks are opt-in and exclude the hint line from the source', () => {
    const md = ['```', '// seldia sequence "T"', 'a -> b', '```'].join('\n');
    expect(scanDiagramBlocks(md)).toHaveLength(0);
    expect(findSelDiABlocks(md)).toHaveLength(0);
    const [b] = scanDiagramBlocks(md, { hints: true });
    expect(b.hinted).toBe(true);
    expect(b.diagramType).toBe('sequence');
    expect(b.source).toBe('a -> b');
    expect(b.sourceStartLine).toBe(2);
    expect(b.sourceEndLine).toBe(3);
  });

  it('hint blocks follow the same close-fence rule as ordinary fences', () => {
    // Old detector only closed hint blocks on an exact, unindented ```.
    const md = ['````', '// seldia flowchart', 'a', '```', 'b', '````'].join('\n');
    const [b] = scanDiagramBlocks(md, { hints: true });
    expect(b.source).toBe('a\n```\nb');
    expect(b.sourceEndLine).toBe(5);
  });

  it('findSelDiABlocks is the hint-free view of the same scan', () => {
    const md = ['```seldia', 'a', '```', '```', '// seldia flowchart', 'b', '```'].join('\n');
    expect(findSelDiABlocks(md)).toHaveLength(1);
    expect(scanDiagramBlocks(md, { hints: true })).toHaveLength(2);
    expect(findSelDiABlocks(md)[0].blockId).toBe(scanDiagramBlocks(md, { hints: true })[0].blockId);
  });
});

describe('findBlockAtLine / blockAtLine', () => {
  const md = ['intro', '```seldia', 'a', '```', 'between', '```mermaid', 'x', '```'].join('\n');

  it('matches from the opening fence through the closing fence inclusive', () => {
    expect(blockAtLine(md, 0)).toBeUndefined();
    expect(blockAtLine(md, 1)?.source).toBe('a');
    expect(blockAtLine(md, 2)?.source).toBe('a');
    expect(blockAtLine(md, 3)?.source).toBe('a');
    expect(blockAtLine(md, 4)).toBeUndefined();
    expect(blockAtLine(md, 6)?.lang).toBe('mermaid');
  });

  it('covers an unterminated block to the end of the document', () => {
    const open = ['```seldia', 'a', 'b'].join('\n');
    expect(blockAtLine(open, 2)?.source).toBe('a\nb');
  });

  it('works on any scanner result', () => {
    expect(findBlockAtLine(findSelDiABlocks(md), 5)?.lang).toBe('mermaid');
  });
});
