/**
 * The charts the landing page shows as pictures: the loose piles of examples
 * and the walkthrough's steps.
 *
 * This list is the one source of truth for them. UnifiedLanding.vue renders it,
 * and the docs build's capture script (tests/scripts/capture-docs-images.ts)
 * imports it to know which gallery examples to picture, so a card and its PNG
 * cannot drift apart. Each card names only its gallery example: the card links
 * to that example's page and shows its picture (`exampleImagePath(id)`).
 *
 * Keep this module free of Node and Vue imports: both the browser and the
 * capture script load it.
 */

export interface LandingCard {
  /** Gallery example id: the card links to `/<lang>/examples/<id>` and shows its picture. */
  id: string;
  /** Handwritten caption under the card. */
  caption?: string;
  /** Alt text for the picture. */
  alt: string;
  /**
   * Width / height of the card's picture box, so the page does not jump while
   * the picture loads. Close to the captured PNG's own shape; the picture is
   * fit inside it.
   */
  aspect: number;
  /** Card tilt and tape tilt, in degrees. */
  tilt: number;
  tape: number;
}

/** Three loose piles, each a mix of tall, wide and square cards. */
export const PILES: LandingCard[][] = [
  [
    {
      id: "flower-chart",
      caption: "a flower chart",
      alt: "Flower chart: flowers on stems of different heights, with petals sized by value",
      aspect: 1.14,
      tilt: 2,
      tape: -5,
    },
    {
      id: "croissant",
      caption: "a croissant chart",
      alt: "Croissant chart: a normal curve cut into five equal-probability slices, each with a dot at its median",
      aspect: 2.28,
      tilt: -1.8,
      tape: 4,
    },
    {
      id: "chartaccent-sub-saharan-africa",
      caption: "a region annotation",
      alt: "Scatterplot of countries with the Sub-Saharan Africa points enclosed in a labeled region",
      aspect: 1.9,
      tilt: 0.9,
      tape: 2,
    },
  ],
  [
    {
      id: "bottle-fill-chart",
      caption: "a bottle fill chart",
      alt: "Bottle fill chart: four wine bottles filled to 30, 60, 75 and 100 percent",
      aspect: 1.84,
      tilt: 1.4,
      tape: -2,
    },
    {
      id: "bubble-treemap",
      caption: "a bubble treemap",
      alt: "Bubble treemap: circles packed into nested blobs, one color per group",
      aspect: 1.18,
      tilt: -2.2,
      tape: 3,
    },
  ],
  [
    {
      id: "pulley-diagram",
      caption: "a pulley diagram",
      alt: "Pulley diagram: two weights hanging from a system of three pulleys",
      aspect: 0.78,
      tilt: 2.2,
      tape: -3,
    },
    {
      id: "bird-migration-a-static",
      caption: "bird migration",
      alt: "Migration paths of 72 bird species across the Americas",
      aspect: 1,
      tilt: -3.7,
      tape: 7,
    },
    {
      id: "python-tutor-memory-diagram",
      caption: "a Python Tutor memory diagram",
      alt: "Python Tutor memory diagram: a global frame with arrows into nested tuples on the heap",
      aspect: 4,
      tilt: -0.8,
      tape: 3,
    },
  ],
];

/** The walkthrough steps, simple to complex, all on the same seafood data. */
export const SPECTRUM: LandingCard[] = [
  {
    id: "bar-chart",
    alt: "Bar chart of fish catch by lake",
    aspect: 1,
    tilt: -2,
    tape: -6,
  },
  {
    id: "stacked-bar-chart",
    alt: "Stacked bar chart of fish catch by lake and species",
    aspect: 1,
    tilt: 1.5,
    tape: 6,
  },
  {
    id: "ribbon-chart",
    alt: "Ribbon chart of fish catch by lake, with species reordered at each lake",
    aspect: 1,
    tilt: -1,
    tape: 5,
  },
  {
    id: "polar-ribbon-chart",
    alt: "Polar ribbon chart of the same fish catch, bent around a circle",
    aspect: 1,
    tilt: 2,
    tape: -7,
  },
];

/** Every landing card, for the capture script. */
export const LANDING_CARDS: LandingCard[] = [...PILES.flat(), ...SPECTRUM];
