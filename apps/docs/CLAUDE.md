# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Documentation Site

- **Development server**: `pnpm docs:dev` - Starts VitePress dev server with hot reload
- **Build documentation**: `pnpm docs:build` - Builds static documentation site
- **Preview build**: `pnpm docs:preview` - Serves built documentation for testing
- **Static story pictures**: `pnpm docs:images` - Renders the example gallery's
  thumbnails + OG cards (`docs/public/gallery/`) and the pictures of `::: gofish … image`
  containers (`docs/public/previews/`) headlessly. `docs:build` runs it first; `docs:dev`
  does not, so run it once for local dev if you want those pictures (without it the
  gallery wall is empty and each `image` shows its alt text). Needs the gofish-graphics
  `dist/` (`pnpm --filter gofish-graphics build`) and Playwright's Chromium.

### Dependencies

- **Install**: `pnpm install` - Installs all dependencies

## Project Architecture

This is a documentation site for the GoFish Graphics library built with VitePress. The project combines interactive documentation with live code examples.

### Core Components

#### Documentation System

- **VitePress**: Static site generator with Vue 3 support
- **Custom markdown plugins**:
  - `gofish` containers for embedding live code examples
  - `gofish-live` containers for Sandpack-powered interactive editors
- **Example system**: Examples are **gallery-tagged Storybook stories**, scanned at
  build time by `docs/.vitepress/data/storyExamples.ts` (exposed via the
  `storyExamples.data.js` loader). There is no hand-maintained registry — the set of
  valid `example:<id>` ids is exactly the gallery story ids (`pnpm check-story-examples`).
  Per-example pages are **generated**, one per language, from this same id set:
  `js/examples/[id].paths.ts` (JS snippet) and `python/examples/[id].paths.ts`
  (Python parity port, via `docs/.vitepress/data/pythonExamples.ts` — see below).
  API pages (`js/api/**`, `python/api/**`) stay hand-written fenced code, unrelated
  to this generator.

#### Interactive Code Execution

- **GoFishVue.vue** (`components/GoFishVue.vue`): Vue component that executes GoFish code in a sandboxed environment using `new Function()`. Provides access to lodash, datasets, and the full GoFish API. Used by the inline fenced-code `::: gofish` mode and by `internal-*` wiki diagrams.
- **GoFishImage.vue** (`components/GoFishImage.vue`): the static counterpart of `GoFishExample`, for `::: gofish … image` containers: an `<img>` of the story's build-time PNG, its URL bound at runtime through `withBase` (a static `<img src="/…">` in markdown would compile to a build-time import and break the page when the PNG is missing).
- **GoFishExample.vue** (`components/GoFishExample.vue`): client-only renderer that executes the **real Storybook story module** (SolidJS) for a gallery example. Targeted by `id` (gallery story id) or `storyId` (any story's harness id). Story `.stories.tsx` are compiled by `vite-plugin-solid` (scoped to the gofish-graphics package in `config.mts`; vue-jsx is excluded from that package so the two JSX compilers don't collide).
- **GoFishLive.tsx** (`components/GoFishLive.tsx`): Sandpack-based live code editor component for interactive examples
- **Markdown integration**: Custom markdown-it plugin (`docs/.vitepress/markdown-it-gofish.ts`) processes `::: gofish` containers
- **Registration**: these components (and the cheat sheets, embeds and tutorial cards) are registered globally in `.vitepress/theme/index.ts` as async components, so each is its own chunk that only the pages using it download. Do not import one statically into the theme: the theme chunk loads on every page, and these pull in the library, the sample datasets and the gallery data loader (tens of MB).

#### Data Management

- **Dataset modules**: Located in `components/data/` - TypeScript modules exporting chart datasets (titanic, penguins, streamgraph data, etc.)
- **Example data layer**: `docs/.vitepress/data/storyExamples.ts` scans gallery-tagged stories and synthesizes a standalone snippet (+ dataset) for each. The dataset comes in two forms: `datasetCode` is the whole module and goes only to the Sandpack playground, which has to run the example; `datasetPreview` cuts every array to its first `PREVIEW_ROWS` rows and is what every page shows. Inlining whole datasets is what pushed the docs build out of memory. Only `internal-*` wiki diagrams (`.vitepress/examples/internal-*.ts`) are loaded directly by the markdown plugin.
- **Python example data layer**: `docs/.vitepress/data/pythonExamples.ts` resolves each gallery example's matching `tests/python-stories/**/test_*.py` parity port (via `mapJsToPython`, imported from `tests/scripts/path-mapping.ts`, so the docs and the parity checks share one title→path convention) and synthesizes a standalone Python snippet (+ `dataset.py`) from the `story_*` function's body. Examples with no port yet get `pythonCode: null` (the page still renders, with a "not ported" note and a link to the JS version); a port whose shape the transform can't standalone-ify falls back to showing the function verbatim. `tests/.python-sync-exempt` entries mark `renderDiverges` (the port intentionally uses a different algorithm — the live render is always the JS engine, since JS/Python serialize to the same IR).

### Key Architecture Patterns

#### Live Code Rendering

