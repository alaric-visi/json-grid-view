# JSON Grid View

A standalone, 100% client-side TypeScript and React application for turning raw JSON, JSON Lines (`.jsonl` / `.ndjson`), and HTML `<script type="application/ld+json">` blocks into an interactive, searchable table and card tree explorer.

No backend, no API keys, and no network requests — all parsing, rendering, searching, path formatting, and CSV export run locally in your browser.

![Split view with a JSON-LD product page in the editor and its grid alongside](docs/screenshots/overview.png)

---

## Table of Contents

- [Features](#features)
- [Getting Started](#getting-started)
- [Available Scripts](#available-scripts)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Architecture & Project Structure](#architecture--project-structure)
- [Embedding & Reusing Components](#embedding--reusing-components)
- [Operational Limits](#operational-limits)
- [Deployment](#deployment)
- [Tech Stack](#tech-stack)
- [License](#license)

---

## Features

### Flexible Input & Automatic Format Detection
- **Multiple Input Methods**: Paste, type, open via file picker, or drag and drop files anywhere on the page (`.json`, `.jsonld`, `.jsonl`, `.ndjson`, `.txt`, `.html`, `.htm`) up to **50 MB**.
- **HTML JSON-LD Extraction**: Paste or open full HTML page source to detect and extract every `<script type="application/ld+json">` block (including blocks wrapped in HTML comments or `CDATA`). Reports declared `schema.org` `@type` values and pinpoints broken blocks with exact line and column coordinates in the original HTML source.
- **JSON Lines (`.jsonl` / `.ndjson`) Conversion**: Automatically detects newline-delimited JSON (2+ non-empty JSON lines, such as BigQuery/GA4 exports or log streams) and converts records into a structured JSON list.
- **Built-in Samples**: Includes sample datasets for product page JSON-LD (`@graph`), a Search Console API response, and an HTML page containing multiple JSON-LD blocks.

![JSON-LD blocks extracted from page source, with one broken block reported by line and column](docs/screenshots/html-json-ld.png)

### Lossless Parsing & Error Diagnostics
- **Exact Large Numbers**: Uses a custom recursive-descent parser (`parseJson` in [`src/core/parse.ts`](src/core/parse.ts)) that preserves integers above `Number.MAX_SAFE_INTEGER` (`2^53`), numbers with >15 significant digits, and out-of-range numbers as `LosslessNumber` values across the grid, **Prettify**, **Minify**, **Copy**, and **CSV Export**.
- **Readable Error Reporting**: Reports syntax errors (trailing commas, single quotes, comments, unquoted keys, unclosed brackets/braces with opening coordinates) with a one-click **Go to error** jump in the editor.
- **Stale-Grid Preservation**: While editing, invalid JSON keeps the last valid grid visible (marked as out of date) until syntax errors are resolved.
- **Safe Property Handling**: Guards against prototype pollution (`__proto__`) and enforces a maximum nesting depth of 2,000 levels.

![A missing comma reported with its line and column, while the grid keeps the last valid version](docs/screenshots/error-diagnostics.png)

### Interactive Tables, Cards & Tree Explorer
- **Automatic Table vs. Card View**: Homogeneous arrays of 2 or more flat-ish objects (up to 15 union keys and at least 60% key density) automatically render as a sortable data table; irregular or wide nested arrays render as vertical key/value cards. Wide tables scroll sideways inside the card. Switch any array between **Cards** and **Table** at any time.
- **Column Sorting**: Click column headers in Table view to cycle ascending, descending, and default document order using natural numeric + case-insensitive collation (`Intl.Collator`), with missing/null cells placed last.
- **Lazy Rendering & Pagination**: Nodes build lazily on expand, paginate at **100 rows** per level ("Show 100 more", "Show 100 earlier", "Back to start", and "Show all" up to 5,000 items), and enforce a 20,000-row budget on **Expand all** / **Open levels**.
- **Smart Value Formatting**:
  - Clickable links (`target="_blank" rel="noopener noreferrer"`) for `http://` and `https://` URLs.
  - Clickable `https://schema.org/<Type>` links for `@type` values.
  - Inline UTC timestamp annotations for numeric values under time-related keys (auto-detecting seconds, milliseconds, or microseconds between `2000-01-01` and `2100-01-01`).
  - Hover tooltips on `LosslessNumber` cells explaining exact-text preservation.

![Search Console rows as a data table sorted by impressions](docs/screenshots/data-table.png)

### Fast Search & Path Inspection
- **Full-Tree Search**: Press `/` anywhere to jump to search. Searches keys and primitive values case-insensitively in document order (up to 2,000 matches), automatically expanding collapsed ancestors and jumping to the matching page in paginated lists.
- **Path Copying**: Click any key, array index, or value to copy the value or its path formatted as:
  - **JavaScript** (e.g. `data["@graph"][2].offers.price`)
  - **JSONPath** (e.g. `$['@graph'][2].offers.price`)
  - **jq** (e.g. `."@graph"[2].offers.price`)

![Search matches highlighted in the grid, with the selected key's path in the footer](docs/screenshots/search-and-path.png)

### Formula-Safe CSV Export
- Export any array of objects (either from the array toolbar or the footer path bar) to a UTF-8 CSV file (with BOM for Excel compatibility).
- Nested objects flatten into dotted columns (`offers.price`), short primitive arrays (≤ 10 items) expand into indexed columns (`keys[0]`, `keys[1]`), longer primitive arrays join with `; `, and nested containers serialize as compact JSON.
- Neutralizes spreadsheet formula injection by prefixing non-numeric strings starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.

### Workspace
- **Split view**, **Editor** and **Grid** modes with a draggable (and keyboard-accessible) divider (`22%`–`78%`, double-click to reset to `50%`).
- At 900px and below, one panel shows at a time with the view switch along the bottom of the screen.
- **Prettify**, **Minify** and **Clear**, which undo with `Ctrl+Z` / `⌘Z` on text up to 200,000 characters. Reformatting keeps the grid's open nodes, sorting and selection.
- **Copy JSON** and **Download** for the formatted document.
- Automatic `localStorage` persistence for input (up to 2,000,000 characters), split percentage, and preferred path format.

<img src="docs/screenshots/mobile.png" alt="The grid on a phone-width screen, with the view switch along the bottom" width="300">

---

## Getting Started

### Prerequisites

- Node.js (v18+ recommended) and `npm`

### Installation & Local Development

```bash
git clone https://github.com/alaric-visi/json-grid-view.git
cd json-grid-view
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check with `tsc --noEmit` and build static assets to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest unit and component test suite |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run typecheck` | Run TypeScript type-checking without emitting files |

---

## Keyboard Shortcuts

| Context | Shortcut | Action |
| --- | --- | --- |
| Global (outside inputs) | `/` | Focus the search bar (brings the grid on screen if needed) |
| Search bar | `Enter` / `Shift+Enter` | Jump to next / previous match |
| Search bar | `Escape` | Clear the search query |
| Editor | `Tab` | Insert two spaces |
| Editor | `Escape`, then `Tab` | Move keyboard focus out of the editor |
| Split divider | `ArrowLeft` / `ArrowRight` | Resize panels by 2% (hold `Shift` for 5%) |
| Split divider | `Home` / `End` / `Enter` | Jump to 22% / 78% / reset to 50% |

---

## Architecture & Project Structure

```text
├── index.html                  # HTML entry point
├── netlify.toml                # Netlify build & SPA fallback configuration
├── vite.config.ts              # Vite & Vitest (jsdom) configuration
├── docs/screenshots/           # README screenshots
└── src/
    ├── main.tsx                # React root mount, font and stylesheet
    ├── core/                   # Pure data functions: no DOM, no React
    │   ├── parse.ts            #   Lossless parser with readable errors
    │   ├── stringify.ts        #   Lossless stringify
    │   ├── path.ts             #   Path formats (JavaScript, JSONPath, jq) and lookup
    │   ├── search.ts, stats.ts, format.ts, timestamp.ts
    │   ├── csv.ts              #   Formula-safe CSV
    │   ├── json-ld.ts          #   JSON-LD extraction from HTML
    │   └── json-lines.ts
    ├── grid/                   # Framework-agnostic DOM renderer
    │   ├── JSONGrid.ts         #   View state, events and rendering
    │   ├── table-model.ts      #   Table or cards, columns and sort order
    │   ├── paging.ts, preview.ts, primitive.ts, dom.ts
    ├── app/                    # React interface
    │   ├── JsonGridView.tsx    #   Composes the hooks and components below
    │   ├── model/              #   document.ts (state reducer), importers.ts, samples.ts
    │   ├── hooks/              #   useDocument, useGrid, useGridSearch, useEditor, useSplit…
    │   ├── components/         #   Header, panels, path bar, empty state, About
    │   └── browser.ts          #   Storage, clipboard and downloads
    └── styles/                 # Plain CSS in cascade layers; tokens.css holds the design tokens
```

Dependencies point one way: `app` → `grid` → `core`. Tests sit beside the code they cover.

The editor's document is a single state value changed only by `documentReducer` ([`src/app/model/document.ts`](src/app/model/document.ts)). It decides what the grid shows: the last valid version while an edit is broken, and nothing when a new document is broken.

### Visual design

Shares its design language with On-Page Keyword Analysis: a pale page, a grey stage behind the results, white cards, near-black actions, brass for what's selected and orange as a small signal. Colours, type, spacing and radii are set in [`src/styles/tokens.css`](src/styles/tokens.css). The design is light only.

---

## Embedding & Reusing Components

### React Component (`JsonGridView`)

```tsx
import '@fontsource-variable/host-grotesk';
import './src/styles/index.css';
import { JsonGridView } from './src/app/JsonGridView';

<JsonGridView
  backHref={null}             // Optional back link URL (null hides the button)
  backLabel="Back to Tools"   // Label for the optional back link
  storageKey="json-grid-view" // localStorage prefix (pass null to disable persistence)
/>
```

The stylesheet includes page-level defaults (`src/styles/base.css`), so it expects to own the page.

### Framework-Agnostic DOM Renderer (`JSONGrid`)

[`JSONGrid`](src/grid/JSONGrid.ts) has no React dependency and can mount into any DOM element. Its styles are in `src/styles/grid.css` and need only `tokens.css`:

```ts
import { JSONGrid } from './src/grid';

const grid = new JSONGrid(containerElement, {
  onSelect: (path) => console.log('Selected path:', path),
  onExportCsv: (path) => console.log('Export CSV for path:', path),
});

grid.setData(parsedJson);
```

---

## Operational Limits

| Limit | Value | Purpose |
| --- | --- | --- |
| Max file size | `50 MB` | Prevents browser tab out-of-memory crashes |
| `localStorage` persistence | `2,000,000` chars | Fits safely within ~5 MB browser storage quota |
| Search results | `2,000` matches | Keeps search traversal instantaneous |
| Max JSON nesting depth | `2,000` levels | Prevents call stack / rendering overflow |
| Undoable Prettify / Minify / Clear | `200,000` chars | Longer text is replaced directly, which is faster |
| Table / object page size | `100` rows | Keeps DOM size small on large documents |
| Expand-all budget | `20,000` rows | Prevents UI freezes on huge trees |

---

## Deployment

Run `npm run build` to generate the static bundle in `dist/`.

The included [`netlify.toml`](netlify.toml) configures automatic Netlify builds (`npm run build`, publishing `dist/`) with an SPA redirect rule (`/*` -> `/index.html`, status `200`). It can also be deployed to any static host (GitHub Pages, Cloudflare Pages, Vercel, S3, etc.).

---

## Tech Stack

- **UI**: React 18, plain CSS with cascade layers and custom properties
- **Font**: [Host Grotesk](https://github.com/Element-Type/HostGrotesk) (SIL Open Font License 1.1), served with the site from `@fontsource-variable/host-grotesk`
- **Language & Build**: TypeScript 5.7, Vite 6
- **Testing**: Vitest 2.1, jsdom

---

## License

This project is licensed under the [MIT License](LICENSE).
