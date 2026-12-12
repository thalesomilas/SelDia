// =============================================================================
// @seldia/core/node — Node-only entry
// =============================================================================
// Everything in the browser-safe entry (index.ts) plus the pieces that need the
// file system. This is the only module that imports `node:*` statically, so a
// bundler targeting the browser never sees it. Node hosts that want a
// deterministic file host (rather than the `process.getBuiltinModule` lookup the
// default entry falls back on) import from here.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createEngine as createBaseEngine, type CoreEngine, type EngineOptions } from './engine.js';
import { expandIncludes as expandIncludesWith, type IncludeHost, type IncludeExpansionResult } from './macro/include.js';

export * from './index.js';

/** `include "file.sld"` file access backed by node:fs / node:path. */
export const nodeIncludeHost: IncludeHost = {
  readFile: (p) => readFileSync(p, 'utf-8'),
  exists: (p) => existsSync(p),
  resolve: (...s) => resolve(...s),
  dirname: (p) => dirname(p),
  cwd: () => process.cwd(),
};

/** Engine whose `include` directives read from the local file system. */
export function createEngine(options?: EngineOptions): CoreEngine {
  return createBaseEngine({ includeHost: nodeIncludeHost, ...options });
}

/** `expandIncludes` bound to the Node file host. */
export function expandIncludes(source: string, filePath?: string): IncludeExpansionResult {
  return expandIncludesWith(source, filePath, nodeIncludeHost);
}
