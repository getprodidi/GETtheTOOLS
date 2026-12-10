# GETtheTOOLS

A local-first toolbox of **636 browser-only tools** across 12 categories for images, PDFs, spreadsheets, databases, LaTeX, diagrams, 3D meshes, e-books, geospatial tracks, OpenPGP cryptography, and everyday text or media tasks.

Every tool runs locally in your browser using plain ES modules and bundled vendor libraries. Nothing you open is uploaded and zero external network requests are made at runtime.

Live site: https://gettools.my.id

## Highlights

- **636 offline tools across 12 categories** (`655` pre-rendered static HTML routes) with automatic file-type detection via drag-and-drop on Home.
- **Black Obsidian & Black Chrome interface** with a full brushed-silver Light Mode peer, bundled `Geist` and `Geist Mono` fonts, collapsible desktop sidebar + mobile drawer, `Ctrl+K` / `Cmd+K` command palette, `?` shortcut modal, and an accessible scrolling release ticker with Pause/Play and reduced-motion support.
- **Bilingual shell (English and Bahasa Indonesia)** switchable from the top header (`EN` / `ID`) or Settings.
- **Flagship offline studios included:**
  - **LaTeX Editor** with live KaTeX preview, outline, BibTeX citations, multi-file ZIP import/export, and 917 local VoltLaTeX templates.
  - **Graphing & Matrix Calculator** for Cartesian, polar, and parametric curves, parameter sliders, numerical calculus, roots, and matrix linear algebra.
  - **Database Schema & ERD Studio** turning DBML or SQL `CREATE TABLE` into draggable ER diagrams, PostgreSQL/MySQL/SQLite DDL, and one-click handoff to SQLite Studio.
  - **SQLite Studio** (WebAssembly `sql.js`), **Excel Viewer & Converter** (`SheetJS`), and **OpenAPI / Swagger Viewer** (`js-yaml`).
  - **Markdown Slide Deck Studio** with KaTeX math, speaker notes, 5 themes, fullscreen presenter mode, and standalone HTML or PDF export.
  - **3D Model Viewer & Print Inspector** for STL, OBJ, GLB, and GLTF meshes in WebGL with dimensions, volume, surface area, and transparent PNG snapshots.
  - **EPUB E-Book Reader & Converter** (`fflate`), **GeoJSON / GPX / KML Map & Elevation Studio**, and **Mind Map, Kanban & Gantt Planner**.
  - **Offline PGP / GPG Crypto Studio** (`OpenPGP.js`), **Local OCR** (`Tesseract.js` WASM with English + Indonesian models), **ATS Resume & CV Builder**, **Mermaid Diagram Studio**, **Photo Editor**, and **Screenshot Studio**.
  - **Wave 3 Studios:** **Invoice Generator Pro** (3 templates, 140+ currencies, multi-tax/PPN/GST, payment QR, signature, saved clients/items, direct PDF), **Pas Photo & ID Print Sheet Maker**, **Bulk Certificate & Event Badge Studio**, **Subtitle & Captions Studio (SRT/VTT/LRC)**, **Fullscreen Teleprompter Studio**, **HAR Network Waterfall Analyzer**, **Shamir Secret Splitter & PNG AES Steganography**, **Image to SVG Vector Tracer**, and **CSS Bezier, Keyframes & Grid/Flex Studio**.
- **Tool chaining ("Send to tool")**, portable JSON settings backup, and offline PWA support via `manifest.webmanifest` and `sw.js`.

## Running locally

Requires Node.js (used only for the local static server, static page generator, and test suite). There are no npm runtime dependencies and no bundler step.

- **Windows:** double-click `start.bat` or run `node scripts/server.mjs`
- **macOS / Linux:** run `./start.sh` (run `chmod +x start.sh` once) or `node scripts/server.mjs`
- Open `http://127.0.0.1:8080/` (override with `PORT` and `HOST` environment variables).

## Building static pages and running tests

```sh
# Rebuild all 655 static HTML pages, sitemap.xml, and robots.txt
node scripts/build-pages.mjs

# Run all 37 unit, module syntax, static-link, and hygiene tests
node tests/run.mjs
```

On macOS/Linux (or Windows without PowerShell script restrictions), `npm run build` and `npm test` invoke the same scripts.

## Project layout

```text
manifest.webmanifest     Web app manifest with bundled SVG icon
sw.js                    Service worker for offline shell caching
scripts/server.mjs       Zero-dependency Node static dev server
scripts/build-pages.mjs  Static HTML generator for all 655 routes
tests/run.mjs            37-test suite covering pure-JS libs, catalog, and HTML links
assets/css/app.css       Unified Black Obsidian / Black Chrome stylesheet (Dark & Light)
assets/js/main.js        Browser entry point
assets/js/ui.js          Shared UI primitives and helpers
assets/js/app/           Catalog (registry.js, catalog-extra.js), i18n, render, router, shell, store
assets/js/lib/           Pure-JS DOM-free engines tested directly in Node
assets/js/tools/         ES modules for all 636 browser tools
assets/vendor/           Bundled offline libraries, fonts, WASM runtimes, and LaTeX templates
```

## Bundled libraries and visual credits

- **Bundled runtime libraries:** `pdf-lib`, `pdfjs-dist`, `fflate`, `js-yaml`, `marked`, `KaTeX`, `Mermaid`, `sql.js`, `SheetJS`, `Tesseract.js`, `qrcode-generator`, and `OpenPGP.js` (LGPL-3.0).
- **UI & icon assets:** ThinkUI *Relay* & *Forge* references (ThinkUI original licence), ThinkUI *Liquid Glass* surface material (MIT), *Tabler Icons* (MIT), and *Material Line Icons / line-md* (MIT).
- **Typography:** `Geist` and `Geist Mono` bundled locally under `assets/vendor/fonts/`.
