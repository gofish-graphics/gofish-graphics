// Feature extraction for the gallery atrium prototype.
//
// For every gallery-tagged story, take the standalone snippet the docs build
// makes (loadStoryExamples in apps/docs/docs/.vitepress/data/storyExamples.ts,
// which already isolates the one story plus the helpers and constants it
// calls), parse it with TypeScript, and count what it USES:
//
//   c:<name>          a GoFish (or GoTree) import used in the code, e.g. c:stack
//   ns:<Ns>.<member>  a family member, e.g. ns:Coord.polar, ns:Curve.monotone
//   m:<name>          a method call, e.g. m:label, m:transition, m:flow
//   o:<key>           an option key passed to a GoFish call, e.g. o:dir
//   v:<key>=<value>   a short string option value, e.g. v:dir=y, v:kind=nest
//   w:<word>          a word from the title and description (text channel)
//
// Run from the repo root:
//   node node_modules/.pnpm/tsx@4.21.0/node_modules/tsx/dist/cli.mjs \
//     prototypes/gallery-atrium/features.mts
// Writes prototypes/gallery-atrium/features.json (raw counts; the TF-IDF
// weighting happens in analyze.py).
import { writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
// TypeScript resolves from the docs app, which depends on it.
const ts: typeof import("typescript") = createRequire(
  join(root, "apps/docs/package.json")
)("typescript");
const mod: any = await import(
  join(root, "apps/docs/docs/.vitepress/data/storyExamples.ts")
);
const loadStoryExamples =
  mod.loadStoryExamples ?? mod.default.loadStoryExamples;
const examples = loadStoryExamples();
const halls = JSON.parse(
  readFileSync(join(root, "prototypes/gallery-halls/halls.json"), "utf8")
);

// Method names that are plain JavaScript (arrays, strings, Math, the DOM),
// not GoFish. Everything else called as `.x(...)` counts as a method feature.
const JS_METHODS = new Set(
  `map filter forEach reduce push pop shift unshift slice splice sort concat join
  includes indexOf lastIndexOf keys values entries toFixed toString floor ceil
  round max min abs sqrt cos sin tan atan2 atan acos asin exp log log10 log2 pow
  hypot sign trunc random getElementById querySelector createElement appendChild
  setAttribute addEventListener flatMap flat find findIndex findLast some every
  fill set get has add delete split replace replaceAll trim toUpperCase
  toLowerCase padStart padEnd startsWith endsWith then catch parse stringify
  from assign now getTime getFullYear getMonth getDate getDay getHours
  getUTCFullYear getUTCMonth getUTCDate toISOString localeCompare charAt
  charCodeAt fromCharCode substring substr at isArray isFinite isNaN parseInt
  parseFloat freeze fromEntries reverse sum mean median groups rollup group
  extent range ascending descending format log1p clamp min max toLocaleString
  call apply bind repeat match test exec slice getBoundingClientRect append
  remove clear next done`
    .split(/\s+/)
    .filter(Boolean)
);
// Keys whose string values are data (field names, colors, words), not
// design choices; their values are not recorded as v: features.
const DATA_KEYS = new Set(
  `by fill stroke color text key field label title id name x y w h x2 y2 r
  size value src href font fontFamily fontWeight background halo theta order
  subtitle caption format unit units tooltip ref src`
    .split(/\s+/)
    .filter(Boolean)
);
const GLOBALS = new Set(
  "Math Object Array JSON document console Date Number String window Promise Intl Set Map Symbol d3".split(
    " "
  )
);

const STOP = new Set(
  `a an the of and or in on to for with by as at from into each its it is are
  be one two three that this than then so which their them they over under
  per across same while where when how what who who's not no only but all any
  can shows show drawn draws drawing visualization chart charts uses using use
  between up down out off more most some such every his her our we you has
  have had was were been being also like just own other others along around
  through after before about there these those`
    .split(/\s+/)
    .filter(Boolean)
);

function stem(w: string) {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && w.endsWith("es") && /(ch|sh|x|ss)es$/.test(w))
    return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss"))
    return w.slice(0, -1);
  return w;
}

