// The datasets the examples read, by the names their code uses.
import { nightingale } from "../../packages/gofish-graphics/src/data/nightingale";
import { unemployment } from "../../packages/gofish-graphics/src/data/unemployment";
import { seafood } from "../../packages/gofish-graphics/src/data/catch";
import { countryPopulations } from "../../packages/gofish-graphics/src/data/countryPopulations";

/** Unemployment in the six largest US industries, 2000 to 2010. */
const largest = [
  "Wholesale and Retail Trade",
  "Manufacturing",
  "Leisure and hospitality",
  "Business services",
  "Construction",
  "Education and Health",
];
const jobs = unemployment.filter((d) => largest.includes(d.series));

/** Three industries for the neon lines. */
const three = ["Construction", "Manufacturing", "Finance"];
const jobs3 = unemployment.filter((d) => three.includes(d.series));

/** The beds of a sedimentary section, oldest first. */
const strata = [
  { bed: 1, rock: "conglomerate", thickness: 6, grain: 5 },
  { bed: 2, rock: "sandstone", thickness: 14, grain: 4 },
  { bed: 3, rock: "shale", thickness: 9, grain: 1 },
  { bed: 4, rock: "coal", thickness: 2, grain: 1 },
  { bed: 5, rock: "shale", thickness: 6, grain: 1 },
  { bed: 6, rock: "sandstone", thickness: 8, grain: 4 },
  { bed: 7, rock: "limestone", thickness: 16, grain: 3 },
  { bed: 8, rock: "shale", thickness: 5, grain: 1 },
  { bed: 9, rock: "limestone", thickness: 10, grain: 3 },
];

/** Yearly values, measured through 2024 and forecast after. */
const sales = [
  { year: "2018", value: 21, status: "actual" },
  { year: "2019", value: 24, status: "actual" },
  { year: "2020", value: 22, status: "actual" },
  { year: "2021", value: 27, status: "actual" },
  { year: "2022", value: 31, status: "actual" },
  { year: "2023", value: 34, status: "actual" },
  { year: "2024", value: 38, status: "actual" },
  { year: "2025", value: 41, status: "projected" },
  { year: "2026", value: 45, status: "projected" },
  { year: "2027", value: 48, status: "projected" },
  { year: "2028", value: 52, status: "projected" },
];

/** Monthly precipitation, in millimeters, split by whether it fell as
 *  rain or snow: made-up numbers for a northern city. */
const weather = [
  ["Jan", 18, 42],
  ["Feb", 16, 38],
  ["Mar", 34, 22],
  ["Apr", 58, 8],
  ["May", 76, 0],
  ["Jun", 84, 0],
  ["Jul", 88, 0],
  ["Aug", 80, 0],
  ["Sep", 70, 0],
  ["Oct", 56, 6],
  ["Nov", 38, 20],
  ["Dec", 22, 40],
].flatMap(([month, rain, snow]) => [
  { month, kind: "rain", mm: rain },
  ...(snow ? [{ month, kind: "snow", mm: snow }] : []),
]);

/** The Paper Cutout Streamgraph's six colors, given to poster code as a
 *  variable so its palette takes one line. */
const paper = [
  "#264653",
  "#2a9d8f",
  "#8ab17d",
  "#e9c46a",
  "#f4a261",
  "#e76f51",
];

export const data: Record<string, unknown> = {
  nightingale,
  seafood,
  countries: countryPopulations,
  jobs,
  jobs3,
  strata,
  sales,
  weather,
  paper,
};
