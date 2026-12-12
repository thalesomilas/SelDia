// =============================================================================
// SelDiA CLI — exit-code behavior tests (subprocess pattern, as diff.test.ts)
// =============================================================================

import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CLI = join(__dirname, '../dist/index.js');

function run(args: string[]): { stdout: string; stderr: string; status: number } {
  try {
    const stdout = execFileSync('node', [CLI, ...args], { encoding: 'utf-8' });
    return { stdout, stderr: '', status: 0 };
  } catch (err: any) {
    return { stdout: err.stdout ?? '', stderr: err.stderr ?? '', status: err.status ?? 1 };
  }
}

describe('seldia exit codes', () => {
  let dir: string;
  let goodFile: string;
  let badFile: string;
  let batchDir: string;
  let batchOkDir: string;

  beforeAll(() => {
    if (!existsSync(CLI)) {
      throw new Error(`CLI not built: ${CLI} does not exist. Run "npm run build" in packages/cli first.`);
    }
    dir = mkdtempSync(join(tmpdir(), 'seldia-cli-exit-'));

    goodFile = join(dir, 'good.sld');
    writeFileSync(goodFile, `diagram flowchart "G" {\n    a: [A]\n    b: [B]\n    a --> b\n}\n`);

    badFile = join(dir, 'bad.sld');
    writeFileSync(badFile, `diagram flowchart "B" {\n    a: [A\n}\n`);

    batchDir = join(dir, 'batch');
    mkdirSync(batchDir, { recursive: true });
    writeFileSync(join(batchDir, 'ok.sld'), `diagram flowchart "OK" {\n    a: [A]\n    b: [B]\n    a --> b\n}\n`);
    writeFileSync(join(batchDir, 'broken.sld'), `diagram flowchart "Broken" {\n    a: [A\n}\n`);

    batchOkDir = join(dir, 'batch-ok');
    mkdirSync(batchOkDir, { recursive: true });
    writeFileSync(join(batchOkDir, 'a.sld'), `diagram flowchart "A" {\n    a: [A]\n    b: [B]\n    a --> b\n}\n`);
  });

  it('--version reports the package.json version, not a hardcoded one', () => {
    const { stdout, status } = run(['--version']);
    expect(status).toBe(0);
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
    expect(stdout).not.toContain('1.0.0');
  });

  it('validate exits 0 for a valid file', () => {
    const { status } = run(['validate', goodFile]);
    expect(status).toBe(0);
  });

  it('validate and compile exit 1 on a duplicate node ID (A6)', () => {
    const dup = join(dir, 'dup.sld');
    writeFileSync(dup, `diagram flowchart "D" {\n    a: [A]\n    a: [Again]\n    a --> b\n}\n`);
    const v = run(['validate', dup]);
    expect(v.status).toBe(1);
    expect(v.stderr).toContain('Duplicate node ID');
    expect(run(['compile', dup, '-o', join(dir, 'dup.svg')]).status).toBe(1);
  });

  it('validate exits 1 for a file with errors', () => {
    const { status } = run(['validate', badFile]);
    expect(status).toBe(1);
  });

  it('compile --batch exits 1 when any file fails', () => {
    const { status } = run(['compile', batchDir, '--batch', '-o', join(dir, 'batch-out')]);
    expect(status).toBe(1);
  });

  it('compile --batch exits 0 when all files compile', () => {
    const { status } = run(['compile', batchOkDir, '--batch', '-o', join(dir, 'batch-ok-out')]);
    expect(status).toBe(0);
  });

  it('theme show with an unknown theme exits 1 and reports to stderr', () => {
    const { stderr, status } = run(['theme', 'show', 'no-such-theme']);
    expect(status).toBe(1);
    expect(stderr).toMatch(/Theme not found/i);
  });

  it('check --max with a non-numeric value exits 1 with a clear error', () => {
    const { stderr, status } = run(['check', goodFile, '--max', 'abc']);
    expect(status).toBe(1);
    expect(stderr).toMatch(/--max/i);
  });

  it('init with an unknown diagram type exits 1 and lists valid types', () => {
    const { stderr, status } = run(['init', 'flowchat', '-o', join(dir, 'typo.sld')]);
    expect(status).toBe(1);
    expect(stderr).toMatch(/Unknown diagram type/i);
    expect(stderr).toMatch(/flowchart/);
  });

  it('init escapes quotes in --title so the generated file validates', () => {
    const out = join(dir, 'quoted.sld');
    const { status } = run(['init', 'flowchart', '--title', 'My "Quoted" Title', '-o', out]);
    expect(status).toBe(0);
    const { status: vStatus } = run(['validate', out]);
    expect(vStatus).toBe(0);
  });

  it('md2pdf exits 1 and admits it is not implemented', () => {
    const md = join(dir, 'doc.md');
    writeFileSync(md, '# Doc\n');
    const { stdout, stderr, status } = run(['md2pdf', md]);
    expect(status).toBe(1);
    expect(stderr).toMatch(/not implemented/i);
    expect(stdout).not.toMatch(/✅/);
  });

  it('compile -o into a missing directory creates it and exits 0', () => {
    const out = join(dir, 'nested', 'deeper', 'out.svg');
    const { status } = run(['compile', goodFile, '-o', out]);
    expect(status).toBe(0);
    expect(existsSync(out)).toBe(true);
  });
});
