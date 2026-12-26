import type { Meta, StoryObj } from "@storybook/html";
import { orderBy, sumBy } from "lodash";
import { initializeContainer } from "../helper";
import { seafood } from "../../src/data/catch";
import { unemployment } from "../../src/data/unemployment";
import {
  atLeast,
  bestFit,
  blank,
  chart,
  circle,
  Color,
  Constraint,
  Cost,
  datum,
  enclose,
  fr,
  group,
  image,
  layer,
  rect,
  ribbon,
  Shape,
  Slack,
  spread,
  stack,
  text,
  tile,
  typed,
  Unit,
} from "../../src/lib";

// Pictures in which text, data and layout are settled together. Each group of
// stories is one spec at a few sizes, with nothing in the spec about the size.
const meta: Meta = { title: "Forward Syntax/Best Fit Showcase" };
export default meta;

const show = (spec: any, w: number, h: number) => () => {
  const container = initializeContainer();
  spec.render(container, { w, h, legend: false });
  return container;
};

// ─── Words and charts in one paragraph ───────────────────────────────────

// US unemployment by industry, from the Bureau of Labor Statistics by way of
// vega-datasets (see src/data/unemployment.ts).
const ink = "#2b2b2b";
const colorOf: Record<string, string> = {
  Construction: "#c8553d",
  Manufacturing: "#588157",
  "Wholesale and Retail Trade": "#3d6b99",
  "Leisure and hospitality": "#c9932b",
};
const rest = "#cfcac0";

// Everyone out of work, by month.
const months = [...new Set(unemployment.map((d) => d.date))];
const totals = months.map((date) => ({
  date,
  count: sumBy(
    unemployment.filter((d) => d.date === date),
    "count"
  ),
}));
const industry = (series: string) =>
  unemployment.filter((d) => d.series === series);
// The industries the paragraph names come first.
const january = orderBy(
  unemployment
    .filter((d) => d.date === "2010-01-01")
    .map((d) => ({ ...d, color: colorOf[d.series] ?? rest })),
  (d) => d.color === rest
);

/** The words of `s`, each a part of the row. */
const say = (s: string, fill = ink, weight = 400) =>
  s.split(" ").map((word) =>
    text({
      text: word,
      font: { family: "Georgia, serif", size: 20, weight },
      fill,
    })
  );
/** Ten years of months, as an area as tall as the type. */
const area = (rows: { date: string; count: number }[], fill: string) =>
  chart(typed(rows, { values: { date: Unit.time() } }), {
    w: 84,
    h: 14,
    axes: false,
    scales: "independent",
  }).mark(ribbon({ x: "date", h: "count", fill }));
/** One bar, split by industry. */
const shares = chart(january, {
  w: 110,
  h: 14,
  axes: false,
  scales: "independent",
})
  .flow(stack({ by: "color", dir: "x" }))
  .mark(rect({ w: "count", fill: "color" }));

/** An industry's name and its chart, which stay on one row. */
const named = (series: string) =>
  spread({ dir: "x", spacing: 6, alignment: "middle" }, [
    ...say(series, colorOf[series], 700),
    area(industry(series), colorOf[series]),
  ]);

const recession = (w: number) =>
  layer({ w, minimize: [Cost.overflow(), Cost.badness({ ideal: 6.5 })] }, [
    spread(
      {
        dir: "x",
        spacing: atLeast(4),
        slack: Slack.even(),
        wrap: true,
        alignment: "middle",
      },
      [
        ...say(
          "In the spring of 2007, six million Americans were out of a job."
        ),
        ...say("By January 2010 it was fifteen million,"),
        area(totals, ink),
        ...say("and no trade was spared."),
        named("Construction"),
        ...say(
          "lets its people go every winter and hires them back by summer, until 2009."
        ),
        named("Manufacturing"),
        ...say(
          "took five years to get over one recession, and then met a worse one. With"
        ),
        ...say("shops", colorOf["Wholesale and Retail Trade"], 700),
        ...say("and"),
        ...say(
          "hotels and restaurants,",
          colorOf["Leisure and hospitality"],
          700
        ),
        ...say("they made up more than half"),
        shares,
        ...say("of everyone looking for work."),
      ]
    ),
  ]);

