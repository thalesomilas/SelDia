// =============================================================================
// A6 — errors and warnings that reach the user
// =============================================================================

import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { createEngine } from '../src/index.js';
import { createEngine as createNodeEngine, nodeIncludeHost } from '../src/node.js';
import { analyze } from '../src/analyzer.js';
import { expandIncludes, type IncludeHost } from '../src/macro/include.js';
import { warningsOf, withWarnings, DiagnosticSeverity } from '../src/types/common.js';

const DUP = 'diagram flowchart "F" {\n  a: [One]\n  a: [Two]\n  a --> b\n}';
const OK = 'diagram flowchart "F" {\n  a --> b\n}';

describe('analyzer reports duplicate IDs', () => {
  it('returns ok:false with the E0002 errors', () => {
    const engine = createEngine();
    const parsed = engine.parse(DUP);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const r = analyze(parsed.value);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].code).toBe('E0002');
    expect(r.errors[0].severity).toBe(DiagnosticSeverity.ERROR);
  });

  it('fails compile and surfaces the error from validate()', async () => {
    const engine = createEngine();
    expect(engine.compileSync(DUP).ok).toBe(false);
    expect((await engine.compile(DUP)).ok).toBe(false);
    const diags = engine.validate(DUP);
    expect(diags.some((d) => d.code === 'E0002' && d.severity === DiagnosticSeverity.ERROR)).toBe(true);
  });

  it('still passes a clean diagram, with no warnings', () => {
    const engine = createEngine();
    const r = engine.compileSync(OK);
    expect(r.ok).toBe(true);
    expect(warningsOf(r)).toEqual([]);
    expect(engine.validate(OK)).toEqual([]);
  });
});

describe('Result warnings helpers', () => {
  const d = { severity: DiagnosticSeverity.WARNING, message: 'w', source: { file: '', startLine: 1, startColumn: 1, endLine: 1, endColumn: 1, offset: 0 } };
  it('warningsOf defaults to []', () => {
    expect(warningsOf({ ok: true as const, value: 1 })).toEqual([]);
  });
  it('withWarnings appends, and is a no-op with nothing to add', () => {
    const base = { ok: true as const, value: 1 };
    expect(withWarnings(base)).toBe(base);
    expect(withWarnings(base, undefined, [])).toBe(base);
    expect(withWarnings({ ...base, warnings: [d] }, [d]).warnings).toHaveLength(2);
  });
});

describe('include file access is injected, not imported', () => {
  const files: Record<string, string> = { '/p/frag.sld': '  x: [X]' };
  const memory: IncludeHost = {
    readFile: (p) => files[p],
    exists: (p) => p in files,
    resolve: (...s) => s[s.length - 1].startsWith('/') ? s[s.length - 1] : `${s[0]}/${s[s.length - 1]}`.replace(/\/+/g, '/'),
    dirname: (p) => p.slice(0, p.lastIndexOf('/')) || '/',
    cwd: () => '/p',
  };

  it('expands through a custom host', () => {
    const r = expandIncludes('diagram flowchart "F" {\n  include "frag.sld"\n}', '/p/main.sld', memory);
    expect(r.diagnostics).toEqual([]);
    expect(r.source).toContain('x: [X]');
  });

  it('degrades to a diagnostic when no file system exists (browser)', () => {
    vi.stubGlobal('process', undefined);
    try {
      const r = expandIncludes('a\ninclude "frag.sld"\nb');
      expect(r.diagnostics).toHaveLength(1);
      expect(r.source).toBe('a\nb');
      // Source without directives never needs a host.
      expect(expandIncludes('a --> b').diagnostics).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the Node entry engine reads real files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seldia-a6-'));
    try {
      writeFileSync(join(dir, 'frag.sld'), '  shared: [Shared]');
      const main = join(dir, 'main.sld');
      const r = createNodeEngine().parse('diagram flowchart "F" {\n  include "frag.sld"\n  shared --> b\n}', main);
      expect(r.ok).toBe(true);
      expect(nodeIncludeHost.exists(join(dir, 'frag.sld'))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('only the Node entry (node.ts) imports node:* modules', () => {
    const root = join(__dirname, '..', 'src');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) { walk(p); continue; }
        if (!p.endsWith('.ts') || relative(root, p) === 'node.ts') continue;
        if (/(?:from|import)\s*\(?\s*['"](?:node:|fs['"]|path['"]|os['"])/.test(readFileSync(p, 'utf-8'))) offenders.push(relative(root, p));
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
