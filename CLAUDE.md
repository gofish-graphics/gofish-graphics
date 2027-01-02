# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Session Setup

**Run `pnpm install` at the start of every session.** This monorepo uses pnpm workspaces and git worktrees do not have `node_modules` pre-installed. Without it, pre-commit hooks (lint-staged, husky) and dev tooling will fail.

## Project Overview

GoFish Graphics is a TypeScript/SolidJS library for creating charts and visualizations. It uses a declarative API based on an Abstract Syntax Tree (AST) approach where visual elements are composed through functional transformations.

**This is a monorepo** with the following structure:

- `packages/gofish-graphics/` - Main TypeScript/SolidJS library
- `packages/gofish-ir/` - The serialized IR: schema, validator, and the construct descriptor table (`src/frontend/descriptors.ts`)
- `packages/gofish-python/` - Python bindings (published on PyPI as `gofish-graphics`)
- `packages/gofish-python-shim/` - The deprecated `gofish-python` PyPI name, which points to `gofish-graphics`
- `packages/gofish-gotree/` - GoTree, a grammar for tree visualizations, embedded in GoFish
- `apps/docs/` - VitePress documentation site
- `tests/` - Capture, visual-regression, and Python parity harness (`capture-one`, `capture-diff`, `python-stories/`)

## Development Commands

```bash
# Install dependencies
pnpm install

# Start library development server (runs on port 3000)
pnpm dev

# Build the library
pnpm build

# Preview the library build
pnpm --filter gofish-graphics serve

# Run Storybook for visual development and testing
pnpm storybook

# Start documentation site development server
pnpm docs:dev

# Build documentation
pnpm docs:build

# Preview documentation build
pnpm docs:preview
```

## Architecture

### Core Concepts

The library is built around several key architectural patterns:

1. **AST-based Rendering**: Visual elements are represented as nodes in an abstract syntax tree (`src/ast/_node.ts`)
2. **Functional Composition**: Charts are built by composing shapes, transforms, and operators
3. **Render pipeline**: `src/ast/gofish.tsx` runs a sequence of resolve passes (color scale, underlying space, axes, embedding, extent), then `layout`, then `place`, then lowers the result to a display list. The passes share one `RenderSession` per render (see Render Session below). `apps/docs/docs/internals/overview/architecture.md` explains the pipeline.

### Key Directories (Main Library)

All paths are relative to `packages/gofish-graphics/`:

- `src/ast/` - Core AST implementation and rendering engine
- `src/ast/shapes/` - Basic visual elements (rect, ellipse, petal, text, image, polygon, region, ref)
- `src/ast/graphicalOperators/` - Composition operators (stack, stackX, stackY, spread, spreadX, spreadY, layer, scatter, tile, pack, partition, group, table, arrow, enclose, position, offset, cut, the region-compositing operators in `porterDuff.tsx`; `connect` is internal)
- `src/ast/coordinateTransforms/` - Coordinate system transformations (polar, clock, wavy, geo, ternary; plus the internal identity `linear`)
- `src/ast/marks/` - Fluent chart builder (`chart(data).flow(...).mark(...)`) and the mark factories
- `src/tests/` - Example charts, visual test cases, and the `*.test.ts` unit tests
- `src/data/` - Sample datasets used in examples
- `src/templates/` - Reusable chart templates
- `stories/` - Storybook stories for visual development

### Main Entry Points (packages/gofish-graphics/)

- `src/lib.ts` - Main library exports (the API surfaces)
- `src/ast/gofish.tsx` - Core rendering engine (drives the render pipeline)
- `src/index.tsx` - Development entry point (imports and renders development examples)
- `stories/` - Storybook stories providing visual development playground

### API Surfaces

`src/lib.ts` exports these surfaces over the same core AST (see
`apps/docs/docs/internals/design-evolution/three-surfaces.md`):

- **Fluent chart builder** (recommended): `chart(data)` returns a builder with chainable methods
  - Builder methods: `.flow()`, `.mark()`, `.layer()`, `.render()`
  - Operators (used within `.flow()`): `spread()`, `stack()`, `scatter()`, `partition()`, `group()`, `tile()`, `derive()`, `filter()`, `resolve()`, `join()`
  - Data helpers (used within `derive()`): `normalize()`, `repeat()`, etc.
  - Marks (used within `.mark()`): `rect()`, `circle()`, `ellipse()`, `line()`, `ribbon()`, `text()`, `image()`, `polygon()`, `blank()`, etc.
  - Layer naming: call `.name("bars")` on a mark so another chart can read it with `chart(selectAll("bars"))`
  - Example: `chart(data).flow(spread({ by: "category", dir: "x" })).mark(rect({ h: "value" }).name("bars")).render(container, { w: 400, h: 300 })`