export const ParagraphNarrow: StoryObj = {
  render: show(recession(420), 420, 226),
};
export const ParagraphWide: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Paragraph With Charts for Words",
      description:
        "Unemployment in the United States told in a justified paragraph, where small charts take their place among the words and the line breaks are chosen for all of them together.",
    },
  },
  render: () => {
    const container = initializeContainer();
    recession(540).render(container, { w: 540, h: 178, legend: false });
    return container;
  },
};

// ─── A treemap set in type ───────────────────────────────────────────────

// Worldwide earnings in dollars, to 2010, from vega-datasets `movies.json`
// (https://github.com/vega/vega-datasets).
const films = [
  { title: "Avatar", gross: 2767891499, series: "none" },
  { title: "Titanic", gross: 1842879955, series: "none" },
  {
    title: "The Lord of the Rings: The Return of the King",
    gross: 1133027325,
    series: "rings",
  },
  {
    title: "Pirates of the Caribbean: Dead Man's Chest",
    gross: 1065659812,
    series: "pirates",
  },
  { title: "Toy Story 3", gross: 1046340665, series: "none" },
  {
    title: "Alice in Wonderland",
    gross: 1023291110,
    series: "none",
  },
  { title: "The Dark Knight", gross: 1022345358, series: "none" },
  {
    title: "Harry Potter and the Sorcerer's Stone",
    gross: 976457891,
    series: "potter",
  },
  {
    title: "Pirates of the Caribbean: At World's End",
    gross: 960996492,
    series: "pirates",
  },
  {
    title: "Harry Potter and the Order of the Phoenix",
    gross: 938468864,
    series: "potter",
  },
  {
    title: "Harry Potter and the Half-Blood Prince",
    gross: 937499905,
    series: "potter",
  },
  {
    title: "The Lord of the Rings: The Two Towers",
    gross: 926284377,
    series: "rings",
  },
];

const filmmap = chart(
  films.map((d) => ({ ...d, caption: `$${(d.gross / 1e9).toFixed(2)}B` })),
  {
    axes: false,
    scales: {
      series: {
        color: Color.palette({
          none: "#26323f",
          rings: "#8c6a1f",
          pirates: "#1f6470",
          potter: "#7d2230",
        }),
      },
    },
  }
)
  .flow(
    tile({ by: "title", size: "gross", spacing: 4 }),
    enclose({
      shape: Shape.box({ rx: 3 }),
      padding: 9,
      fill: "series",
      stroke: "none",
    })
  )
  .mark(
    spread({ dir: "y", spacing: 2, alignment: "start" }, [
      layer(
        { w: fr(1), h: fr(1), minimize: [Cost.overflow(), Cost.shrink()] },
        [
          text({
            text: "title",
            w: fr(1),
            h: fr(1),
            font: { size: fr(1), weight: 800 },
            fill: "white",
            wrap: true,
          }),
        ]
      ),
      text({ text: "caption", font: { size: 11 }, fill: "#ffffffb0" }),
    ])
  );
export const FilmsWide: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Films Set in Type",
      description:
        "The twelve films that had earned the most worldwide by 2010, each title broken into lines and set in the largest type that fits a box as big as its earnings.",
    },
  },
  render: () => {
    const container = initializeContainer();
    filmmap.render(container, { w: 720, h: 440, legend: false });
    return container;
  },
};
export const FilmsSquare: StoryObj = { render: show(filmmap, 520, 520) };
export const FilmsTall: StoryObj = { render: show(filmmap, 300, 640) };

// ─── A program colored by where the time goes ────────────────────────────

// Milliseconds spent in each call itself, without the calls inside it: the
// median of 101 runs in Node 26.10 on an Apple M1 Pro, with d3 7.9.0 and the
// airports and zipcodes files of vega-datasets 2.11.0.
const call = (name: string, ms: number, ...args: any[]) => ({ name, ms, args });
const program = call(
  "sort",
  0.1,
  call(
    "rollups",
    30.2,
    call(
      "csvParse",
      2.2,
      call("readFileSync", 0.2, '"airports.csv"', '"utf8"'),
      "autoType"
    ),
    "count",
    call(
      "nearest",
      0,
      call(
        "Delaunay.from",
        15.5,
        call(
          "csvParse",
          23.5,
          call("readFileSync", 0.6, '"zipcodes.csv"', '"utf8"'),
          "autoType"
        ),
        "lng",
        "lat"
      )
    )
  ),
  "highest"
);

