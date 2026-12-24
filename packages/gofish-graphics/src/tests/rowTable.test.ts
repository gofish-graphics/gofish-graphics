/**
 * Columns behind lists of rows (`ast/rowTable.ts`): a chart draws the same
 * picture whether its data is read a column at a time, row by row, or out of
 * an Arrow table, and every callback is handed ordinary rows.
 *
 * A list of class instances has no table behind it (`scanRows`), so it is
 * read row by row: the reference each chart here is compared with.
 *
 * Run: `pnpm build && tsx src/tests/rowTable.test.ts` (wired as
 * `pnpm test:row-table`). Rendering imports from `dist`, as the other
 * rendering tests do.
 */

import * as Arrow from "apache-arrow";
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import {
  copyOf,
  distinctOf,
  firstOf,
  groupCodes,
  isColumn,
  joined,
  readAsTable,
  readerOf,
  rowIdsOf,
  rowOf,
  Split,
  subset,
  columnTableOf,
  valuesOf,
  viewOf,
} from "../ast/rowTable";
import { readArrow } from "../ast/arrow";
import {
  applySchema,
  copyColumnTypes,
  getColumnTypes,
  setColumnTypes,
  typed as srcTyped,
  Unit as SrcUnit,
} from "../ast/schema";
import { CHANNEL_INFER, inferOver, resolveColumn } from "../ast/channels";
import { groupCellOf as srcGroupCell } from "../ast/groupCell";
import { splitEntries } from "../ast/datumProjection";
import { evalGroup, getFieldOps } from "../ast/fieldExpr";
import {
  Binning as SrcBinning,
  chunk as srcChunk,
  datum as srcDatum,
  literal as srcLiteral,
  Domain as SrcDomain,
  Trait as SrcTrait,
  field as srcField,
  struct as srcStruct,
} from "../lib";
import type { chart as chartType } from "../ast/marks/chartBuilder";

const {
  chart,
  spread,
  stack,
  scatter,
  group,
  table,
  partition,
  derive,
  filter,
  rect,
  circle,
  ribbon,
  line,
  region,
  field,
  struct,
  selectAll,
  typed,
  Unit,
  Binning,
  Calendar,
  Serialize,
} = GoFish as any;

declare const process: { exit(code: number): never };

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
const same = (name: string, a: unknown, b: unknown): void =>
  check(
    name,
    text(a) === text(b),
    `${text(a).slice(0, 300)}\n  vs ${text(b).slice(0, 300)}`
  );
/** Check that `change` throws an error whose message has `message` in it. */
function throws(name: string, change: () => unknown, message: string): void {
  let got = "no error";
  try {
    change();
  } catch (e) {
    got = (e as Error).message;
  }
  check(name, got.includes(message), got);
}
/** JSON that tells NaN, undefined and -0 apart. */
const text = (v: unknown): string =>
  JSON.stringify(v, (_, x) =>
    x === undefined
      ? "<undefined>"
      : Number.isNaN(x)
        ? "<NaN>"
        : Object.is(x, -0)
          ? "<-0>"
          : ArrayBuffer.isView(x)
            ? Array.from(x as unknown as ArrayLike<unknown>)
            : x
  ) ?? "<undefined>";

type Row = Record<string, any>;

/** The ids of the rows of every group, one group after another. */
const readsOf = ({ list, at }: { list: readonly any[]; at: Uint32Array }) =>
  Array.from(at, (j) => rowOf(list)(j).id);
/** Whether a key puts rows in cells, which needs numbers in every row. */
const isBinned = (by: any): boolean =>
  by?.type === "struct" || getFieldOps(by).some((o) => o.op === "bin");

/** What a chart draws, or the error it throws. */
async function drawn(builder: () => any): Promise<string> {
  try {
    const { items } = await builder().toDisplayList({ w: 400, h: 300 });
    // A node's id is its number in this process.
    return JSON.stringify(items, (k, v) => (k === "id" ? undefined : v));
  } catch (e) {
    return `error: ${(e as Error).message}`;
  }
}

/** `rows` as a list with no table behind it. */
class Plain {}
const plain = (rows: readonly Row[]): any[] =>
  rows.map((r) => Object.assign(new Plain(), r));

const N = 400;
let seed = 11;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const lakes = ["Erie", "Huron", "Ontario"];
const species = ["Bass", "Perch", "Trout", "Pike"];
const rows: Row[] = Array.from({ length: N }, (_, i) => ({
  lake: lakes[Math.floor(random() * 3)],
  species: species[Math.floor(random() * 4)],
  // Amounts whose sum depends on the order they are added in.
  count: 0.1 + random() * 30,
  n: Math.floor(random() * 5),
  // Nothing between 40 and 60, so some cells are empty.
  x: random() < 0.5 ? random() * 40 : 60 + random() * 40,
  y: random() * 100,
  gap: i % 7 === 0 ? null : random() * 10,
  note: i % 5 === 0 ? null : species[i % 4],
}));

/** An Arrow table of `rows`' columns, through the bytes a file would hold. */
function arrow(
  data: readonly Row[],
  types: Record<string, Arrow.DataType> = {}
): Arrow.Table {
  const columns: Record<string, Arrow.Vector> = {};
  for (const name of Object.keys(data[0])) {
    const values = data.map((r) => r[name]);
    const type =
      types[name] ??
      (values.some((v) => typeof v === "string")
        ? new Arrow.Utf8()
        : new Arrow.Float64());
    columns[name] = Arrow.vectorFromArray(values, type);
  }
  return Arrow.tableFromIPC(Arrow.tableToIPC(new Arrow.Table(columns)));
}

