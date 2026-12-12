# @seldia/cli

**SelDiA CLI** — Compile, validate, init, and serve SelDiA diagram files from the command line.

## Installation

```bash
npm install -g @seldia/cli
```

Or use directly with npx:

```bash
npx @seldia/cli compile diagram.sld
```

## Commands

### `compile`

Compile a `.sld` file and render to SVG:

```bash
seldia compile diagram.sld
seldia compile diagram.sld --output diagram.svg
seldia compile diagram.sld --theme blueprint
```

### `validate`

Validate a `.sld` file for syntax and semantic errors:

```bash
seldia validate diagram.sld
```

### `serve`

Start a development server with live reload:

```bash
seldia serve diagram.sld
seldia serve diagram.sld --port 8080
```

### `init`

Scaffold a new SelDiA diagram. Signature: `init <type> [-o <path>]` — the diagram type is a positional argument, there is no `--type` flag:

```bash
seldia init flowchart
seldia init sequence -o my-sequence.sld
seldia init c4-context -o system-context.sld
```

### `render`

Render every `.sld` file and ```` ```seldia ```` fenced block under a directory to SVG:

```bash
seldia render docs -o diagrams
```

### `export`

Export a `.sld` file to another diagram format:

```bash
seldia export diagram.sld --to mermaid -o diagram.mmd
```

## License

AGPL-3.0-or-later