The documentation uses two approaches for interactive examples:

1. **Inline execution**: `GoFishVue` component executes code in the browser when the page mounts
2. **Client-side sandbox**: `GoFishLive` provides editable code playgrounds via Sandpack

#### Example Code Reuse

Examples come from gallery-tagged Storybook stories. Embed one by its gallery id
(the kebab-case of the story's `gallery.title`):

```markdown
::: gofish example:bar-chart
:::
```

The `::: gofish` container has four modes:

- `example:<id>` — gallery story example. Renders the chart via `GoFishExample`
  plus a code fence of the synthesized snippet (and the dataset in a `<details>`
  when the story uses one). **An unknown `<id>` is a build-time error.** Add `hidden` to render the
  chart only (used by Python pages, which show hand-written `python` separately).
- `example:internal-<id>` — wiki diagram. `GoFishVue` executes the code from
  `.vitepress/examples/internal-<id>.ts` (any such file is embeddable, no
  registration). `hidden` suppresses the code fence.
- `story:<storyId>` — render-only embed of **any** story (even untagged ones) by
  its harness story id (kebab of `meta.title--ExportName`). No code fence.
- inline fenced-code — a `::: gofish` wrapping a ` ```ts ` block runs that code
  via `GoFishVue`. `hidden` renders the chart only (no visible code).

Two flags go after the mode, and each does one thing:

- `hidden` — no code fence (nor dataset, nor CodePen link).
- `image` — the chart is a static PNG of the story instead of the live story
  (`GoFishImage`, alt text = the story's title). Only the two story modes take it
  (`example:<id>`, `story:<storyId>`); on any other mode it is a build error, as is an
  unknown story id. It changes nothing else, so a picture with no code is
  `image hidden`. The PNG is `docs/public/previews/<storyId>.png` (an `example:<id>` is
  keyed by its story id), cropped to the drawing, captured by `pnpm docs:images`
  (`tests/scripts/capture-docs-images.ts`). That script finds the pictures to take by
  reading the docs markdown through this same plugin (`findImageStoryIds()` in
  `markdown-it-gofish.ts`), so adding `image` to a container is all it takes. Use it
  where a page shows many previews that need no interaction, like the tutorials index
  cards. The home page's picture cards (its floating hero cards, phone collage and
  spectrum row) are gallery examples, pictured the same way at `docs/public/previews/examples/<id>.png`
  (keyed by gallery id, captured in the same render as the gallery thumbnail) and shown
  through `GoFishImage`; their one list is
  `.vitepress/theme/components/landing/landingCards.ts`, which the page renders and
  the capture script imports.

#### Coordinate System Integration

The GoFish library supports several coordinate systems (`Coord.polar`, `Coord.clock`, `Coord.wavy`, `Coord.geo`) through the `coord` option of `chart()`: `chart(data, { coord: Coord.polar() })`.

#### API reference options tables come from the descriptor table

An API reference page does **not** hand-write its options table. It writes

```markdown
## Parameters

::: gofish-ref rect
:::
```

and the `gofish-ref` container (`docs/.vitepress/markdown-it-gofish-ref.ts`)
generates the `Option | Type | Default | Description` table from the construct
descriptor table in `packages/gofish-ir/src/frontend/descriptors.ts` — the same
single source the generated Python factory layer
(`packages/gofish-python/gofish/_generated.py`) comes from.

- **An option's description lives in the descriptor's `doc` string, and its
  default in `default`.** Fixing or adding a description means editing
  `descriptors.ts` and re-running `pnpm --filter gofish-python gen` (the
  docstrings of the generated Python factories change too). Never re-add a
  hand-written options table to a page; prose _around_ the block (semantics,
  examples, notes) stays hand-written as usual.
- The name is the factory name, which is the wire `type`. Several names in
  one block render one titled subsection each
  (`::: gofish-ref intersect exclude subtract atop`). An unknown name
  throws and fails the build. A name may also be an object option type in
  `OPTION_TYPES` (`descriptors.ts`): `::: gofish-ref ChartOptions` renders the
  chart-level options. A constraint is named as it is called,
  `Constraint.<type>` (`::: gofish-ref Constraint.align`), since `position`
  is both a combinator mark and a constraint. `check-api-coverage` requires an option type used on
  one language's page to appear on the other's too.
- JS pages get the JS field names and a TS-ish type; Python pages get the snake_case
  kwarg names (`pyKwarg` in `descriptors.ts`) and a Python type. The language comes from the page's path.
- Fields a construct picks up from a shared group (`boxDims`, `paint`) render as
  their own open subsection ("Box dimensions", "Paint"), below the table of the
  construct's own fields.
- `pnpm check-api-coverage` (`scripts/check-api-coverage.mjs`) asserts that every
  descriptor construct has a `gofish-ref` block under both `docs/js/api/` and
  `docs/python/api/`, and that every name used is a real construct. It reads the
  built table, so `pnpm --filter gofish-ir build` runs first in CI. Constructs
  with no user-facing factory (`mark-fn`) are allowlisted in the script.
- A descriptor field marked `wireOnly: true` (a Python bridge handle, such as
  `derive`'s `lambdaId`) is on the wire but is not an option a
  user passes, so the generated table leaves it out. A positional argument the
  descriptor does not model (`derive`'s `fn`) is described in prose above the
  block.
- The **Marks / Operators / Coordinates** sidebar subgroups are generated from
  the files in `docs/<lang>/api/{marks,operators,coords}/`
  (`collectApiSidebarGroup` in `config.mts`): a page's label is its frontmatter
  `title` or its H1, and pages sort by frontmatter `order` then alphabetically.
  Adding a page is enough to list it; set `order` to place it. Core / Color /
  Constraints / Selection stay hand-listed.

#### Dual-Language Docs (JavaScript + Python)

The site documents both the JavaScript and Python APIs, one folder per language:

- `docs/js/` - JavaScript documentation
- `docs/python/` - Python documentation
- `docs/index.md` - shared landing page at `/`

A `LanguageToggle.vue` component (`.vitepress/theme/components/`) lets readers
switch languages; it is injected via the `nav-bar-content-after` and
`sidebar-nav-before` theme slots. It navigates to the mirrored page in the other
language, falling back to that language's `get-started` page. The route manifest
it consults is collected at build time by `collectDocRoutes()` in `config.mts`
and exposed via `themeConfig.docRoutes`.

The `sidebar` in `config.mts` has one entry per language (`/js/`, `/python/`).
When editing the docs, keep the two language trees structurally parallel.

**Python chart previews:** Python and JavaScript serialize to the same
intermediate representation, so a chart renders identically regardless of
language. Hand-written **API pages** (`python/api/**`) show Python code in a
`python` fence, then render the chart with the existing JS engine via `:::
gofish example:<id> hidden` — which renders the gallery example without
showing its JS code. **Per-example pages** (`python/examples/<id>`) are
generated instead (see "Example data layer" above): the fence comes from the
gallery example's Python parity port, not a hand-written snippet.

#### Internal Architecture Wiki (`docs/internals/`)

`docs/internals/` is a third top-level docs area (beside `js/` and `python/`) holding
narrative architecture essays for contributors. It is **not** under the JS/Python
language toggle (`LanguageToggle.vue` hides itself on `/internals/` routes). See
`docs/internals/index.md` for the full authoring conventions.

- The `/internals/` sidebar is generated at build time by `collectInternalsSidebar()`
  in `config.mts` from each essay's `section` / `order` / `title` frontmatter.
- Each essay declares `covers:` (the source files it documents). `EssayMeta.vue`
  renders those as a "Source files" box (and the draft/speculative status banner); `scripts/sync-backlinks.mjs` projects them
  into managed `@wiki` comments in the source files. Run `pnpm sync-backlinks` after
  editing `covers:`; CI runs `pnpm check-backlinks`.
- Code samples use ` ```ts twoslash ` fences for compiler-checked type-on-hover.
- Every diagram is a GoFish figure embedded via `::: gofish example:internal-<id>`
  (any `.vitepress/examples/internal-*.ts` file is auto-registered) — charts and
  box-and-arrow diagrams alike. There is no Mermaid dependency; if GoFish can draw it,
  GoFish draws it.
- `docs/internals/api/` is generated by TypeDoc (`pnpm docs:types`, run automatically
  by `docs:build` / `docs:dev`) and is gitignored.

## File Structure

### Documentation (`docs/`)

- `js/` - JavaScript docs: `js/examples/`, `js/api/`, `js/guides/`, `js/theory/`
- `python/` - Python docs: `python/api/`, `python/examples/`
- `internals/` - internal architecture wiki (`internals/api/` is generated, gitignored)
- `index.md` - shared home page
- `.vitepress/config.mts` - VitePress configuration (per-language + internals sidebars)
- `.vitepress/theme/` - Custom theme components (incl. `LanguageToggle.vue`, `EssayMeta.vue`)
- `.vitepress/examples/` - `.ts` source for `internal-*.ts` wiki diagrams (the only live examples still sourced from files; chart examples come from stories)
- `.vitepress/data/` - build-time data loaders (`storyExamples.ts` + `storyExamples.data.js` for gallery examples, `pythonExamples.ts` for the Python parity ports of those same examples)

### Scripts (`scripts/`)

- `sync-backlinks.mjs` - projects internals essays' `covers:` into `@wiki` comments
  (`pnpm sync-backlinks` / `pnpm check-backlinks`)
- `sync-ir-schema.mjs` - regenerates `docs/internals/frontend/schema-json.md` from the built IR
  JSON Schema (`pnpm sync-ir-schema`; CI runs `pnpm check-ir-schema`)

### Components (`components/`)

- Vue components for rendering live examples
- `data/` - Chart datasets used in examples
- Cheat sheets, comparison embeds and the example playground (the gallery and landing
  components live in `docs/.vitepress/theme/components/`)

### Dependencies

- **Core**: `gofish-graphics` - The graphics library being documented
- **Documentation**: `vitepress`, `vitepress-plugin-sandpack`
- **Data processing**: `lodash`, `fast-kde`
