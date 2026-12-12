# @seldia/interaction

**SelDiA interaction primitives** — the type vocabulary for visual diagram editing and DSL source mapping.

This package is **type-only**: it exports the shared editing vocabulary and
source-map contracts used to build interactive diagram editors on top of
SelDiA. It ships no runtime implementation — the reference implementation
lives in the VS Code extension ([`seldia-vscode`](../vscode-ext)), whose
webview client and edit session implement these interfaces.

## Features

- 🧩 **Edit operation vocabulary** — move/resize/add/delete nodes and edges, label and style edits, rerouting, z-order, grouping, and `EditTransaction` batching
- 🎛️ **Editing state types** — `EditMode`, `VisualEditState`, `EditIntent`, `HitTestResult`, `VisualEditManager`, `GestureRecognizer`
- ↩️ **Undo/Redo contract** — the `UndoRedoManager` interface
- 🩹 **DSL patching** — `DslPatch` and `TextEdit` types for writing edits back to source
- 🗺️ **Source maps** — `SourceMap` and per-element entry types for bidirectional IR ↔ DSL source mapping
- 🔁 **Sync contract** — `SyncController`, `CodeGenerator`, and `DiffPatcher` interfaces

## Installation

```bash
npm install @seldia/interaction
```

## Usage

```typescript
import type {
  EditMode,
  VisualEditState,
  DslPatch,
  UndoRedoManager,
  SourceMap,
  SyncController,
} from '@seldia/interaction';

// Implement these interfaces in your own editor host. See
// packages/vscode-ext for the reference implementation.
```

## License

AGPL-3.0-or-later