const charts: Record<string, (d: any) => any> = {
  "stacked bars": (d) =>
    chart(d)
      .flow(
        spread({ by: "lake", dir: "x" }),
        stack({ by: "species", dir: "y" })
      )
      .mark(rect({ h: "count", fill: "species" })),
  "a histogram with empty cells": (d) =>
    chart(d)
      .flow(partition({ by: field("x").bin(Binning.step(5)), dir: "x" }))
      .mark(rect({ h: field("x").count() })),
  "a heatmap": (d) =>
    chart(d)
      .flow(
        partition({
          by: {
            x: field("x").bin(Binning.step(10)),
            y: field("y").bin(Binning.step(10)),
          },
        })
      )
      .mark(region({ fill: field("count").mean() })),
  "polygon cells": (d) =>
    chart(d)
      .flow(
        partition({
          by: struct({ x: "x", y: "y" }).bin(Binning.hex({ radius: 20 })),
        })
      )
      .mark(region({ fill: field("x").count() })),
  "a sort by a sum": (d) =>
    chart(d)
      .flow(spread({ by: field("lake").sort("count", "desc"), dir: "x" }))
      .mark(rect({ h: "count" })),
  "a mean over missing values": (d) =>
    chart(d)
      .flow(spread({ by: "lake", dir: "x" }))
      .mark(rect({ h: field("gap").mean(), fill: "lake" })),
  "a median and a distinct count": (d) =>
    chart(d)
      .flow(spread({ by: "lake", dir: "x" }))
      .mark(rect({ h: field("gap").median(), w: field("note").distinct() })),
  "a missing key dropped": (d) =>
    chart(d)
      .flow(spread({ by: field("note").dropNulls(), dir: "x" }))
      .mark(rect({ h: "count" })),
  "a missing key kept": (d) =>
    chart(d)
      .flow(spread({ by: "note", dir: "x" }))
      .mark(rect({ h: "count" })),
  "a number key": (d) =>
    chart(d)
      .flow(spread({ by: "n", dir: "x" }))
      .mark(rect({ h: "count" })),
  "a function key and functions": (d) =>
    chart(d)
      .flow(spread({ by: (r: Row) => r.lake[0], dir: "x" }))
      .mark(
        rect({ h: (r: Row) => r.count * 2, fill: "lake" }).label(
          (rs: Row[]) => `${rs.length}`
        )
      ),
  "a filter by a row and its place": (d) =>
    chart(d)
      .flow(
        filter(
          ((r: Row, i: number, all: Row[]) =>
            i % 3 > 0 && all.length === N && r.y > 20) as any
        ),
        spread({ by: (r: Row) => r.lake, dir: "x" }),
        stack({ by: (r: Row) => r.species, dir: "y" })
      )
      .mark(rect({ h: "count", fill: (r: Row) => r.species })),
  "a line through the rows": (d) =>
    chart(d)
      .flow(group({ by: (r: Row) => r.lake }))
      .mark(line({ x: "x", y: "y", stroke: "lake" })),
  "a function per bar": (d) =>
    chart(d)
      .flow(spread({ by: "lake", dir: "x", size: (r: Row) => r.n }))
      .mark(rect({ h: (r: Row) => r.gap ?? 0 })),
  "a table of cells": (d) =>
    chart(d)
      .flow(table({ by: { x: "lake", y: (r: Row) => r.species } }))
      .mark(rect({ fill: field("count").mean() })),
  "a filter and a derive": (d) =>
    chart(d)
      .flow(
        filter(field("x").between(10, 70)),
        filter((r: Row) => r.y > 20),
        derive((rs: Row[]) => rs.map((r) => ({ ...r, twice: r.count * 2 }))),
        spread({ by: "lake", dir: "x" })
      )
      .mark(rect({ h: "twice" })),
  "a scatter": (d) =>
    chart(d)
      .flow(scatter({ x: "x", y: "y" }))
      .mark(circle({ r: 2, fill: "count" })),
  "ribbons over a selection": (d) =>
    chart(d)
      .flow(
        spread({ by: "lake", dir: "x", spacing: 24 }),
        stack({ by: "species", dir: "y" })
      )
      .mark(rect({ h: "count", fill: "species" }).name("bars"))
      .layer(
        chart(selectAll("bars"))
          .flow(group({ by: "species" }))
          .mark(ribbon({ opacity: 0.8 }))
      ),
};