const code = (s: string) =>
  text({ text: s, font: { family: "Menlo, monospace", size: 12 } });
const row = (items: any[], spacing = 0) =>
  spread({ dir: "x", spacing, alignment: "middle" }, items);
const column = (items: any[]) =>
  spread({ dir: "y", spacing: 1, alignment: "start" }, items);
const timed = (ms: number, content: any) =>
  enclose(
    {
      shape: Shape.box({ rx: 3 }),
      padding: 3,
      fill: datum(ms),
      stroke: "none",
    },
    [content]
  );
const comma = (args: any[], i: number) => (i < args.length - 1 ? "," : "");
const inline = (e: any, after = ""): any =>
  typeof e === "string"
    ? code(e + after)
    : timed(
        e.ms,
        row([
          code(`${e.name}(`),
          row(
            e.args.map((x, i) => inline(x, comma(e.args, i))),
            7
          ),
          code(")" + after),
        ])
      );
const print = (e: any, after = ""): any =>
  typeof e === "string"
    ? code(e + after)
    : bestFit([
        inline(e, after),
        timed(
          e.ms,
          column([
            code(`${e.name}(`),
            spread({ dir: "x", spacing: 0, alignment: "start" }, [
              blank({ w: 14 }),
              column(e.args.map((x, i) => print(x, comma(e.args, i)))),
            ]),
            code(")" + after),
          ])
        ),
      ]);
const timings = layer(
  {
    scales: {
      continuous: { color: Color.gradient(["#fff5e6", "#fdc68a", "#f0764f"]) },
    },
  },
  [print(program)]
);
const showCode = (w: number, h: number) => () => {
  const container = initializeContainer();
  timings.render(container, { w, h, legend: { title: "ms" } });
  return container;
};
export const CodeWide: StoryObj = { render: showCode(900, 170) };
export const CodeMedium: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Where a Program Spends Its Time",
      description:
        "A program that counts the airports closest to each American zip code, laid out by a pretty printer and shaded by the milliseconds measured in each call.",
    },
  },
  render: () => {
    const container = initializeContainer();
    timings.render(container, { w: 590, h: 258, legend: { title: "ms" } });
    return container;
  },
};
export const CodeNarrow: StoryObj = { render: showCode(330, 438) };

// ─── A song sheet ────────────────────────────────────────────────────────

/** Ukulele chords: the fret of each string, G C E A, and the fret of a barre. */
const chords: Record<string, { fingers: number[]; barre?: number }> = {
  G: { fingers: [0, 2, 3, 2] },
  G7: { fingers: [0, 2, 1, 2] },
  C: { fingers: [0, 0, 0, 3] },
  Em: { fingers: [0, 4, 3, 2] },
  D7: { fingers: [2, 2, 2, 3], barre: 2 },
};
const accent = "#b3452c";
const wood = "#a9a296";
/** A chord diagram: the four strings, the nut with four frets under it, and the
 *  fingers, each on its string and in the middle of its fret. */
const diagram = ({ fingers, barre }: (typeof chords)[string]) => {
  const dots = fingers
    .map((fret, string) => ({ fret, string, name: `finger${string}` }))
    .filter(({ fret }) => fret > 0 && fret !== barre);
  return layer([
    spread(
      { dir: "x", spacing: 6 },
      fingers.map((_, i) =>
        rect({ w: 1, h: 34, fill: wood }).name(`string${i}`)
      )
    ).name("strings"),
    spread({ dir: "y", spacing: 0 }, [
      rect({ w: 22, h: 2, fill: ink }),
      ...[1, 2, 3, 4].flatMap((fret) => [
        blank({ w: 22, h: 7 }).name(`fret${fret}`),
        rect({ w: 22, h: 1, fill: wood }),
      ]),
    ]).name("frets"),
    ...(barre
      ? [rect({ w: 27, h: 3.5, rx: 1.75, fill: accent }).name("barre")]
      : []),
    ...dots.map(({ name }) => circle({ r: 3, fill: accent }).name(name)),
  ]).relate((at: any) => [
    Constraint.align({ x: "middle", y: "middle" }, [at.strings, at.frets]),
    ...(barre
      ? [
          Constraint.align({ x: "middle", y: "middle" }, [
            at[`fret${barre}`],
            at.barre,
          ]),
        ]
      : []),
    ...dots.flatMap(({ fret, string, name }) => [
      Constraint.align({ x: "middle" }, [at[`string${string}`], at[name]]),
      Constraint.align({ y: "middle" }, [at[`fret${fret}`], at[name]]),
    ]),
  ]);
};
const sung = (s: string) =>
  text({ text: s, font: { family: "Georgia, serif", size: 21 }, fill: ink });
