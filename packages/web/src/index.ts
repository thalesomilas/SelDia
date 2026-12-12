// =============================================================================
// SelDiA — Web Components & CodeMirror Language Mode Entry Point
// =============================================================================

import { LitElement, html, css } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { customElement, property, state } from 'lit/decorators.js';
import { createEngine } from '@seldia/core';
import type { CoreEngine } from '@seldia/core';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ── <seldia-viewer> ──────────────────────────────────────────────────────────
@customElement('seldia-viewer')
export class SelDiAViewer extends LitElement {
  static styles = css`
    :host { display: block; }
    .container { padding: 16px; }
    svg { max-width: 100%; height: auto; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,.1); }
    .error { color: #e53e3e; padding: 16px; background: #fff5f5; border-radius: 8px; font-family: monospace; }
  `;

  @property({ type: String }) src = '';
  @property({ type: String }) dsl = '';
  @property({ type: String }) theme = 'sketchy-light';
  // Reserved for future zoom/pan/selection support; currently has no effect.
  @property({ type: Boolean }) interactive = false;

  // Built lazily from this.theme (see ensureEngine) so the documented theme
  // attribute/property is honoured, and recreated when the theme changes.
  private engine: CoreEngine | null = null;
  @state() private svgContent = '';
  // Increments per compile; results from an older generation are discarded so
  // overlapping async compiles cannot let a stale render win.
  private compileGen = 0;

  async updated(changed: Map<string, unknown>) {
    if (changed.has('theme')) this.engine = null; // recreate with the new theme
    if (changed.has('dsl') || changed.has('theme') || changed.has('src')) {
      await this.compile();
    }
  }

  private ensureEngine(): CoreEngine {
    if (!this.engine) {
      this.engine = createEngine({ config: { defaultTheme: this.theme, render: { theme: this.theme } } });
    }
    return this.engine;
  }

  private async compile() {
    const gen = ++this.compileGen;
    let source = this.dsl;
    if (this.src && !source) {
      try {
        const resp = await fetch(this.src);
        if (!resp.ok) {
          if (gen === this.compileGen) {
            this.svgContent = `<div class="error">Failed to load ${escapeHtml(this.src)}: HTTP ${resp.status}</div>`;
          }
          return;
        }
        source = await resp.text();
      } catch {
        if (gen === this.compileGen) {
          this.svgContent = `<div class="error">Failed to load: ${escapeHtml(this.src)}</div>`;
        }
        return;
      }
    }
    if (!source) { this.svgContent = ''; return; }
    const result = await this.ensureEngine().compile(source, this.src || undefined);
    if (gen !== this.compileGen) return; // a newer compile superseded this one
    this.svgContent = result.ok ? result.value.svg : `<div class="error">Compile error</div>`;
  }

  render() {
    return html`<div class="container">${unsafeHTML(this.svgContent)}</div>`;
  }
}

// ── <seldia-editor> ──────────────────────────────────────────────────────────
@customElement('seldia-editor')
export class SelDiAEditor extends LitElement {
  static styles = css`
    :host { display: flex; flex-direction: column; height: 100%; }
    textarea { flex: 1; font-family: 'JetBrains Mono', 'Fira Code', monospace; font-size: 13px; padding: 16px; border: 1px solid #e2e8f0; border-radius: 8px; resize: none; outline: none; background: #f8fafc; color: #1a202c; line-height: 1.5; }
    textarea:focus { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,.1); }
    .toolbar { display: flex; gap: 8px; padding: 8px 0; align-items: center; }
    .toolbar button { padding: 6px 12px; border: 1px solid #e2e8f0; border-radius: 6px; background: #fff; cursor: pointer; font-size: 12px; }
    .toolbar button:hover { background: #f1f5f9; }
    .status { font-size: 11px; color: #64748b; margin-left: auto; }
  `;

  @property({ type: String }) diagram = 'flowchart';
  @property({ type: String }) theme = 'sketchy-light';
  @property({ type: String }) value = '';
  @property({ type: Boolean }) readonly = false;

  // Built lazily from this.theme (see ensureEngine) so the documented theme
  // attribute/property is honoured, and recreated when the theme changes.
  private engine: CoreEngine | null = null;
  @state() private outputSvg = '';
  @state() private statusMessage = '';

  protected updated(changed: Map<string, unknown>) {
    if (changed.has('theme')) this.engine = null; // recreate with the new theme
  }

  private ensureEngine(): CoreEngine {
    if (!this.engine) {
      this.engine = createEngine({ config: { defaultTheme: this.theme, render: { theme: this.theme } } });
    }
    return this.engine;
  }