- **Low-level operators (combinator form)**: operators and marks applied to an explicit array of children, with no data binding
  - Functions: `layer([...])`, `stackX()`, `stackY()`, `spreadX()`, `spreadY()`, `spread()`, `stack()`, `enclose()`, `arrow()`, `position()`, `offset()`, `cut()`, `ref()`, etc.
  - Render terminal for a bare node (no `chart()` at the root): `gofish(container, options, node | () => node)`
  - Example: `layer([rect({ x: 0, y: 0, w: 90, h: 40 }), rect({ x: 30, y: 50, w: 90, h: 40 })]).render(container, {})`

- **One lowercase surface**: each operator has one lowercase name that works both inside `.flow(...)` and as a combinator over an explicit child list (`stack(opts, [a, b])`, `layer([...])`, `intersect([a, b])`). A combinator child may be a mark or an already-built node (e.g. `ref(...)`), and a `createMark` body may return a combinator's mark directly. The node-level building blocks (`Spread`, `Layer`, `TileNode`, the region-compositing node operators, …) are internal and not exported (#146). A capital letter means a class or a namespace (`GoFishRef`, `FieldExpr`, `Serialize`, …): the factory namespace `Constraint`, and the **strategy families** (#1013). An option whose value is one choice from a set of strategies has one family namespace, a module under `src/families/` bound in `lib.ts` with `export * as`: `Overlap.separate()`, `Tiling.squarify()`, `Curve.monotone()`, `Coord.polar()`, `Color.palette()`, `Animation.grow()`, `Spacing.pitch()`. The family's type is inside it (`Curve.Curve`), each family is also a subpath (`gofish-graphics/curve`), and strategies are never also top-level exports. Python mirrors this (`from . import curve as Curve`; `from gofish.curve import monotone`). The async map over a collection is the lowercase `map`.

### Render Session

Each render creates one `RenderSession` (`src/ast/_node.ts`), the state its passes share:

- `colorConfig`, `paintScales` - The render's color statement, and the color scale each data-valued paint is drawn with (the scales live on the scopes that own them)
- `tokenContext` - Nodes registered under `createName` tokens, which refs resolve against
- `keyedDomains` - Per axis and unit, the data range sized nodes map into, and whether an axis is drawn over it

Names set with `.name()` are separate from the session. They are filed at build time in a tree of `LayerContext` registries (`src/ast/marks/markResult.ts`), which `selectAll` and `ref` read.

### Coordinate Transforms

Key coordinate systems available, all in the `Coord` family (`Coord.polar()`):

