// SelDiA — the single Language Model tool (seldia_validateDiagram).
// Kept deliberately terse: its description ships in every agent request,
// and its output feeds a check/fix loop. Name must match package.json.

import * as vscode from 'vscode';
import type { CoreEngine } from '@seldia/core';

interface ValidateInput { source: string; fileName?: string }

const MAX_DIAGNOSTICS = 10;

class ValidateDiagramTool implements vscode.LanguageModelTool<ValidateInput> {
  constructor(private engine: CoreEngine) {}

  async invoke(
    options: vscode.LanguageModelToolInvocationOptions<ValidateInput>
  ): Promise<vscode.LanguageModelToolResult> {
    const { source, fileName } = options.input;
    const diags = this.engine.validate(source, fileName);
    const lines = diags
      .slice(0, MAX_DIAGNOSTICS)
      .map((d) => `L${d.source.startLine} ${d.severity}: ${d.message}${d.code ? ` (${d.code})` : ''}`);
    if (diags.length > MAX_DIAGNOSTICS) lines.push(`+${diags.length - MAX_DIAGNOSTICS} more`);
    return new vscode.LanguageModelToolResult([
      new vscode.LanguageModelTextPart(lines.length ? lines.join('\n') : 'OK'),
    ]);
  }
}

export function registerLanguageModelTools(context: vscode.ExtensionContext, engine: CoreEngine): void {
  context.subscriptions.push(vscode.lm.registerTool('seldia_validateDiagram', new ValidateDiagramTool(engine)));
}
