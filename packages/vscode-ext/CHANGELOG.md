# Changelog

## Unreleased

- **Removed** Copilot/Claude skill deployment (4 commands, status bar item,
  first-run prompt, walkthrough step, `seldia.copilotSkill.enabled`) and the
  render/check/list-types LM tools. `seldia_validateDiagram` is the only agent
  interface left, with a one-line description and capped output.

## 1.65.0

Unified Diagram-as-Code extension for VS Code: parses Mermaid, PlantUML, and
the SelDiA DSL into a shared IR and renders 31+ diagram types with a
hand-drawn Rough.js aesthetic.

- **Diagram types** — flowchart, sequence, class, C4, BPMN, DMN, state, ER,
  Gantt, mindmap, charts, Sankey, timeline, Git graph, floorplan, work-item,
  and more, all through one DSL
- **Language Server** — diagnostics, completion, hover docs, go-to-definition,
  document symbols
- **Interactive editing** — drag-drop, zoom/pan, inline label editing,
  collapse/expand groups, undo/redo, with visual edits round-tripping back to
  source
- **Import/export** — Mermaid and PlantUML import to IR; export back to
  Mermaid, PlantUML, BPMN XML, or SQL DDL
- **Markdown integration** — auto-detected fenced diagram blocks with inline
  SVG preview and CodeLens export actions
- **Marp support** — slide preview and Markdown-to-PDF export with diagrams
  rendered inline
- **GitHub Copilot skill** — deploy SelDiA DSL knowledge as a Copilot skill,
  plus Language Model Tools for render/validate/list-types
- **Floorplan mode** — auto exterior wall dimensioning, live drag guides,
  edit-visually toolbar