/** A syllable, with its chord above it. */
const syllable = (s: string) => {
  const [, name, sound] = s.match(/^\[(.+)\](.*)$/) ?? [];
  if (name === undefined) return sung(s);
  return spread({ dir: "y", spacing: 5, alignment: "start" }, [
    // The space after the row of words above.
    blank({ h: 6 }),
    text({ text: name, font: { size: 12, weight: 700 }, fill: accent }),
    diagram(chords[name]),
    sung(sound),
  ]);
};
// Words by John Newton, 1779, in the public domain. [G] is a chord change.
const verse =
  "A[G]mazing [G7]grace! How [C]sweet the [G]sound that saved a [Em]wretch like [D7]me! " +
  "I [G]once was [G7]lost, but [C]now am [G]found, was [Em]blind, but [D7]now I [G]see.";
const song = layer(
  { minimize: [Cost.overflow(), Cost.badness({ ideal: 7 })] },
  [
    spread({ dir: "y", spacing: 6, alignment: "start" }, [
      text({
        text: "Amazing Grace",
        font: { family: "Georgia, serif", size: 28, weight: 700 },
        fill: ink,
      }),
      text({
        text: "John Newton, 1779",
        font: { family: "Georgia, serif", size: 14, style: "italic" },
        fill: "#857c72",
      }),
      spread(
        {
          dir: "x",
          spacing: atLeast(5),
          slack: Slack.even(),
          wrap: true,
          alignment: "end",
        },
        verse
          .split(" ")
          .map((word) =>
            spread(
              { dir: "x", spacing: 0, alignment: "end" },
              word.split(/(?=\[)/).map(syllable)
            )
          )
      ),
    ]),
  ]
);
export const SongWide: StoryObj = { render: show(song, 622, 252) };
export const SongNarrow: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Ukulele Song Sheet",
      description:
        "The first verse of Amazing Grace, justified, with a ukulele chord diagram above each syllable where the chord changes.",
    },
  },
  render: () => {
    const container = initializeContainer();
    song.render(container, { w: 330, h: 436, legend: false });
    return container;
  },
};

// ─── One poster, four sizes ──────────────────────────────────────────────

const industries = [
  "Construction",
  "Manufacturing",
  "Business services",
  "Government",
  "Self-employed",
  "Finance",
  "Information",
  "Agriculture",
];
const crisis = "2008-01-01";
// The month the crisis starts in is in both periods, so their areas touch.
const periods = unemployment.flatMap((d) => [
  ...(d.date <= crisis ? [{ ...d, period: "before" }] : []),
  ...(d.date >= crisis ? [{ ...d, period: "crisis" }] : []),
]);
const panel = (series: string) =>
  layer({ w: fr(1), aspectRatio: 1.6 }, [
    spread({ dir: "y", spacing: 2, alignment: "start" }, [
      text({ text: series, font: { size: 11, weight: 600 }, fill: ink }),
      chart(
        typed(
          periods.filter((d) => d.series === series),
          { values: { date: Unit.time() } }
        ),
        {
          axes: false,
          scales: {
            period: {
              color: Color.palette({ before: "#d9cfc3", crisis: "#c0412b" }),
            },
          },
        }
      )
        .flow(group({ by: "period" }))
        .mark(ribbon({ x: "date", h: "count", fill: "period" })),
      // The space before the next row of panels.
      blank({ h: 8 }),
    ]),
  ]);