  render() {
    return html`
      <div class="toolbar">
        <button @click=${this.compile}>▶ Compile</button>
        <button @click=${this.copy}>📋 Copy SVG</button>
        <span class="status">${this.statusMessage || (this.outputSvg ? '✅ Rendered' : '⚪ Ready')}</span>
      </div>
      <textarea .value=${this.value} @input=${this.onInput} ?readonly=${this.readonly} placeholder="diagram ${this.diagram} &quot;Title&quot; { ... }"></textarea>
      ${this.outputSvg ? html`<div style="padding:12px;border:1px solid #e2e8f0;border-radius:8px;margin-top:8px">${unsafeHTML(this.outputSvg)}</div>` : ''}
    `;
  }

  private onInput(e: Event) {
    this.value = (e.target as HTMLTextAreaElement).value;
    const detail = { value: this.value };
    // bubbles/composed so listeners outside the shadow root (on the element or
    // its ancestors) receive it; seldia-change is a namespaced alias.
    this.dispatchEvent(new CustomEvent('change', { detail, bubbles: true, composed: true }));
    this.dispatchEvent(new CustomEvent('seldia-change', { detail, bubbles: true, composed: true }));
  }

  private async compile() {
    if (!this.value) return;
    this.statusMessage = '';
    const result = await this.ensureEngine().compile(this.value);
    this.outputSvg = result.ok ? result.value.svg : `<div style="color:#e53e3e;padding:12px;background:#fff5f5;border-radius:8px">❌ ${escapeHtml((result.errors || []).map((e: any) => e.message).join(', '))}</div>`;
  }

  private async copy() {
    if (!this.outputSvg) return;
    try {
      await navigator.clipboard.writeText(this.outputSvg);
      this.statusMessage = '📋 Copied';
    } catch {
      this.statusMessage = '⚠️ Copy failed';
    }
  }
}

// ── <seldia-live> ────────────────────────────────────────────────────────────
@customElement('seldia-live')
export class SelDiALive extends LitElement {
  static styles = css`
    :host { display: grid; grid-template-columns: 1fr 1fr; height: 100vh; gap: 16px; padding: 16px; }
    .panel { display: flex; flex-direction: column; }
    .panel-header { font-weight: 600; font-size: 14px; color: #64748b; margin-bottom: 8px; text-transform: uppercase; letter-spacing: .05em; }
    textarea { flex: 1; font-family: monospace; font-size: 13px; padding: 16px; border: 1px solid #e2e8f0; border-radius: 8px; resize: none; outline: none; background: #f8fafc; }
    textarea:focus { border-color: #3b82f6; }
    .preview { flex: 1; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; overflow: auto; background: #fff; }
    svg { max-width: 100%; height: auto; }
  `;

  @property({ type: String }) theme = 'sketchy-light';
  // Built lazily from this.theme (see ensureEngine) so the documented theme
  // attribute/property is honoured, and recreated when the theme changes.
  private engine: CoreEngine | null = null;
  @state() private dsl = '';
  @state() private svgOut = '';
  private compileGen = 0;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  protected updated(changed: Map<string, unknown>) {
    if (changed.has('theme')) this.engine = null; // recreate with the new theme
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
  }

  private ensureEngine(): CoreEngine {
    if (!this.engine) {
      this.engine = createEngine({ config: { defaultTheme: this.theme, render: { theme: this.theme } } });
    }
    return this.engine;
  }

  render() {
    return html`
      <div class="panel">
        <div class="panel-header">📝 DSL Editor</div>
        <textarea @input=${this.onInput} .value=${this.dsl} placeholder="diagram flowchart &quot;Title&quot; { ... }"></textarea>
      </div>
      <div class="panel">
        <div class="panel-header">🎨 Preview</div>
        <div class="preview">${this.svgOut ? unsafeHTML(this.svgOut) : html`<div style="color:#94a3b8;text-align:center;padding:40px">Edit the DSL to see the preview</div>`}</div>
      </div>
    `;
  }

  private onInput(e: Event) {
    this.dsl = (e.target as HTMLTextAreaElement).value;
    // Debounce so a burst of keystrokes triggers one compile, not one per key.
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    if (!this.dsl) { this.svgOut = ''; return; }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.compile();
    }, 200);
  }

  private async compile() {
    if (!this.dsl) { this.svgOut = ''; return; }
    const gen = ++this.compileGen;
    const result = await this.ensureEngine().compile(this.dsl);
    if (gen !== this.compileGen) return; // a newer compile superseded this one
    this.svgOut = result.ok ? result.value.svg : `<div style="color:#e53e3e">${escapeHtml((result.errors || []).map((err: any) => err.message).join('; '))}</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'seldia-viewer': SelDiAViewer;
    'seldia-editor': SelDiAEditor;
    'seldia-live': SelDiALive;
  }
}

// ── CodeMirror 6 Language Mode Exports ───────────────────────────────────────
export { seldiaLanguage, seldiaAutocomplete, seldiaIndent } from './codemirror/seldia-language.js';