async function main() {
  console.log("Lists over a table");
  {
    const list = readAsTable(rows.slice());
    const { codes, keys } = groupCodes(list, "lake")!;
    const groups = [...Split.by(list, codes, keys).values()];
    const expected = Map.groupBy(rows, (r) => r.lake);
    same("a split's keys are in order of appearance", keys, [
      ...expected.keys(),
    ]);
    check(
      "a group holds the same row objects",
      groups.every((g, i) => g.every((r, j) => r === expected.get(keys[i])![j]))
    );
    same(
      "a group reads its column in the order of its rows",
      valuesOf(groups[1], "count"),
      groups[1].map((r) => r.count)
    );
    const inner = groupCodes(groups[2], "species")!;
    same("a group of a group reads its own keys", inner.keys, [
      ...new Set(groups[2].map((r) => r.species)),
    ]);
    same(
      "joined groups read as their rows one after another",
      valuesOf(joined(groups), "x"),
      groups.flat().map((r) => r.x)
    );
    const [a, b] = rowIdsOf([list, groups[0]]);
    check(
      "a row has one id in every list",
      a[list.indexOf(groups[0][3])] === b[3]
    );
    const [c, d] = rowIdsOf([rows, groups[0]]);
    check(
      "lists of two tables are told apart by their rows",
      c[rows.indexOf(groups[0][3])] === d[3]
    );
    check(
      "every list made here is frozen, and no row in it",
      [
        ...groups,
        copyOf(groups[0]),
        joined(groups),
        joined([rows, rows]),
      ].every((l) => Object.isFrozen(l) && !l.some((r) => Object.isFrozen(r)))
    );
  }

  console.log("Values of a column");
  {
    const data: Row[] = [
      { v: 1, k: "a", mixed: 1, o: { p: 1 }, late: undefined },
      { v: null, k: null, mixed: "1", o: null },
      { v: NaN, k: undefined, mixed: true, o: { p: 2 }, late: 5 },
      { k: true, mixed: null, o: [1] },
      { v: -0, k: "a", mixed: 1, o: 1 },
      { v: 0, k: "true", mixed: 1, o: 1 },
    ];
    const list = readAsTable(data.slice());
    for (const name of ["v", "k", "mixed", "o", "late", "none"]) {
      same(
        `${name} reads as its rows do`,
        valuesOf(list, name),
        data.map((r) => r[name])
      );
      same(
        `${name} groups as Map.groupBy does`,
        [...splitEntries(name, list)],
        [...splitEntries(name, data)]
      );
      const read = readerOf(list, name);
      same(
        `${name} reads one at a time`,
        data.map((_, j) => read(j)),
        data.map((r) => r[name])
      );
    }
    check(
      "a column of several kinds is read off the rows",
      !isColumn(list, "mixed")
    );
    check("so is one of records", !isColumn(list, "o"));
    same("the distinct values leave out the missing", distinctOf(list, "k"), [
      "a",
      true,
      "true",
    ]);
    same(
      "a first row without the column has no value",
      firstOf(list.slice(1), "late"),
      undefined
    );
    same(
      "no rows read as none",
      valuesOf(subset(list, new Uint32Array(0)), "v"),
      []
    );
  }

  console.log("Domains");
  {
    const data = [
      { a: 3, b: 1, c: "x", d: Infinity },
      { a: null, b: "2", c: "y", d: 1 },
      { a: -2, b: 3, c: "x", d: 1, e: 9 },
    ];
    const types = getColumnTypes(await applySchema(data as Row[]))!;
    same(
      "numbers have one, missing values aside",
      types.a?.HasDomain && [
        types.a.HasDomain.lo,
        types.a.HasDomain.hi,
        types.a.HasDomain.sorted(),
      ],
      [-2, 3, [-2, 3]]
    );
    same(
      "other columns have none",
      [types.b, types.c, types.d],
      [undefined, undefined, undefined]
    );
    same("a column the first row lacks has one", types.e?.HasDomain?.lo, 9);
    const day = new Date(Date.UTC(2024, 0, 2));
    const out = await applySchema([{ t: null }, { t: day }] as Row[]);
    same(
      "a Date column is epoch milliseconds",
      out.map((r) => r.t),
      [null, +day]
    );
    same("and has their domain", getColumnTypes(out)!.t!.HasDomain!.lo, +day);
  }

  console.log("Splits by a binned key");
  {
    // `gap` has missing values, and so has `hole`, at other rows.
    const data = rows.map((r, i) => ({
      ...r,
      id: i,
      hole: i % 11 === 3 ? null : r.y,
    }));
    const lists: [string, any[]][] = [
      ["plain", await applySchema(plain(data))],
      ["rows", await applySchema(data)],
      ["Arrow", await applySchema(readArrow(arrow(data) as any) as Row[])],
    ];
    const bin = (name: string, p: any) => srcField(name).bin(p);
    const keys: [string, any][] = [
      ["a step", bin("x", SrcBinning.step(5))],
      ["uneven thresholds", bin("x", SrcBinning.thresholds([1, 2, 30, 90]))],
      ["quantiles", bin("count", SrcBinning.quantiles(7))],
      ["missing values", bin("gap", SrcBinning.thresholds(6))],
      ["dropped missing values", bin("gap", SrcBinning.step(1)).dropNulls()],
      [
        "hexagons",
        srcStruct({ x: "gap", y: "hole" }).bin(
          SrcBinning.hex({ radius: { x: 2, y: 20 } })
        ),
      ],
      [
        "Voronoi cells",
        srcStruct({ x: "x", y: "hole" }).bin(
          SrcBinning.voronoi({
            seeds: [
              { x: 5, hole: 5 },
              { x: 80, hole: 40 },
              { x: 30, hole: 90 },
            ],
          })
        ),
      ],
    ];
    const groups = (split: ReadonlyMap<unknown, any[]>) =>
      [...split].map(([k, g]) => [String(k), g.map((r) => r.id)]);
    // A list with its column types, as an operator hands it on.
    const typedAs = (list: any[], from: any[]) => copyColumnTypes(list, from);
    const split = (by: any, list: any[]) =>
      groups(splitEntries(by, typedAs(copyOf(list), list)));
    // The groups of each group of a split.
    const nested = (by: any, list: any[]) =>
      [...splitEntries("lake", typedAs(copyOf(list), list)).values()].map((g) =>
        groups(splitEntries(by, typedAs(g, list)))
      );
    for (const [what, by] of keys) {
      const [expected, inner] = [
        split(by, lists[0][1]),
        nested(by, lists[0][1]),
      ];
      check(
        `${what}: rows land in more than one cell`,
        expected.filter(([, ids]) => ids.length > 0).length > 1
      );
      for (const [from, list] of lists.slice(1)) {
        same(`${what}: ${from}`, split(by, list), expected);
        same(`${what}, in a group: ${from}`, nested(by, list), inner);
      }
    }

    // Values a derive made after the columns were typed have no cell.
    const stray = data.map((r, i) =>
      i === 5 || i === 9 ? { ...r, x: 1000 + i, y: 2000 + i } : r
    );
    const errorOf = (by: any, list: any[]): string => {
      try {
        splitEntries(by, list);
        return "no error";
      } catch (e) {
        return (e as Error).message;
      }
    };
    const types = getColumnTypes(lists[1][1])!;
    const withTypesOf = (list: any[]) => setColumnTypes(list, types);
    for (const [what, by, value] of [
      ["a value", bin("x", SrcBinning.step(5)), "1005"],
      [
        "a point",
        srcStruct({ x: "x", y: "y" }).bin(SrcBinning.hex({ radius: 9 })),
        "(1005, 2005)",
      ],
    ] as const) {
      const expected = errorOf(by, withTypesOf(plain(stray)));
      check(
        `${what} outside the domain is an error that names the first one`,
        expected.includes(`${value} is outside`),
        expected
      );
      same(
        `${what} outside the domain: rows`,
        errorOf(by, withTypesOf(readAsTable(stray.slice()))),
        expected
      );
      same(
        `${what} outside the domain: Arrow`,
        errorOf(by, withTypesOf(readArrow(arrow(stray) as any) as Row[])),
        expected
      );
    }
  }

  console.log("Groups of columns");
  {
    const list = await applySchema(readArrow(arrow(rows) as any) as Row[]);
    const { codes, keys } = groupCodes(list, "lake")!;
    // A row in no group, as a missing key leaves it.
    codes[0] = -1;
    const expected = keys.map((k) =>
      rows.filter((r, i) => i > 0 && r.lake === k)
    );
    const groups = [...Split.by(list, codes, keys).values()];
    same(
      "a group's length is known before its rows are",
      groups.map((g) => g.length),
      expected.map((g) => g.length)
    );
    const inner = groupCodes(groups[1], "species")!;
    const nested = [...Split.by(groups[1], inner.codes, inner.keys).values()];
    // Reading an item of a list makes its rows: its groups keep theirs.
    const row = groups[1][0];
    same("a group reads its own rows", groups, expected);
    same(
      "so does a group of a group whose rows were made",
      nested.map((g) => valuesOf(g, "count")),
      inner.keys.map((k) =>
        expected[1].filter((r) => r.species === k).map((r) => r.count)
      )
    );
    check("a row is one object in both", nested.flat().includes(row));

    const read = (by: any, d: any[]) => {
      const r = evalGroup(by, d, undefined);
      return [r.kind, (r as any).value ?? (r as any).values];
    };
    const plains = plain(rows);
    let calls = 0;
    const twice = (v: any) => (calls++, v === null ? null : v * 2);
    const exprs: Record<string, () => any> = {
      "a count": () => srcField("gap").count(),
      "a count of a column no row has": () => srcField("none").count(),
      "a count of mapped values": () => srcField("gap").map(twice).count(),
      "a mean of mapped values": () => srcField("gap").map(twice).mean(),
      "a distinct count": () => srcField("gap").distinct(),
      "a count of shares": () => srcField("count").normalize().count(),
      "a reduce": () =>
        srcField("gap").reduce((xs: any) =>
          Array.isArray(xs) ? xs.length : -1
        ),
    };
    for (const [what, make] of Object.entries(exprs)) {
      const wanted = read(make(), plains);
      check(`${what} has a value`, wanted[1] !== undefined);
      same(`${what}: rows`, read(make(), readAsTable(rows.slice())), wanted);
      same(
        `${what}: Arrow`,
        read(make(), readArrow(arrow(rows) as any) as Row[]),
        wanted
      );
    }
    check(
      "a map before a count runs once per value",
      calls === 2 * 3 * N,
      String(calls)
    );
    same("a count of no rows", read(srcField("x").count(), []), ["value", 0]);
    const unread = readArrow(arrow(rows) as any) as Row[];
    read(srcField("gap").count(), unread);
    check("a count makes no rows", columnTableOf(unread) !== undefined);
  }

  console.log("Groups made when they are asked for");
  {
    const data = rows.map((r, i) => ({ ...r, id: i, z: i % 9 ? r.x : -0 }));
    const typing = srcTyped(data, {
      values: {
        count: SrcUnit("kg"),
        species: SrcUnit("kind", {
          domain: SrcDomain.discrete([...species].reverse()),
          traits: [SrcTrait.ordered()],
        }),
      },
    } as any) as Row[];
    const lists: [string, any[]][] = [
      ["plain", await applySchema(plain(data))],
      ["rows", await applySchema(data)],
      ["typed rows", await applySchema(typing)],
      ["Arrow", await applySchema(readArrow(arrow(data) as any) as Row[])],
      [
        "mixed rows",
        await applySchema(
          data.map((r, i) =>
            i % 4 ? r : { id: i, x: i % 8 ? "a" : r.x }
          ) as Row[]
        ),
      ],
    ];
    const step = srcField("x").bin(SrcBinning.step(5));
    const keys: [string, any][] = [
      ["no key", undefined],
      ["a chunk", srcChunk(7)],
      ["a column of text", "lake"],
      ["a column of numbers", srcField("n")],
      ["a column with missing values", "note"],
      ["a path", "a.b"],
      ["a function", (r: Row, i: number) => `${r.lake}${i % 3}`],
      ["a sort by key", srcField("n").sort(undefined, "desc")],
      ["a sort by a sum", srcField("lake").sort("count")],
      [
        "a reverse without missing values",
        srcField("note").dropNulls().reverse(),
      ],
      ["an ordered column", "species"],
      ["cells", step],
      ["cells in reverse", step.reverse()],
      [
        "hexagons",
        srcStruct({ x: "x", y: "y" }).bin(SrcBinning.hex({ radius: 9 })),
      ],
    ];
    const idsOf = (g: readonly Row[]) => g.map((r) => r.id);
    const channels: [string, string, () => any][] = [
      ...["x", "z", "gap", "count", "lake", "nowhere"].flatMap((name) =>
        ["pos", "size", "area"].map((type): [string, string, () => any] => [
          name,
          type,
          () => name,
        ])
      ),
      ["field(gap)", "pos", () => srcField("gap")],
      ["a number", "size", () => 4],
      ["an area", "area", () => 4],
      ["a datum", "pos", () => srcDatum(3)],
      ["a literal", "size", () => srcLiteral(3)],
      ["text", "color", () => "species"],
      ["numbers", "color", () => srcField("n")],
      ["missing", "color", () => "note"],
      ["no column", "color", () => "red"],
      ["field(nowhere)", "color", () => srcField("nowhere")],
      ["a literal", "color", () => srcLiteral("lake")],
    ];
    // A function, and the rows it is called with.
    const functions: [string, string, (r: Row) => any][] = [
      ["a function", "pos", (r) => r.gap],
      ["a function", "size", (r) => (r.id % 5 ? r.count : undefined)],
      ["a function to text", "size", (r) => `${r.n}`],
      ["a function", "color", (r) => (r.id % 3 ? r.lake : srcLiteral("red"))],
      [
        "a function that throws",
        "pos",
        (r) => {
          if (r.id === 77) throw new Error("no");
          return r.x;
        },
      ],
    ];
    const attempt = (f: () => unknown): string => {
      try {
        return text(f());
      } catch (e) {
        return (e as Error).message;
      }
    };
    for (const [from, list] of lists)
      for (const [what, by] of keys) {
        if (from === "mixed rows" && isBinned(by)) continue;
        const name = `${what}, ${from}`;
        const tag = (split: any) =>
          split.tagged((g: any[]) => void copyColumnTypes(g, list));
        const split = tag(splitEntries(by, list));
        // Every list made at once, in order.
        const eager = [...tag(splitEntries(by, list))];
        const order = eager.map((_, g) => g).reverse();
        const lazy = order.map((g) => split.at(g)).reverse();
        const keyOf = (k: unknown) => String(k);
        same(
          `${name}: the groups in any order`,
          [split.size, [...split.keys()].map(keyOf), lazy.map(idsOf)],
          [
            eager.length,
            eager.map(([k]) => keyOf(k)),
            eager.map(([, g]) => idsOf(g)),
          ]
        );
        check(
          `${name}: a group is one frozen list of the same rows`,
          lazy.every(
            (g, i) =>
              g === split.at(i) &&
              g === split.get(split.keyAt(i)) &&
              // An empty list of an Arrow table is never made into one.
              (g.length === 0 || (g[0], Object.isFrozen(g))) &&
              g.length === split.sizeAt(i) &&
              g.every((r: Row) => r === list[r.id]) &&
              getColumnTypes(g) === getColumnTypes(list) &&
              srcGroupCell(g)?.cell.min === srcGroupCell(eager[i][1])?.cell.min
          )
        );
        const all = split.rows();
        same(
          `${name}: the rows of every group`,
          order.map((g) =>
            Array.from(
              all.at.subarray(all.start[g], all.start[g + 1]),
              (j: any) => (rowOf(all.list) as any)(j).id
            )
          ),
          order.map((g) => idsOf(eager[g][1]))
        );
        const some = order.filter((g) => g % 2 === 0);
        const part = splitEntries(by, list).picked(some);
        same(
          `${name}: a part of the groups`,
          [
            part.rows().at.length,
            readsOf(part.rows()),
            [...part.values()].map(idsOf),
          ],
          [
            some.reduce((n, g) => n + eager[g][1].length, 0),
            some.flatMap((g) => idsOf(eager[g][1])),
            some.map((g) => idsOf(eager[g][1])),
          ]
        );

        let differ = "";
        const fresh = () => tag(splitEntries(by, list));
        for (const [channel, type, make] of channels) {
          const column = resolveColumn(list, make());
          const one = (CHANNEL_INFER as any)[type];
          const expected = attempt(() =>
            eager.map(([, g]) => one(make(), g, column, "site"))
          );
          const over = attempt(() =>
            inferOver(
              type as any,
              make(),
              fresh(),
              column,
              "site",
              false
            )?.list()
          );
          if (over !== text(undefined) && over !== expected)
            differ += `${type} ${channel}: ${over.slice(0, 200)} vs ${expected.slice(0, 200)}`;
        }
        for (const [channel, type, f] of functions)
          for (const all of [false, true]) {
            const run = (go: (f: any) => unknown): string => {
              const seen: number[] = [];
              const result = attempt(() =>
                go((...args: any[]) => {
                  seen.push(args.length === 1 ? args[0].id : NaN);
                  return f(args[0]);
                })
              );
              return `${result} ${seen}`;
            };
            const one = (CHANNEL_INFER as any)[type];
            const expected = run((f) => {
              const values: unknown[] = [];
              for (const [, g] of eager) {
                values.push(one(f, g, {}, "site"));
                if (all && values.at(-1) === undefined) break;
              }
              return values;
            });
            const over = run((f) => {
              const values = inferOver(
                type as any,
                f,
                fresh(),
                {},
                "site",
                all
              )!;
              const list = values.list();
              const end = all ? list.indexOf(undefined) : -1;
              return end < 0 ? list : list.slice(0, end + 1);
            });
            if (over !== expected)
              differ += `${type} ${channel}: ${over.slice(0, 200)} vs ${expected.slice(0, 200)}`;
          }
        check(
          `${name}: a channel over the split is each group's`,
          differ === "",
          differ
        );
      }

    const unread = splitEntries(undefined, lists[1][1]);
    let made = 0;
    unread.tagged(() => made++);
    inferOver("pos", "x", unread, {}, "site", true);
    inferOver("pos", (r: Row) => r.x, unread, {}, "site", true);
    check("a channel over a split makes no list", made === 0, String(made));
    unread.at(5);
    unread.at(5);
    check("asking for a group makes its list, once", made === 1, String(made));
    let late = 0;
    unread.tagged(() => late++);
    check("a tag is put on a list that there is", late === 1);
    throws(
      "a group cannot be changed",
      () => unread.at(5).push({}),
      "not extensible"
    );
  }

  console.log("Functions handed one row at a time");
  {
    const data = rows.map((r, i) => ({ ...r, id: i }));
    const table = () =>
      applySchema(readArrow(arrow(data) as any) as Row[]) as Promise<any[]>;
    const array = await applySchema(data);
    const groups = (split: ReadonlyMap<unknown, any[]>) =>
      [...split].map(([k, g]) => [k, g.map((r) => r.id)]);
    const keys: [string, (r: any, i: number) => any][] = [
      ["text", (r) => r.lake],
      ["a missing value", (r) => r.note],
      ["a number", (r) => Math.floor(r.gap)],
      ["undefined", (r) => (r.n === 2 ? undefined : (r.nowhere ?? r.n))],
      ["the row's place", (r, i) => `${i % 3} ${r.id}`.slice(0, 3)],
      ["what is in the row", (r) => `${"gap" in r} ${Object.keys(r)}`],
    ];
    for (const [what, by] of keys) {
      const list = await table();
      const split = splitEntries(by as any, list);
      same(
        `a key of ${what}: the groups of an array`,
        groups(new Map([...split].map(([k, g]) => [k, copyOf(g)]))),
        groups(splitEntries(by as any, array))
      );
      check(
        `a key of ${what}: the lists stay columns`,
        [list, ...split.values()].every((l) => columnTableOf(l) !== undefined)
      );
      const inner = (from: any[]) =>
        [...splitEntries("species", from).values()].map((g) =>
          groups(splitEntries(by as any, g))
        );
      same(`a key of ${what}, in a group`, inner(await table()), inner(array));
    }
    const list = await table();
    const seen: Row[] = [];
    const split = splitEntries((r: Row) => (seen.push(r), r.lake), list);
    const again: Row[] = [];
    evalGroup((r: Row) => again.push(r), [...split.values()][1], undefined);
    check(
      "a row is one object for every function",
      again.length > 1 && again.every((r) => seen[r.id] === r)
    );
    check(
      "a function channel leaves its group columns",
      columnTableOf([...split.values()][1]) !== undefined
    );
    check(
      "and in a list that is then read",
      [...split.values()][0].every((r) => seen[r.id] === r) &&
        list.every((r, i) => seen[i] === r)
    );
    check(
      "a row is a plain object with its columns in order",
      seen.every((r) => Object.getPrototypeOf(r) === Object.prototype) &&
        JSON.stringify(seen[7]) === JSON.stringify({ ...array[7] })
    );

    const failing = (d: any[]) => {
      try {
        splitEntries(((r: Row) => r.note.length) as any, d);
        return "no error";
      } catch (e) {
        return (e as Error).message;
      }
    };
    const failed = await table();
    same("a function that throws", failing(failed), failing(array));
    check(
      "leaves the list columns",
      failing(array) !== "no error" && columnTableOf(failed) !== undefined
    );

    // Records in a column are read without its rows, too.
    const nested = Arrow.vectorFromArray(
      [{ p: 1 }, null, { p: 3 }],
      new Arrow.Struct([new Arrow.Field("p", new Arrow.Float64())])
    );
    const records = readArrow(new Arrow.Table({ o: nested }) as any) as Row[];
    same("a column of records", valuesOf(records, "o"), [
      { p: 1 },
      null,
      { p: 3 },
    ]);
    check("leaves the list columns", columnTableOf(records) !== undefined);
    same(
      "a path into them",
      [...splitEntries("o.p", records).keys()],
      [1, undefined, 3]
    );
    check("so does a path", columnTableOf(records) !== undefined);
    const held = valuesOf(records, "o")[0];
    check("and a row holds the same one", records[0].o === held);

    throws(
      "a function handed one row of a table cannot change it",
      () => splitEntries(((r: Row) => ((r.count = 7), r.lake)) as any, failed),
      "Cannot assign to read only property 'count'"
    );
  }

  console.log("The same picture from rows, columns and Arrow");
  for (const [name, build] of Object.entries(charts)) {
    const expected = await drawn(() => build(plain(rows)));
    check(`${name}: draws`, !expected.startsWith("error"), expected);
    same(`${name}: rows`, await drawn(() => build(rows)), expected);
    same(
      `${name}: an Arrow table`,
      await drawn(() => build(arrow(rows))),
      expected
    );
  }
  {
    const wild = rows.map((r, i) => ({ ...r, count: i === 9 ? NaN : r.count }));
    const build = charts["stacked bars"];
    same(
      "a NaN is not a missing value",
      await drawn(() => build(wild)),
      await drawn(() => build(plain(wild)))
    );
  }

  console.log("Rows a caller changes");
  {
    const data = rows.map((r) => ({ ...r }));
    const bars = charts["stacked bars"](data);
    const before = await drawn(() => bars);
    data[0].count += 100;
    data[1].lake = data[1].lake === "Erie" ? "Huron" : "Erie";
    const after = await drawn(() => bars);
    check("a second render reads the rows again", before !== after);
    same(
      "and draws what they hold",
      after,
      await drawn(() => charts["stacked bars"](plain(data)))
    );
  }

  console.log("Rows are read-only in a function of the spec");
  {
    const changes: [string, (rs: any[]) => unknown, string][] = [
      ["sort", (rs) => rs.sort((a, b) => a.count - b.count), "read only"],
      ["add to", (rs) => rs.push({ lake: "Erie" }), "not extensible"],
      ["cut", (rs) => (rs.length = 1), "length"],
      ["replace a row of", (rs) => (rs[0] = { ...rs[0] }), "read only"],
    ];
    const specs: Record<string, (d: any, fn: (rs: any[]) => any) => any> = {
      "a derive": (d, fn) =>
        chart(d)
          .flow(derive((rs: any[]) => (fn(rs), rs)))
          .mark(rect({ h: "count" })),
      "a derive in a group": (d, fn) =>
        chart(d)
          .flow(
            spread({ by: "lake", dir: "x" }),
            derive((rs: any[]) => (fn(rs), rs))
          )
          .mark(rect({ h: "count" })),
      "a mark function": (d, fn) =>
        chart(d)
          .flow(spread({ by: "lake", dir: "x" }))
          .mark((rs: any[]) => (fn(rs), rect({ h: "count" })(rs))),
      "a label function": (d, fn) =>
        chart(d)
          .flow(spread({ by: "lake", dir: "x" }))
          .mark(rect({ h: "count" }).label((rs: any[]) => (fn(rs), ""))),
    };
    for (const [where, spec] of Object.entries(specs))
      for (const [what, data] of [
        ["rows", rows],
        ["a table", arrow(rows)],
      ] as const) {
        for (const [how, change, message] of changes) {
          const got = await drawn(() => spec(data, change));
          check(
            `${where} cannot ${how} its list (${what})`,
            got.startsWith("error") && got.includes(message),
            got.slice(0, 200)
          );
        }
        same(
          `${where} may change a copy (${what})`,
          await drawn(() =>
            spec(data, (rs) => {
              const copy = rs.map((r) => ({ ...r, count: 0 }));
              copy.sort((a, b) => a.n - b.n).push(copy[0]);
            })
          ),
          await drawn(() => spec(data, () => {}))
        );
      }
    for (const [where, spec] of Object.entries(specs)) {
      const got = await drawn(() =>
        spec(arrow(rows), (rs) => (rs[0].count = 7))
      );
      check(
        `${where} cannot write a field of a table's row`,
        got.includes("Cannot assign to read only property 'count'"),
        got.slice(0, 200)
      );
    }
  }

  console.log("The author's own rows and arrays are not frozen");
  {
    const data = rows.map((r) => ({ ...r }));
    let returned: Row[] = [];
    let chunks: Row[][] = [];
    let handed: Row[][] = [];
    const picture = await drawn(() =>
      chart(data)
        .flow(
          derive((rs: Row[]) => (returned = rs.map((r) => ({ ...r })))),
          derive((rs: Row[]) => (chunks = [rs.slice(0, 5), rs.slice(5)])),
          spread({ dir: "x" })
        )
        .mark((d: Row[][]) => {
          handed.push(d[0]);
          return rect({ w: 5, h: d[0].length });
        })
    );
    check("the chart draws", !picture.startsWith("error"), picture);
    check(
      "a mark function is handed the inner array itself",
      handed.length === 2 && handed.every((c) => chunks.includes(c))
    );
    for (const [what, list] of [
      ["the data", data],
      ["an array a derive returned", returned],
      ["an inner array a derive made", chunks[0]],
      ["the list of them", chunks],
    ] as const)
      check(
        `${what}: neither the array nor its items`,
        list.length > 0 &&
          !Object.isFrozen(list) &&
          !list.some((r: any) => Object.isFrozen(r))
      );
  }

  console.log("The rows a callback is handed");
  for (const [what, data] of [
    ["rows", rows],
    ["an Arrow table", arrow(rows)],
  ] as const) {
    const lists: Row[][] = [];
    const one: Row[] = [];
    let refs: any[] = [];
    await drawn(() =>
      chart(data)
        .flow(spread({ by: "lake", dir: "x" }))
        .mark(
          rect({
            h: "count",
            fill: (r: Row) => (one.push(r), "teal"),
          })
            .label((rs: Row[]) => (lists.push(rs), ""))
            .name("bars")
        )
        .layer(
          chart(selectAll("bars"))
            .flow(derive((rs: any[]) => (refs = rs)))
            .mark(circle({ r: 1 }))
        )
    );
    const datum: Row[] = refs[0].datum;
    check(
      `${what}: a list is an array of plain records`,
      Array.isArray(datum) &&
        datum.length > 1 &&
        Object.getPrototypeOf(datum[0]) === Object.prototype
    );
    same(
      `${what}: with every column`,
      datum[0],
      rows.find((r) => r.lake === datum[0].lake)
    );
    check(
      `${what}: a row is one object wherever it is read`,
      one.length > 0 &&
        refs.some((r) => r.datum.includes(one[0])) &&
        lists.some((l) => l[0] === one[0])
    );
    if (what === "rows")
      check("rows: and it is the caller's", rows.includes(one[0]));
  }

  console.log("Arrow columns");
  {
    const midnight = Date.UTC(2024, 1, 28);
    const data = [
      {
        big: 1n,
        small: 1,
        day: new Date(midnight),
        naive: midnight,
        ny: midnight,
        k: "a",
        ok: true,
        list: [1, 2],
      },
      {
        big: null,
        small: 2,
        day: null,
        naive: null,
        ny: null,
        k: null,
        ok: null,
        list: null,
      },
      {
        big: 9n,
        small: 3,
        day: new Date(midnight),
        naive: midnight + 1500,
        ny: midnight,
        k: "a",
        ok: false,
        list: [],
      },
    ];
    const t = arrow(data, {
      big: new Arrow.Int64(),
      small: new Arrow.Int32(),
      day: new Arrow.DateDay(),
      naive: new Arrow.TimestampMillisecond(),
      ny: new Arrow.TimestampMicrosecond("America/New_York"),
      k: new Arrow.Dictionary(new Arrow.Utf8(), new Arrow.Int32()),
      ok: new Arrow.Bool(),
      list: new Arrow.List(new Arrow.Field("item", new Arrow.Float64())),
    });
    const list = readArrow(t as any) as Row[];
    check(
      "the list makes no rows until one is read",
      columnTableOf(list) !== undefined && list.length === 3
    );
    const types = getColumnTypes(list);
    check("nor for its types", columnTableOf(list) !== undefined);
    same("its types are read off the schema", types, {
      big: { HasInteger: {} },
      small: { HasInteger: {} },
      day: SrcUnit.time().type,
      naive: SrcUnit.time().type,
      ny: SrcUnit.time({ zone: "America/New_York" }).type,
    });
    const applied = await applySchema(
      srcTyped(list, {
        values: { naive: SrcUnit.time({ zone: "America/New_York" }) },
      })
    );
    check(
      "typing makes no rows either",
      viewOf(applied) !== undefined && columnTableOf(list) !== undefined
    );
    same(
      "a naive time is read in the zone the chart declares",
      applied.map((r) => r.naive),
      [midnight + 5 * 3600e3, null, midnight + 1500 + 5 * 3600e3]
    );
    same(
      "the rows",
      [...list],
      [
        {
          big: 1,
          small: 1,
          day: "2024-02-28",
          naive: "2024-02-28T00:00:00",
          ny: midnight,
          k: "a",
          ok: true,
          list: [1, 2],
        },
        {
          big: null,
          small: 2,
          day: null,
          naive: null,
          ny: null,
          k: null,
          ok: null,
          list: null,
        },
        {
          big: 9,
          small: 3,
          day: "2024-02-28",
          naive: "2024-02-28T00:00:01.500",
          ny: midnight,
          k: "a",
          ok: false,
          list: [],
        },
      ]
    );
    check(
      "a list keeps its table after its rows are read",
      columnTableOf(list) !== undefined
    );
    check(
      "and the list and its rows are frozen",
      Object.isFrozen(list) && list.every((r) => Object.isFrozen(r))
    );
    throws(
      "so is a list of no rows",
      () => subset(list, new Uint32Array(0)).push({}),
      "not extensible"
    );

    // Values Arrow hands back as its own objects or as `bigint`s.
    const decimal = (scale: number, ...ints: bigint[]) =>
      Arrow.makeVector({
        type: new Arrow.Decimal(scale, 20, 128),
        length: ints.length,
        nullCount: 0,
        data: Uint32Array.from(
          ints.flatMap((v) =>
            [0n, 32n, 64n, 96n].map((s) => Number((v >> s) & 0xffffffffn))
          )
        ),
      } as any);
    const counted = new Arrow.Table({
      price: decimal(2, 1050n, -2005n, 123456789012345678n) as any,
      at: Arrow.vectorFromArray([1n, 2n, 3n], new Arrow.TimeMicrosecond()),
      took: Arrow.vectorFromArray(
        [40n, null, 60n],
        new Arrow.DurationMillisecond()
      ),
    });
    same(
      "decimals, times of day and durations are numbers",
      [...(readArrow(counted as any) as Row[])],
      [
        { price: 10.5, at: 1, took: 40 },
        { price: -20.05, at: 2, took: null },
        { price: 1234567890123456.78, at: 3, took: 60 },
      ]
    );

    // Text of several runs, with values of one hash ("Aa" and "BB").
    const words = ["Aa", "BB", null, "", "é", "Aa", "BB", "e", null, "é"];
    for (const type of [new Arrow.Utf8(), new Arrow.LargeUtf8()]) {
      const vector = Arrow.vectorFromArray(words, type);
      const table = new Arrow.Table({
        w: vector.concat(vector.slice(3, 8) as any) as any,
      });
      const all = [...words, ...words.slice(3, 8)];
      same(
        `text columns read as their values (${type})`,
        valuesOf(readArrow(table as any) as Row[], "w"),
        all
      );
    }

    // Dictionary-encoded columns, made of runs with their own dictionaries:
    // an index is an entry's place, or null.
    type Run = {
      entries: readonly unknown[];
      at: (number | null)[];
    };
    const coded = (
      type: Arrow.DataType,
      index: Arrow.DataType,
      runs: readonly Run[]
    ): Arrow.Vector => {
      const wide = (index as any).bitWidth === 64;
      const dictionaryType = new Arrow.Dictionary(type, index as any);
      return new Arrow.Vector(
        runs.map(({ entries, at }) => {
          const valid = new Uint8Array(Math.ceil(at.length / 8));
          at.forEach((v, i) => {
            if (v !== null) valid[i >> 3] |= 1 << i % 8;
          });
          return Arrow.makeData({
            type: dictionaryType,
            length: at.length,
            // A null's index is no entry's.
            data: (index as any).ArrayType.from(
              at.map((v) => (wide ? BigInt(v ?? 99) : (v ?? 99)))
            ),
            ...(at.includes(null) ? { nullBitmap: valid } : {}),
            dictionary: Arrow.vectorFromArray(entries as any[], type),
          } as any);
        }) as any
      );
    };
    const [utf8, int8, int32] = [
      new Arrow.Utf8(),
      new Arrow.Int8(),
      new Arrow.Int32(),
    ];
    const ab = ["a", "b", "unused", "c"];
    const several: Run[] = [
      { entries: ab, at: [3, 1, 3, null, 0, 1, 1, 0, 3, 0] },
      { entries: ["c", "z", "a", "z"], at: [1, 3, 0, 2, null, 1] },
      { entries: ["never"], at: [] },
    ];
    // The type, the runs, and whether the column is one of keys.
    const dictionaries: Record<
      string,
      [Arrow.DataType, Arrow.DataType, readonly Run[], boolean]
    > = {
      "Int8 indices": [utf8, int8, [several[0]], true],
      "Int32 indices": [utf8, int32, [several[0]], true],
      "Uint8 indices": [utf8, new Arrow.Uint8(), [several[0]], true],
      "runs of different dictionaries": [utf8, int32, several, true],
      "an entry given twice": [
        utf8,
        int8,
        [{ entries: ["a", "b", "a"], at: [2, 1, 0, 2] }],
        true,
      ],
      "a null entry and null rows": [
        utf8,
        int8,
        [{ entries: ["a", null, "b"], at: [2, 1, null, 0, 1] }],
        true,
      ],
      "a null first": [utf8, int8, [{ entries: ab, at: [null, 1, 0] }], true],
      "only nulls": [utf8, int8, [{ entries: ab, at: [null, null] }], false],
      "only the null entry": [
        utf8,
        int8,
        [{ entries: [null, "a"], at: [0, 0] }],
        false,
      ],
      "no rows": [utf8, int8, [{ entries: ab, at: [] }], false],
      booleans: [
        new Arrow.Bool(),
        int8,
        [{ entries: [true, false], at: [1, 0, null, 1] }],
        true,
      ],
      numbers: [
        new Arrow.Float64(),
        int8,
        [{ entries: [1.5, 2.5, 1.5], at: [1, 0, null, 2] }],
        false,
      ],
      dates: [
        new Arrow.DateDay(),
        int8,
        [
          {
            entries: [new Date(midnight), new Date(midnight + 864e5)],
            at: [1, 0, null, 1],
          },
        ],
        true,
      ],
      records: [
        new Arrow.Struct([new Arrow.Field("p", new Arrow.Float64())]),
        int8,
        [{ entries: [{ p: 1 }, { p: 2 }], at: [1, 0, 1] }],
        false,
      ],
    };
    const keyed = (list: any[]) => {
      const found = groupCodes(list, "w");
      return found && [Array.from(found.codes), found.keys];
    };
    // The column as it is read, and as it would be with no dictionary: its
    // values one by one, in a list with a table over them.
    const agrees = (name: string, w: Arrow.Vector, inKeys: boolean): void => {
      const read = (v: any): Row[] =>
        readArrow(new Arrow.Table({ w: v }) as any) as Row[];
      const day = (w.type as any).dictionary instanceof Arrow.DateDay;
      const expected = Array.from({ length: w.length }, (_, i) => {
        const v = w.get(i);
        if (v === null) return null;
        if (day) return new Date(+(v as any)).toISOString().slice(0, 10);
        return typeof v === "object" ? { ...(v as any).toJSON() } : v;
      });
      const list = read(w);
      const column = viewOf(list)!.table.column("w");
      check(
        `a dictionary, ${name}: ${inKeys ? "keys" : "not keys"}`,
        (column?.kind === "keys") === inKeys,
        column?.kind
      );
      const oneByOne = readAsTable(expected.map((v) => ({ w: v })));
      same(`a dictionary, ${name}: values`, valuesOf(list, "w"), expected);
      same(
        `a dictionary, ${name}: column`,
        column,
        viewOf(oneByOne)!.table.column("w")
      );
      same(`a dictionary, ${name}: groups`, keyed(list), keyed(oneByOne));
    };
    for (const [name, [type, index, runs, inKeys]] of Object.entries(
      dictionaries
    )) {
      const w = coded(type, index, runs);
      agrees(name, w, inKeys);
    }
    const whole = coded(utf8, int32, several);
    agrees("a slice inside a run", whole.slice(1, 9), true);
    agrees("a slice of a slice", whole.slice(1, 9).slice(2, 6), true);
    agrees("a slice across runs", whole.slice(7, 14), true);
    agrees("a slice of nulls", whole.slice(3, 4), false);
    // Arrow itself does not read an entry by a 64-bit index.
    const wide = readArrow(
      new Arrow.Table({
        w: coded(utf8, new Arrow.Int64(), several) as any,
      }) as any
    ) as Row[];
    same("a dictionary, 64-bit indices", valuesOf(wide, "w"), [...whole]);

    const sales = arrow(rows, { n: new Arrow.Int32() });
    const byMonth = arrow(
      rows.map((r, i) => ({ when: Date.UTC(2024, i % 12, 3), count: r.count })),
      { when: new Arrow.TimestampMillisecond() }
    );
    const months = (d: any) =>
      chart(d)
        .flow(spread({ by: field("when").bin(Calendar.month), dir: "x" }))
        .mark(rect({ h: "count" }));
    same(
      "a time column of a table is a time",
      await drawn(() => months(byMonth)),
      await drawn(() =>
        months(
          rows.map((r, i) => ({
            when: new Date(Date.UTC(2024, i % 12, 3)),
            count: r.count,
          }))
        )
      )
    );
    const priced = (d: any) =>
      charts["stacked bars"](typed(d, { values: { count: Unit("USD") } }));
    same(
      "typed takes a table",
      await drawn(() => priced(sales)),
      await drawn(() => priced(rows))
    );
    same(
      "chart(table, options) and a table of option names",
      await drawn(() =>
        chart(arrow([{ w: 1, h: 2 }]), { axes: false }).mark(
          rect({ w: "w", h: "h" })
        )
      ),
      await drawn(() =>
        chart([{ w: 1, h: 2 }], { axes: false }).mark(rect({ w: "w", h: "h" }))
      )
    );
    same(
      "a table crosses the wire as its rows do",
      await Serialize.toJSON(charts["stacked bars"](arrow(rows))),
      await Serialize.toJSON(charts["stacked bars"](rows))
    );
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

/** The row type of a chart over a table: its columns, as rows hold them. */
export function rowsOfATable(
  chart: typeof chartType,
  table: Arrow.Table<{
    id: Arrow.Int64;
    name: Arrow.Utf8;
    day: Arrow.DateDay;
    xs: Arrow.List<Arrow.Float64>;
  }>
) {
  return chart(table).mark((rows) => {
    const row: { id: number; name: string; day: number; xs: number[] } =
      rows[0];
    // @ts-expect-error -- no such column
    void rows[0].other;
    return row as any;
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
