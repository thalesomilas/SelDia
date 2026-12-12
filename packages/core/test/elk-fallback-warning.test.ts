// ELK failure keeps the dagre fallback but now says so (A6).

import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/layout/engines.js', async (orig) => {
  const actual = await orig<typeof import('../src/layout/engines.js')>();
  return { ...actual, layoutWithElkSync: () => { throw new Error('elk boom'); } };
});

import { createEngine } from '../src/index.js';

const SRC = 'diagram flowchart "F" {\n  a --> b\n  b --> c\n  layout elk\n}';

describe('ELK fallback warning', () => {
  it('layout() falls back to dagre and reports W0101', async () => {
    const engine = createEngine();
    const p = engine.parse(SRC);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const t = engine.transform(p.value);
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    const l = engine.layout(t.value);
    expect(l.ok).toBe(true);
    if (!l.ok) return;
    expect(l.value.diagram.nodes.every((n) => Number.isFinite(n.position.x))).toBe(true);
    expect(l.value.warnings.map((w) => w.code)).toEqual(['W0101']);
    expect(l.warnings?.[0].message).toMatch(/ELK layout failed \(elk boom\).*dagre/);
  });

  it('the warning reaches the end of compile() and compileSync()', async () => {
    const engine = createEngine();
    for (const r of [await engine.compile(SRC), engine.compileSync(SRC)]) {
      expect(r.ok).toBe(true);
      expect(r.warnings).toHaveLength(1);
      expect(r.warnings![0].code).toBe('W0101');
      if (r.ok) expect(r.value.svg).toContain('<svg');
    }
  });

  it('no warning when ELK was not requested', () => {
    const r = createEngine().compileSync('diagram flowchart "F" {\n  a --> b\n  layout dagre\n}');
    expect(r.ok).toBe(true);
    expect(r.warnings ?? []).toEqual([]);
  });
});
