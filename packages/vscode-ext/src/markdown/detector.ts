// =============================================================================
// SelDiA — Markdown Block Detector
// =============================================================================
// Scans Markdown documents for ```seldia fenced code blocks
// and tracks them across document edits.

import * as vscode from 'vscode';
import { scanDiagramBlocks, findBlockAtLine } from '../edit/blocks.js';

export interface SelDiABlock {
  /** Unique block ID within the document */
  id: string;

  /** 0-based index of the block in order of discovery */
  index: number;

  /** The diagram type (from language suffix or inferred) */
  diagramType: string;

  /** The full DSL source code inside the block */
  source: string;

  /** The range of the fenced code block in the document */
  range: vscode.Range;

  /** The line number of the opening fence */
  startLine: number;

  /** The line number of the closing fence */
  endLine: number;

  /** Whether this block has been rendered */
  rendered: boolean;

  /** Whether the block has compile errors */
  hasError: boolean;

  /** Error messages if any */
  errorMessage?: string;
}

export type BlockDetectionListener = (blocks: SelDiABlock[]) => void;

export type DetectorDisposeListener = (document: vscode.TextDocument) => void;

export class BlockDetector {
  private document: vscode.TextDocument;
  private blocks: SelDiABlock[] = [];
  private listeners: BlockDetectionListener[] = [];
  private disposeListeners: DetectorDisposeListener[] = [];
  private changeDisposable: vscode.Disposable | null = null;
  private debounceTimer: any = null;

  constructor(document: vscode.TextDocument) {
    this.document = document;
  }

  /**
   * Start watching the document for changes.
   */
  start(): void {
    this.scan();
    this.changeDisposable = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === this.document.uri.toString()) {
        this.document = e.document;
        this.scheduleScan();
      }
    });
  }

  /**
   * Stop watching the document.
   */
  stop(): void {
    if (this.changeDisposable) {
      this.changeDisposable.dispose();
      this.changeDisposable = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  /**
   * Listen for block detection events.
   */
  onBlocksDetected(listener: BlockDetectionListener): void {
    this.listeners.push(listener);
  }

  /**
   * Remove a listener.
   */
  removeListener(listener: BlockDetectionListener): void {
    this.listeners = this.listeners.filter(l => l !== listener);
  }

  /**
   * Listen for detector disposal. Invoked with the detector's document from
   * dispose() — the owner uses it to clear the editor's SelDiA decorations
   * (SelDiADecorator.clearDecorations), which live on a decoration type the
   * detector itself knows nothing about.
   */
  onDispose(listener: DetectorDisposeListener): void {
    this.disposeListeners.push(listener);
  }

  /**
   * Get the currently detected blocks.
   */
  getBlocks(): SelDiABlock[] {
    return [...this.blocks];
  }

  /**
   * Get a block by its id.
   */
  getBlock(id: string): SelDiABlock | undefined {
    return this.blocks.find(b => b.id === id);
  }

  /**
   * Get block at a given position.
   */
  getBlockAtPosition(position: vscode.Position): SelDiABlock | undefined {
    return findBlockAtLine(this.blocks.map(b => ({ block: b, fenceLine: b.startLine, sourceEndLine: b.endLine })), position.line)?.block;
  }

  /**
   * Force a re-scan of the document.
   */
  scan(): SelDiABlock[] {
    this.blocks = this.detectBlocks();
    this.notifyListeners();
    return this.blocks;
  }

  private scheduleScan(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.scan();
    }, 300); // Debounce 300ms after last edit
  }

  /** Delegates to the shared scanner (edit/blocks.ts) so the host's CodeLens
   *  and decorations agree with the preview, the block editor and the md
   *  visual editor on what a fence is. Only SelDiA fences are surfaced here
   *  (mermaid/plantuml fences are rendered elsewhere); `// seldia <type>` hint
   *  blocks are enabled. */
  private detectBlocks(): SelDiABlock[] {
    const text = this.document.getText();
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    return scanDiagramBlocks(text, { hints: true })
      .filter((b) => b.hinted || b.lang.startsWith('seldia'))
      .map((b, index) => ({
        id: `seldia-block-${index}`,
        index,
        diagramType: b.diagramType,
        source: b.source,
        range: new vscode.Range(
          new vscode.Position(b.fenceLine, 0),
          new vscode.Position(b.sourceEndLine, lines[b.sourceEndLine]?.length || 0)
        ),
        startLine: b.fenceLine,
        endLine: b.sourceEndLine,
        rendered: false,
        hasError: false,
      }));
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener(this.blocks);
    }
  }

  /**
   * Update a block's source (for visual edit round-trip).
   */
  updateBlockSource(blockId: string, newSource: string): void {
    const block = this.blocks.find(b => b.id === blockId);
    if (!block) return;

    const edit = new vscode.WorkspaceEdit();
    const uri = this.document.uri;

    // Replace the content between fences
    const contentStartLine = block.startLine + 1;
    const contentEndLine = block.endLine;
    const contentRange = new vscode.Range(
      new vscode.Position(contentStartLine, 0),
      new vscode.Position(contentEndLine, 0)
    );

    edit.replace(uri, contentRange, newSource + '\n');
    vscode.workspace.applyEdit(edit);
  }

  /**
   * Dispose the detector.
   */
  dispose(): void {
    this.stop();
    this.listeners = [];
    this.blocks = [];
    for (const listener of this.disposeListeners) {
      listener(this.document);
    }
    this.disposeListeners = [];
  }
}