// The title and the panels are each as large as fits where they are put.
const largest = [Cost.overflow(), Cost.shrink(), Cost.rows()];
const heading = spread({ dir: "y", spacing: 6, alignment: "start" }, [
  layer({ w: fr(1), h: fr(1), minimize: largest }, [
    text({
      text: "Two years that doubled the number out of work",
      w: fr(1),
      h: fr(1),
      font: { family: "Georgia, serif", size: fr(1), weight: 700 },
      fill: ink,
      wrap: true,
    }),
  ]),
  layer({ w: fr(1), minimize: largest }, [
    text({
      text: "Unemployed Americans by the industry they last worked in, 2000 to 2010. January 2008 to February 2010 is in red. Each chart has its own scale.",
      w: fr(1),
      font: { size: 11 },
      fill: "#7a716a",
      wrap: true,
    }),
  ]),
]);
const panels = spread(
  { dir: "x", spacing: 14, wrap: true },
  industries.map(panel)
);
const poster = layer([
  bestFit([
    spread({ dir: "y", spacing: 14, alignment: "start" }, [
      layer({ w: fr(1), h: fr(1) }, [heading]),
      layer({ w: fr(1), h: fr(3), minimize: largest }, [panels]),
    ]),
    spread({ dir: "x", spacing: 24, alignment: "start" }, [
      layer({ w: fr(1), h: fr(1) }, [heading]),
      layer({ w: fr(3), h: fr(1), minimize: largest }, [panels]),
    ]),
  ]),
]);
export const PosterBanner: StoryObj = { render: show(poster, 900, 190) };
export const PosterPage: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Poster for Any Size",
      description:
        "Unemployment in eight American industries from 2000 to 2010, in a poster that puts its title above or beside the charts and sizes both to fill the page.",
    },
  },
  render: () => {
    const container = initializeContainer();
    poster.render(container, { w: 400, h: 610, legend: false });
    return container;
  },
};
export const PosterPhone: StoryObj = { render: show(poster, 300, 540) };
export const PosterCard: StoryObj = { render: show(poster, 480, 226) };

// ─── Rows of fish ────────────────────────────────────────────────────────

// The sample catch the GoFish docs use (src/data/catch.ts). The lakes are made up.
const speciesColor = {
  Bass: "#33658a",
  Trout: "#7fb5d1",
  Catfish: "#6f8a4a",
  Perch: "#e5a11f",
  Salmon: "#de5b23",
};
const fish = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="30"><path fill="${color}" d="M2 15C10 4 26 1 40 11L56 3C53 11 53 19 56 27L40 19C26 29 10 26 2 15Z"/><circle cx="12" cy="13" r="2" fill="white"/></svg>`
  )}`;
const lakes = [...new Set(seafood.map((d) => d.lake))];
const catches = spread({ dir: "y", spacing: 10, alignment: "start" }, [
  spread({ dir: "x", spacing: 12, wrap: true }, [
    ...Object.entries(speciesColor).map(([species, color]) =>
      spread({ dir: "x", spacing: 4, alignment: "middle" }, [
        image({ href: fish(color), w: 20, h: 10 }),
        text({ text: species, font: { size: 11 }, fill: "#6b645d" }),
      ])
    ),
    text({
      text: "One fish is about five caught",
      font: { size: 11 },
      fill: "#6b645d",
    }),
  ]),
  ...lakes.map((lake) =>
    spread({ dir: "y", spacing: 2, alignment: "start" }, [
      text({ text: lake, font: { size: 12, weight: 700 }, fill: ink }),
      spread(
        { dir: "x", spacing: 0, wrap: true },
        seafood
          .filter((d) => d.lake === lake)
          .flatMap((d) =>
            Array.from({ length: Math.round(d.count / 5) }, () =>
              image({
                href: fish(speciesColor[d.species]),
                w: fr(1),
                aspectRatio: 2,
              })
            )
          )
      ),
    ])
  ),
]);
export const FishWide: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Rows of Fish",
      description:
        "GoFish's sample fish catch by lake, one fish for about every five caught, with all the fish drawn at the largest size at which every lake fits.",
    },
  },
  render: () => {
    const container = initializeContainer();
    catches.render(container, { w: 760, h: 270, legend: false });
    return container;
  },
};
export const FishNarrow: StoryObj = {
  render: show(catches, 320, 474),
};