function features(code: string, title: string, description: string) {
  const counts: Record<string, number> = {};
  const inc = (k: string, n = 1) => (counts[k] = (counts[k] || 0) + n);
  const sf = ts.createSourceFile(
    "s.tsx",
    code,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  );
  const named = new Map<string, string>(); // local -> canonical
  const spaces = new Map<string, string>(); // local namespace -> family
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st)) continue;
    const from = (st.moduleSpecifier as ts.StringLiteral).text;
    if (!/^gofish-(graphics|gotree)/.test(from)) continue;
    const isTree = from.startsWith("gofish-gotree");
    const cl = st.importClause;
    if (!cl || !cl.namedBindings) continue;
    if (ts.isNamespaceImport(cl.namedBindings)) {
      const fam = from.split("/")[1] || cl.namedBindings.name.text;
      spaces.set(
        cl.namedBindings.name.text,
        fam[0].toUpperCase() + fam.slice(1)
      );
    } else {
      for (const el of cl.namedBindings.elements) {
        const canon = (el.propertyName || el.name).text;
        named.set(el.name.text, (isTree ? "tree." : "") + canon);
      }
    }
  }
  // Uppercase imports from the main package are family namespaces
  // (Coord, Curve, Overlap, ...); a member access on them is a strategy.
  const isFamily = (local: string) =>
    spaces.has(local) || (/^[A-Z]/.test(local) && named.has(local));
  const famName = (local: string) =>
    spaces.get(local) || named.get(local)!.replace(/^tree\./, "");

  const isGofishCall = (call: ts.CallExpression): boolean => {
    const e = call.expression;
    if (ts.isIdentifier(e)) return named.has(e.text);
    if (ts.isPropertyAccessExpression(e)) {
      if (ts.isIdentifier(e.expression) && isFamily(e.expression.text))
        return true;
      if (ts.isIdentifier(e.expression) && GLOBALS.has(e.expression.text))
        return false;
      return !JS_METHODS.has(e.name.text);
    }
    return false;
  };

  const recordOptions = (obj: ts.ObjectLiteralExpression, prefix: string) => {
    for (const p of obj.properties) {
      let key: string | undefined;
      let init: ts.Expression | undefined;
      if (ts.isPropertyAssignment(p)) {
        if (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))
          key = p.name.text;
        init = p.initializer;
      } else if (ts.isShorthandPropertyAssignment(p)) key = p.name.text;
      else if (ts.isMethodDeclaration(p) && ts.isIdentifier(p.name))
        key = p.name.text;
      if (!key) continue;
      const full = prefix ? `${prefix}.${key}` : key;
      inc("o:" + full);
      if (init && ts.isStringLiteral(init) && !DATA_KEYS.has(key)) {
        if (init.text.length <= 20 && /^[a-zA-Z][\w-]*$/.test(init.text))
          inc(`v:${key}=${init.text}`);
      }
      if (
        init &&
        ts.isObjectLiteralExpression(init) &&
        prefix.split(".").length < 2
      )
        recordOptions(init, full);
    }
  };

  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n)) return;
    if (ts.isIdentifier(n)) {
      const parent = n.parent;
      const isPropName =
        (ts.isPropertyAccessExpression(parent) && parent.name === n) ||
        (ts.isPropertyAssignment(parent) && parent.name === n);
      if (!isPropName && (named.has(n.text) || spaces.has(n.text))) {
        if (isFamily(n.text)) {
          if (ts.isPropertyAccessExpression(parent) && parent.expression === n)
            inc(`ns:${famName(n.text)}.${parent.name.text}`);
          inc("c:" + famName(n.text));
        } else inc("c:" + named.get(n.text));
      }
    }
    if (ts.isCallExpression(n)) {
      const e = n.expression;
      if (
        ts.isPropertyAccessExpression(e) &&
        !(
          ts.isIdentifier(e.expression) &&
          (isFamily(e.expression.text) || GLOBALS.has(e.expression.text))
        ) &&
        !JS_METHODS.has(e.name.text)
      )
        inc("m:" + e.name.text);
      if (isGofishCall(n))
        for (const a of n.arguments)
          if (ts.isObjectLiteralExpression(a)) recordOptions(a, "");
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);

  const words = `${title} ${description}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
  for (const w of new Set(words)) inc("w:" + w);
  return counts;
}

const byId = new Map(examples.map((e: any) => [e.id, e]));
const pieces: any[] = [];
const missing: string[] = [];
for (const p of halls.pieces) {
  const ex: any = byId.get(p.id);
  if (!ex) {
    missing.push(p.id);
    continue;
  }
  pieces.push({
    id: p.id,
    title: p.title,
    description: p.description,
    hall: p.hall,
    file: ex.storyFile,
    export: ex.exportName,
    lines: ex.code.split("\n").length,
    counts: features(ex.code, p.title, p.description),
  });
}
const df: Record<string, number> = {};
for (const p of pieces) for (const k in p.counts) df[k] = (df[k] || 0) + 1;
writeFileSync(
  join(here, "features.json"),
  JSON.stringify(
    {
      note: "Raw usage counts per work. Prefixes: c construct import, ns family member, m method call, o option key, v option value, w title/description word.",
      missing,
      features: Object.keys(df)
        .sort()
        .map((name) => ({ name, df: df[name] })),
      pieces,
    },
    null,
    0
  )
);
console.log(
  `${pieces.length} works, ${Object.keys(df).length} features, missing: ${missing.join(", ") || "none"}`
);