- `Coord.polar` - Polar coordinate system
- `Coord.clock` - Polar preset (0° at 12 o'clock, clockwise)
- `Coord.wavy` - Wavy/curved coordinate transformations
- `Coord.geo` - Geographic coordinates through a map projection
- `Coord.ternary` - Three shares of a whole in a triangle

### Build Configuration (packages/gofish-graphics/)

- Uses Vite for bundling with SolidJS plugin
- TypeScript with strict mode enabled
- Builds ES modules only (no CommonJS)
- Entry point: `src/lib.ts`
- External dependency: `solid-js` (peer dependency)
- Build output: `dist/` directory
- Configuration: `vite.config.ts`

## Development Notes

- **Reference tier — options tables are generated**: When a public construct's options change, the change goes in `packages/gofish-ir/src/frontend/descriptors.ts` (the `doc` / `default` fields): the API reference options tables under `apps/docs/docs/{js,python}/api/` are generated from it via `::: gofish-ref`, so hand-editing a table is wrong. Update the handwritten Signature block and prose on that page only if the call shape or behavior changed. `pnpm --filter docs check-api-coverage` must pass. The constraints page's options tables are generated too (`::: gofish-ref Constraint.align`, from the `constraint` descriptor table); the rest of that page is handwritten. Builder methods, color helpers, and selection pages are fully handwritten and get updated in the same change. The docs follow Diátaxis (diataxis.fr): `get-started`/`tutorial` are tutorials, `api/howto/` are how-to guides, `api/` pages are reference, `theory/` and `internals/` are explanation. Reference pages describe and only describe: complete, factual, structured like the code, with a usage example, and they link to a how-to or explanation page instead of instructing or explaining. Any prose Claude writes must match the voice of the `handwritten: true` pages (read two first; same sentence length and vocabulary) while keeping the page's Diátaxis role: a reference page may carry more detail than the tutorial, never more explanation. For Python API changes (`packages/gofish-python/`), update the mirror page under `apps/docs/docs/python/`. The docs site has one folder per language (`js/`, `python/`) with a top-level language toggle. Do not defer this to a follow-up.
- **Handwritten tier — do not rewrite the maintainer's prose**: Pages with `handwritten: true` frontmatter (get-started, tutorial, guides, reactivity, gotree, and the API how-tos) are the maintainer's own writing. Edit their code blocks and correct outright factual errors (a renamed option, a wrong default); never rewrite, expand, or restructure their prose. If an API change makes a handwritten page's explanation wrong beyond a code-block fix, do not rewrite it: open a GitHub issue saying exactly what went stale and note it in the PR description. `pnpm --filter docs check-doc-snippets` must pass.
- **Adding a cross-language construct (operator / mark / builder method)**: invoke the `add-cross-language-construct` skill BEFORE implementing — it carries the full round-trip checklist (JS factory, one deserializer-table line, descriptor entry, generated Python wrapper, parity stories, docs, pytest gotcha). Missing a step fails late (at parity-render or CI, not at JS build).
- **Fewer, larger PRs**: Every open PR costs the maintainer a review, a CI run, and a merge-main-and-fix cycle each time another PR lands, so prefer one PR per effort over many small ones, even if its scope is larger and slightly messier. For example, a round of axis work and a round of time and binning work are two PRs, not nine. Put the steps of a multi-step change (step 2, step 3, a design note and the code it describes) as commits on one branch, not as stacked PRs. Fold review fixes, follow-up cleanups, and related bugs found along the way into the open PR, and list them in its description. Before opening a PR, check whether an open PR from the same effort exists and add to it instead. Open a separate PR only when the work is independent and should ship on its own schedule, or when the maintainer asks for one. A problem that needs its own design discussion still gets a GitHub issue, not a PR.
- **Demonstrate visual fixes**: Run `pnpm demonstrate origin/main repro.ts` with one self-contained example on both revisions (use the PR base for stacked work). See [the format and example](tests/README.md#demonstrate-a-visual-fix). Review untrusted code before running it. Include a boolean `check(el)` when possible. Read `tests/tmp/demonstrate/summary.json`, inspect both renders and warnings, and only claim a verified fix when the check failed on the base and passed locally. Use `pr.md` with the published URL of `comparison.png` in the PR description. Add a permanent regression test and run `capture-diff` separately for collateral changes. If the bug cannot be shown this way, report the alternative evidence.
- **Show visual and API changes in the PR description**: Any PR that introduces new examples or makes significant visual changes to the docs site (layout redesigns, new chart renders, styling overhauls) must include screenshots of the result in its description. When working from the CLI (where the GitHub image uploader isn't available), commit the PNGs to the shared orphan `pr-assets` branch under a `pr-<number>/` folder (`git fetch origin pr-assets` and add on top — do not force-push or rewrite its history) and embed them via `raw.githubusercontent.com/<org>/<repo>/pr-assets/pr-<number>/<file>.png` URLs. The branch is never merged and is append-only: deleting or rewriting it would break the images in old PR descriptions. When the PR adds new examples, put each example's spec (the chart code from its story, or the proposed syntax that draws it) immediately under its screenshot in a fenced ` ```js ` / ` ```python ` block, so GitHub highlights it and a reviewer need not dig through the diff. Every screenshot gets its own code block directly beneath it: never stack several screenshots before their code, and never move the code into a separate table or section. For several examples, use a heading per example with its screenshot followed immediately by its code. The same goes for a user-facing API change, visual or not: when a PR adds, renames, removes or changes the behavior of a public option, operator, mark or builder method, its description shows the new call in a fenced block next to the old one (or alone if it is new), with a short example a user would write, plus its render when there is one, so a reviewer sees the API change without reading the diff. Every PR that edits the code of an existing story, Python story port, or docs example also has a "Story changes" section. It lists each one with its old and new code in a fenced block, why it had to change, and whether its render changed. New stories are listed separately, and the section says so when no other story changed. Find them with `git diff --stat origin/main...HEAD -- packages/gofish-graphics/stories tests/python-stories apps/docs`. An edit to an existing story is evidence that a user's code must change, so it is never left for a reviewer to find in the diff.
- **Checks and generated files**: `pnpm typecheck`, `pnpm lint` (`lint:fix`), and `pnpm format` (`format:check`) run from the root. `gofish-ir` must be built (`pnpm --filter gofish-ir build`) before typecheck and `check-api-coverage`. After changing a descriptor's channels, run `pnpm --filter gofish-graphics gen` to regenerate `src/ast/markChannels.generated.ts`. After changing the IR schema, run `pnpm --filter docs sync-ir-schema`; CI runs `check-ir-schema`.
- **Iterating on examples with Claude**: `pnpm capture-one "<title/story>"` renders a single
  Storybook story headlessly to `tests/tmp/iterate/<path>.png` (+ normalized DOM) so Claude can
  look at the output and fix mistakes in a feedback loop instead of editing blind. Run with no
  argument to list stories. The `/iterate-example` skill (`.claude/skills/iterate-example/`) drives
  this render → review → fix loop. Requires `dist/` to exist once
  (`pnpm --filter gofish-graphics build`); source edits are picked up live without rebuilding.
- **Tag gallery-worthy stories**: When authoring a Storybook story that is a real
  visualization (visually compelling, exemplary use of the library — charts and showpiece
  diagrams/sims alike), annotate it at the story level with `tags: ["gallery"]` and
  `parameters: { gallery: { title, description } }`, where `description` is one
  human-quality sentence about what the visualization shows. Test-like stories
  (alignment checks, constraint permutations, regression repros) and mechanical
  permutations of an already-tagged chart get no tag. Tagging a story is all it
  takes to publish it: the docs build scans the annotation and auto-generates a docs
  example page (with the code extracted from the story), a gallery entry, and a
  live-editor playground — no hand-maintained registry. The `<id>` everything keys
  off is the kebab-case of `gallery.title`, so titles must be unique, and the docs
  build fails on any `::: gofish example:<id>` reference to an unknown id.
- **Local regression signal for layout changes**: `pnpm capture-diff <base-ref> [filter]`
  renders every story's normalized DOM and its `[gofish:layout]` warnings and console errors at
  HEAD and at `<base-ref>` (checked out in a throwaway worktree) and diffs them per story (a
  warnings-only change counts as a change) — a baseline-free, platform-stable "did my change move
  anything I didn't intend?" check for an inner loop. Unlike the CI visual baselines, it works
  on Mac (it diffs normalized geometry, not pixels, so no text-metric drift) and needs no
  curation. Pass a substring to scope to one story or a group (`pnpm capture-diff main bar`).
  Exits non-zero when anything moved; report at `tests/tmp/capture-diff/report.html`. To hover or
  animate a moved story on both sides, serve the report with `pnpm capture-diff:serve` and press
  its Run live button; the CI review site has the same as its Live view (`tests/README.md`).
- **Testing**: `src/tests/` holds visual chart examples and the `*.test.ts` unit tests. `pnpm test` builds the library and runs every one of them; a new `*.test.ts` file needs no registration. To run some of them, pass files or a quoted glob relative to `packages/gofish-graphics/`: `pnpm test:only src/tests/time.test.ts`, `pnpm test:only "src/tests/coord*"`. `test:only` skips the build, so for a file that imports `../../dist`, use `pnpm test` with the same arguments after a source change. A glob that matches nothing still exits 0, so check that the `tests` count is not 0
- **Key Dependencies**:
  - SolidJS for reactive rendering and JSX
  - D3-array for domain calculations and scales
  - Lodash for utility functions (groupBy, sumBy, orderBy, meanBy)
  - Culori for color manipulation
  - Perfect-arrows for arrow rendering
  - Bubblesets-js for enclosure rendering

## Internal Architecture Wiki

Architecture and design documentation lives in `apps/docs/docs/internals/` — narrative
essays explaining how the library works (the layout pipeline, the coordinate system,
the type-level machinery, the Python bridge, the design philosophy). They are published
on the docs site under `/internals/`. Start at `apps/docs/docs/internals/index.md`,
which documents the authoring conventions.

**Keeping it in sync is mandatory.** Each essay's frontmatter has a `covers:` list of
the source files it documents. That list is projected into a managed `@wiki` comment at
the top of every covered source file. Therefore:

- When you edit a source file that has a `// <gofish-wiki>` / `@wiki` comment block at
  the top, **update the essay it names in the same change** — the essay and the code are
  reviewed together. This is the only thing that keeps the wiki trustworthy.
- When you add or change an essay's `covers:` list, run
  `pnpm --filter docs sync-backlinks` to regenerate the `@wiki` comments, and commit the
  result. CI runs `pnpm --filter docs check-backlinks` and fails if they have drifted.
- Never hand-edit a `// <gofish-wiki>` block — it is generated.

## Additional Resources

- **Package-specific CLAUDE.md files**:
  - `apps/docs/CLAUDE.md` - Documentation site specific guidance
