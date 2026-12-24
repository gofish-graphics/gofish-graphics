// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// @wiki Axes — /internals/frontend/axes
// @wiki Color Scale Resolution — /internals/layout/color-scales
// @wiki Overview — /internals/layout/passes
// @wiki Architecture Overview — /internals/overview/architecture
// </gofish-wiki>

// Type-only (erased) so no runtime cycle with solver/scopes.ts, which imports
// RenderSession from here.
import type { Straightline } from "./choice/firstFit";
import type { TickRow } from "./axes/thinTicks";
import type { ScopeRegistry } from "./solver/scopes";
import type { LateBuild } from "./legends/domainSource";
import type { LocalSpan } from "./constraints/placementProgramLowerer";
import { bisectLeft } from "d3-array";
import { LayerContext } from "./marks/markResult";
import {
  colorNames,
  colorOwner,
  domainRule,
  isKindKey,
  ownsUnit,
  statedSize,
  scopeSpaceOf,
  startsScope,
  statedDomain,
  type ScaledValue,
  type ScaleEntry,
  type Scales,
} from "./scaleScopes";
import { nice as d3Nice } from "d3-array";
import { parse as parseColor } from "../colorModes";
import type { SplitBy } from "./datumProjection";
import {
  Anchor,
  Dimensions,
  Direction,
  displayTranslate,
  elaborateDims,
  elaborateDirection,
  elaborateSize,
  elaborateTransform,
  FancyDims,
  FancyDirection,
  FancySize,
  FancyTransform,
  combineDims,
  localAnchorOf,
  localAnchorPoint,
  anchorDetermined,
  translateForAnchor,
  displayDims,
  Size,
  Transform,
  axisScopeFor,
  BASE_AXIS_SCOPE,
  type AxisScope,
  type SpaceDeclaration,
  type AxisScopeHook,
  type OwnDims,
  type AspectLock,
  type Interval,
  centerOf,
  sizeForType,
} from "./dims";
import {
  at,
  CodeColumn,
  distinctValues,
  hasGap,
  rangeOf,
  type OverRows,
} from "./columns";
import {
  axesEnabled,
  gofish,
  gofishToSVGElement,
  gofishToSVG,
  gofishSave,
} from "./gofish";
import type { GoFishExportOptions, GoFishRenderOptions } from "./gofish";
import { toDisplayList } from "./displayList/toDisplayList";
import { markShapeOnly } from "./displayList/shapeOnly";
import { plainItems } from "./displayList/plainItems";
import {
  lowerChildrenOffset,
  pixelBox,
  roleFor,
  rowStyles,
} from "./displayList/lowerHelpers";
import {
  boundaryImageBox,
  computeTransformedBoundingBox,
} from "./coordinateTransforms/coordUtils";
import { ringExtent } from "./geometry/box";
import { filterOver, type NodeFilter } from "./drawEffect";
import {
  BAKE_BOUNDARY_TYPES,
  COMPOSITE_TYPES,
} from "./coordinateTransforms/bake";
import { DisplayList, Frontend } from "gofish-ir";
import { setLiveSlots } from "../interaction/liveSlots";
import type { Registrar } from "../interaction/resolveContext";
import { step } from "../interaction/steps";
import type { HeldRows } from "./marks/rowMarks";
import { readLive, sharedDecision } from "../interaction/live";
import type { LiveValue } from "../interaction/live";
import type { AnimationRule } from "../animation/paint";
import { GoFishRef, innermostSpace, type MarkAt } from "./_ref";
import { union, type BoundingBox } from "../util/bbox";
import { getScopeRegistry, type GlyphRoom } from "./solver/scopes";
import { GoFishAST } from "./_ast";
import { CoordinateTransform } from "./coordinateTransforms/coord";
import {
  getQuantity,
  getValue,
  getValueField,
  getValueFieldType,
  isValue,
  MaybeValue,
  baseEmbedded,
} from "./data";
import {
  hasUnits,
  measuredInPixels,
  PIXEL,
  sameUnitVar,
  tieUnit,
  unitOf,
  unitPlural,
  Units,
  unitVarNames,
  withUnits,
  type UnitVar,
} from "./measure";
import { Diagnostics, type Diagnostic } from "./diagnostics";
import {
  isUnitValue,
  orderByLevels,
  type ColumnType,
  type HasLevels,
  type HasUnit,
  type Level,
} from "./schema";
import { DatumValueImpl } from "./data";
import * as Theme from "./theme";
import type { Font as FontRange } from "../families/font";
import {
  completeFont,
  fillFont,
  fontThrough,
  isFontSpec,
  literalFont,
  type PartialFont,
  type ResolvedFont,
} from "./font";
import {
  hasOrigin,
  CONTINUOUS,
  isCONTINUOUS,
  isORDINAL,
  isUNDEFINED,
  UNDEFINED,
  UnderlyingSpace,
  axisOver,
  domainOver,
  differenceSpan,
  originIs,
  placeBaseline,
  pointAt,
  MeasureClash,
  DEFAULT_AXIS_TICKS,
  type AxisTicks,
  type CONTINUOUS_TYPE,
  unitKeyOf,
  glyphAxis,
} from "./underlyingSpace";
import {
  impliedExtent,
  impliedExtents,
  centeredExtent,
  greatestSize,
  hullExtent,
  Extent,
  padExtent,
  scalesWithSigma,
  extentMiddle,
} from "./extent";
import * as Pwl from "./solver/pwl";
import {
  DEFAULT_CANVAS_SIZE,
  frWeight,
  isFr,
  isLength,
  lengthIn,
  printLength,
  type Length,
  type LengthValue,
} from "./length";
import type { Placement } from "./constraints/claimPlacement";
import type { LayerPlan } from "./solver/plan";
import { aroundPlot, aroundShare, plotForms } from "./solver/plotForms";
import { toJSON, width as intervalWidth } from "../util/interval";
import type { AxisMap, AxisScale } from "./domain";
import { envFlag } from "../util";
import type { AxesOptions, AxisOptions, LegendOptions } from "./gofish";
import type { GridOptions } from "./axes/coordGuides";
import type { LabelRow } from "./axes/elaborate";
import type { Ring } from "./geometry/ring";
import type { ChromeRing } from "./elaborationUtils";
import type { TokenContext } from "./tokenContext";
import {
  CANVAS_FRAME,
  orientDims,
  orientScales,
  orientTransform,
  orientView,
  yDirection,
  type AxisDirection,
  yFrameIn,
  type YFrame,
} from "./axisDirection";
import type { Token } from "./createName";
import type { ConstraintSpec } from "./constraints";
import { childRole, type SharingPlan } from "./constraints/compose";
import type { KeyedDomains } from "./keyedDomains";
import {
  chainOn,
  warnFlexibleSizes,
  warnLayout,
  type LayoutWarning,
} from "./layoutWarnings";
import { spacingOn, type GapConstraint } from "./constraints/gap";
import { relateEnv } from "./constraints";
import { applyRelationalZBelowDefaults } from "./constraints/relationalPaint";
import type { ResolvedConstraints } from "./_ref";
import { resolveRelateClauses, type RelateFn } from "./constraints/relate";
import { BBox, type BBoxKey, type BBoxConflict } from "./constraints/bbox";
import { numbers } from "./solver/arith";
import {
  assignPaletteColor,
  createGradientScale,
  type ColorConfig,
  type GradientScale,
} from "./colorSchemes";
import {
  checkLabelOptions,
  type LabelAccessor,
  type LabelOptions,
  type LabelPlacement,
  type LabelSpec,
} from "./labels/labelPlacement";
import type { HiddenLabels } from "./labels/placeStep";
import {
  isResolvedPattern,
  type PageBox,
  type PaintsFound,
  type PaintValue,
  type ResolvedPattern,
  type PalettePaint,
  type ScalePatterns,
} from "./paint";
import type { Swatch } from "./swatch";
import { withKindValues } from "./strategyKind";
import { packEnclose } from "d3-hierarchy";
import type { KeyCell } from "./cells";
import {
  boxOfDims,
  boxOutline,
  enclosingCircle,
  translateCircle,
  type Box,
  type Geometry,
  type Outline,
} from "./geometry";
import { maxOf, minOf } from "../util/arrays";

/** A color scale as a mark is drawn through it: the domain of its unit in
 *  the scope that owns it ({@link ColorDomain}) with one range, the range
 *  the nearest color statement around the mark gives (`resolveColorScale`).
 *  A categorical scale has a `color` Map, a continuous one a `scaleFn`
 *  over a numeric `domain`. Filled in place, so shapes read the one object
 *  at render time. */
export type ColorUnit = {
  /** A categorical scale's map from each value to its paint: a color, or a
   *  pattern from a palette of patterns. */
  color?: Map<any, PalettePaint>;
  /** Its range, a palette or a gradient. */
  colorConfig?: ColorConfig;
  scaleFn?: (v: number) => string;
  domain?: [number, number];
  fields?: Set<string>;
  /** The patterns built from the palette patterns `color` maps to, one per
   *  pattern value, laid out before anything lowers through the scale
   *  (`layoutPatterns`). */
  patterns?: ScalePatterns;
  /** Set when no value read from data reached the scale's domain, only
   *  values of a unit written by hand (`Tone("muted")`): the unit declared
   *  its values, and the scale gets no legend. */
  declared?: true;
  /** The names its domain's values answer to as a key of `scales`
   *  (`ColorDomain.names`): what `domain(name)` and a `scales` entry's
   *  `legend` match. */
  names?: ReadonlySet<string>;
  /** The type of the column the domain's first value was read from, so
   *  rows made of its values (`domain(name)`) read as that column does. */
  fieldType?: ColumnType;
};

/** The domain of a color scale: the values of one unit ({@link colorKey})
 *  in the color scope that owns it, in first-seen order, and the scales
 *  drawn over it, one per range its values are drawn with. Every range of
 *  one domain gives a value the same place: a palette the same slot, a
 *  gradient the same position. */
type ColorDomain = ColorValues & {
  /** The names its values answer to as a key of `scales` (`colorNames`):
   *  what a `scales` entry's `color` matches. */
  names: Set<string>;
  /** The scale drawn over it with each range, by the range's value
   *  ({@link rangeKey}), in first-seen order: ranges equal by value are
   *  one scale. */
  drawn: Map<string, ColorUnit>;
  /** Whether a value read from data reached it, not only values of a unit
   *  written by hand (`Tone("muted")`): a legend is drawn only for a scale
   *  whose domain came from data. */
  fromData?: boolean;
  /** Whether a value that is a literal color reached it ({@link
   *  isLiteralColor}), which is drawn as itself and so is not one of its
   *  `values`. */
  literalColors?: boolean;
  /** The type of the column its first value was read from. */
  fieldType?: ColumnType;
};

/** Ids for the parts of a range that have no value to compare (a
 *  function, a mark a pattern repeats): each compares by identity. */
const opaqueIds = new WeakMap<object, number>();
let nextOpaqueId = 0;
const rangeKeys = new WeakMap<object, string>();

/** A color range's value as a string, so two ranges stated apart compare
 *  equal when they state the same thing: a statement equal to the range it
 *  would inherit draws the same scale. A part with no plain value (a
 *  function, a pattern's mark) is compared by identity. */
const rangeKey = (range: ColorConfig): string => {
  let key = rangeKeys.get(range);
  if (key === undefined) {
    key = JSON.stringify(range, (_, v: unknown) => {
      const opaque =
        typeof v === "function" ||
        (typeof v === "object" &&
          v !== null &&
          !Array.isArray(v) &&
          Object.getPrototypeOf(v) !== Object.prototype &&
          Object.getPrototypeOf(v) !== null);
      if (!opaque) return v;
      let id = opaqueIds.get(v as object);
      if (id === undefined) opaqueIds.set(v as object, (id = nextOpaqueId++));
      return `#opaque${id}`;
    });
    rangeKeys.set(range, key);
  }
  return key;
};

/** Whether each string seen is a literal color, so a column of colors is
 *  parsed once per distinct value. */
const literalColors = new Map<string, boolean>();

/** Whether a value is written as a literal CSS color: it starts as a hex,
 *  `rgb` or `hsl` color does, and a hex one parses, so a category such as
 *  `"#1"` is not one. A named color (`"red"`) is not one either, since a
 *  column of categories may hold such words. Such a value is drawn as
 *  itself under every range: it never joins a color domain, so it takes no
 *  slot of a palette and no legend entry (`collectColorValues`), and a
 *  scale that misses a value draws it as it is (`resolveColorChannel`). */
const isLiteralColor = (color: unknown): boolean => {
  if (typeof color !== "string") return false;
  let known = literalColors.get(color);
  if (known === undefined) {
    // Only the hex form is checked by parsing: `rgb(` and `hsl(` take CSS
    // the parser does not read (`rgb(var(--brand))`), and no category is
    // written that way.
    known =
      color.startsWith("rgb") ||
      color.startsWith("hsl") ||
      (color.startsWith("#") && parseColor(color) !== undefined);
    literalColors.set(color, known);
  }
  return known;
};

/** The unit a color value comes from, which keys its scale within a scope
 *  (`GoFishNode.resolveColorScale`): the unit its column's type declares
 *  (by its name, or, for a unit of levels, by the levels, which compare by
 *  value since each column read from the wire has its own copy, #1197),
 *  else its column, since a bare column is its own unit (#1114). Values
 *  with no column (a function accessor, a hand-made `datum`) share the key
 *  "". */
const colorKey = (value: unknown): string => {
  if (!isValue(value)) return "";
  const type = getValueFieldType(value);
  if (type?.HasUnit !== undefined) return `unit:${type.HasUnit.unit}`;
  if (type?.HasLevels !== undefined)
    return `levels:${JSON.stringify(type.HasLevels.levels)}`;
  const field = getValueField(value);
  return field === undefined ? "" : `column:${field}`;
};

/** The values a color scale maps, in first-seen order (`seen` is their
 *  membership index), the columns they are read from, the levels each
 *  value's column declares (`HasLevels`), `undefined` for a column with
 *  none, and the value each value's column of numbers diverges from
 *  (`HasMidpoint` on a unit with no levels, `Trait.diverging(midpoint)`),
 *  `undefined` for a column with none. */
type ColorValues = {
  values: unknown[];
  seen: Set<unknown>;
  fields: Set<string>;
  orders: Set<HasLevels | undefined>;
  midpoints: Set<number | undefined>;
};

const emptyColorValues = (): ColorValues => ({
  values: [],
  seen: new Set(),
  fields: new Set(),
  orders: new Set(),
  midpoints: new Set(),
});

/** Whether a `scales` option states a range: an entry's or a kind key's
 *  `color`, or an entry's `font`. */
const statesRange = (scales: Scales | undefined): boolean =>
  typeof scales === "object" &&
  Object.values(scales).some(
    (entry) =>
      entry?.color !== undefined ||
      (entry as ScaleEntry | undefined)?.font !== undefined
  );

/** The `part` each of `statements` (nearest first) states in an entry one
 *  of `names` answers to, nearest first, at most one per statement: a
 *  field's own entry, never a kind key. */
function* partsAround<P extends "color" | "font">(
  statements: readonly Scales[],
  names: ReadonlySet<string>,
  part: P
): Generator<{ key: string; value: NonNullable<ScaleEntry[P]> }> {
  for (const scales of statements) {
    if (typeof scales !== "object") continue;
    for (const [key, entry] of Object.entries(scales)) {
      const value = (entry as ScaleEntry | undefined)?.[part];
      if (!isKindKey(key) && value !== undefined && names.has(key)) {
        yield { key, value: value as NonNullable<ScaleEntry[P]> };
        break;
      }
    }
  }
}

/** The font ranges already checked against the IR, so a range a theme
 *  states is checked once, not once per text it sizes. */
const checkedFonts = new WeakSet<object>();

/** The font ranges `statements` (nearest first) state in an entry one of
 *  `names` answers to, nearest first ({@link partsAround}). There is no
 *  kind key for a font. */
const fontRangesAround = (
  statements: readonly Scales[],
  names: ReadonlySet<string>
): FontRange[] => {
  const out: FontRange[] = [];
  for (const { key, value: font } of partsAround(statements, names, "font")) {
    if (!checkedFonts.has(font)) {
      Frontend.checkStrategy("Font", font, `scales.${key}.font`);
      checkedFonts.add(font);
    }
    out.push(font);
  }
  return out;
};

/** The statements every render is drawn inside, outermost: the light
 *  theme (`ast/theme.ts`), as if a chart around the render stated it. */
export const OUTERMOST_STATEMENTS: readonly Scales[] = [Theme.light];

/** Whether a domain holds numbers, which a gradient maps. */
const hasNumbers = (domain: Pick<ColorDomain, "values">): boolean =>
  domain.values.some((v) => typeof v === "number");

/**
 * The paint a value of a unit written by hand (`Tone("muted")`,
 * `isUnitValue`) is drawn with under `statements` (nearest first): the
 * range of its unit found as any value's is ({@link rangeAround}), at the
 * value's place among the levels the unit declares. A palette entry that
 * is itself such a value is resolved the same way, so
 * `Color.palette({ yes: Tone("accent") })` draws the theme's accent; a
 * loop is an error. Under a gradient the value is placed among the numbers
 * its unit declares; undefined when the unit declares none.
 */
const roleColor = (
  value: DatumValueImpl,
  statements: readonly Scales[],
  seen: readonly unknown[] = []
): PalettePaint | undefined => {
  const v: unknown = value.datum;
  if (isLiteralColor(v)) return v as string;
  const levels = (value.fieldType?.HasLevels?.levels ?? []).filter(
    (level) => !isLiteralColor(level)
  );
  const range = rangeAround(statements, {
    names: new Set(colorNames(value)),
    values: levels.length > 0 ? [...levels] : [v],
  });
  if (range._tag === "gradient") {
    // A hand-written value has no collected domain, so a gradient places
    // it among the numbers its unit declares.
    const numbers = levels.filter((l): l is number => typeof l === "number");
    if (typeof v !== "number" || numbers.length === 0) return undefined;
    return createGradientScale(range, [minOf(numbers), maxOf(numbers)])(v);
  }
  const i = Math.max(0, levels.indexOf(v as Level));
  const paint = assignPaletteColor(range, String(v), i);
  if (!isUnitValue(paint)) return paint;
  const key = `${(paint as DatumValueImpl).fieldType?.HasUnit?.unit}:${String(getValue(paint))}`;
  if (seen.includes(key))
    throw new Error(
      `[gofish] the color of ${key} refers back to itself through ` +
        `${seen.join(" -> ")}: a palette entry that is a value of a unit ` +
        `must reach a color.`
    );
  return roleColor(paint as DatumValueImpl, statements, [...seen, key]);
};

/** `range` with each palette entry that is a value of a unit written by
 *  hand replaced by the paint it resolves to under `statements`
 *  ({@link roleColor}), so the scale draws, and compares by, the paints
 *  its scope gives them. */
const resolveRoleEntries = (
  range: ColorConfig,
  statements: readonly Scales[]
): ColorConfig => {
  if (range._tag !== "palette" || typeof range.values === "string")
    return range;
  const values = range.values;
  const has = Array.isArray(values)
    ? values.some(isUnitValue)
    : Object.values(values).some(isUnitValue);
  if (!has) return range;
  const at = (p: PalettePaint): PalettePaint =>
    isUnitValue(p)
      ? (roleColor(p as unknown as DatumValueImpl, statements) ?? "none")
      : p;
  return {
    ...range,
    values: Array.isArray(values)
      ? values.map(at)
      : Object.fromEntries(Object.entries(values).map(([k, p]) => [k, at(p)])),
  };
};

/** The color range `statements` (nearest first, the theme outermost,
 *  `OUTERMOST_STATEMENTS`) give the values of `domain`: the nearest that
 *  states a `color` in an entry its values answer to, else the nearest that
 *  states one for its kind of values (`continuous` for a domain with
 *  numbers, `discrete` for any other). A field's own entry comes before
 *  every kind key, however near. A gradient maps numbers, so over a domain
 *  with none it is passed over. The outermost theme states both kind keys,
 *  so every domain finds one. */
const rangeAround = (
  statements: readonly Scales[],
  domain: Pick<ColorDomain, "names" | "values">
): ColorConfig => {
  const numbers = hasNumbers(domain);
  for (const { value } of partsAround(statements, domain.names, "color"))
    if (numbers || (value as ColorConfig)._tag !== "gradient")
      return value as ColorConfig;
  const kind = numbers ? "continuous" : "discrete";
  for (const scales of statements) {
    const color = typeof scales === "object" ? scales[kind]?.color : undefined;
    if (color !== undefined) return color;
  }
  throw new Error(
    `[gofish] no statement around a mark states a ${kind} color; the ` +
      `outermost theme states both.`
  );
};

/** Throw when a field's own entry states a color for a field whose values
 *  are all literal colors: they are drawn as themselves ({@link
 *  isLiteralColor}), so the range would draw nothing. */
const checkLiteralColorField = (
  statements: readonly Scales[],
  domain: ColorDomain
): void => {
  if (!domain.literalColors || domain.values.length > 0) return;
  for (const { key } of partsAround(statements, domain.names, "color"))
    throw new Error(
      `[gofish] scales.${key} states a color, but the values of \`${key}\` ` +
        `are colors and are drawn as themselves: delete scales.${key}.color.`
    );
};

/** The scale drawn over `domain` with `range`, made the first time a mark
 *  is drawn with it and added to `found`. A palette gives each value its place in the domain: its values in
 *  first-seen order, or in the order of their columns' levels when every
 *  value comes from a column with declared levels and those levels are the
 *  same list, so the legend follows the order the column types declare. A
 *  gradient's `scaleFn` is made once the
 *  keyed domains are built (`GoFishNode.fitColorDomains`). */
const drawnScale = (
  domain: ColorDomain,
  config: ColorConfig,
  found: PaintsFound
): ColorUnit => {
  const key = rangeKey(config);
  const known = domain.drawn.get(key);
  if (known !== undefined) return known;
  const unit: ColorUnit = {
    fields: new Set(domain.fields),
    names: domain.names,
    fieldType: domain.fieldType,
    ...(domain.fromData ? {} : { declared: true as const }),
  };
  unit.colorConfig = config;
  if (config._tag !== "gradient") {
    // Levels compare by value: each column read from the wire has its own
    // copy of its unit's levels.
    // TODO(#996): a default diverging palette for a column with
    // HasMidpoint, neutral at the midpoint.
    const { orders, values } = domain;
    const [order] = orders;
    const oneOrder =
      order !== undefined &&
      [...orders].every(
        (o) =>
          o !== undefined &&
          o.levels.length === order.levels.length &&
          o.levels.every((level, i) => level === order.levels[i])
      );
    const ordered = oneOrder
      ? orderByLevels([...domain.fields].join(", "), order, values)
      : values;
    const color = (unit.color = new Map());
    ordered.forEach((value, i) =>
      color.set(value, assignPaletteColor(config, String(value), i))
    );
  }
  domain.drawn.set(key, unit);
  found.scales.push(unit);
  return unit;
};

/** A data-valued paint: a color read from data, which a color scale
 *  maps. */
export type DataPaint = Exclude<MaybeValue<string>, string>;

export type RenderSession = {
  tokenContext: TokenContext;
  /** The straightline spec this render lays out (`choice/firstFit.ts`): the
   *  one its tree was built as, which a choice made during layout (a label
   *  row of `label.angle: "auto"`) is added to. */
  straightline?: Straightline;
  /** The chart's interaction runtime, in a live chart: what the steps of its
   *  last run gave (`interaction/steps.ts`), and what the inputs a spec
   *  function reads during layout register with
   *  (`interaction/resolveContext.ts`). */
  registrar?: Registrar;
  /** The axes whose category labels `label.angle: "auto"` hid in this render,
   *  and the field each labels (`axes/autoLabelAngle.ts`). */
  hiddenLabelRows?: Map<0 | 1, string | undefined>;
  /** The ticks of each numeric axis elaborated in this render, thinned once
   *  the layout has placed them (`axes/thinTicks.ts`). */
  tickRows?: TickRow[];
  /** The render's union-find of unknown units (measure.ts): the unit
   *  variable of each quantity and what it is bound to, for the whole
   *  figure. Created on first use by the type walk
   *  (`resolveUnderlyingSpace`). */
  units?: Units;
  /** Set by the lower emit driver (`lowerToDisplayList`) for the duration of a
   *  lowering walk: the map from layout pixels to canvas pixels (the gutter
   *  offset) every `lower` body uses. */
  toPixel?: ToPixel;
  /** Set by the lower emit driver with `toPixel`: what each node that has
   *  lowered so far in the walk drew, as `INTERNAL_lower` returned it. A
   *  label under a coordinate transform reads its mark's here, to place
   *  itself against what the mark drew (`labels/labelNode.tsx`). */
  drawn?: WeakMap<GoFishNode, DisplayList.PaintItem[]>;
  /** Set by a coordinate space while its content lowers: the ids of
   *  the nodes it leaves undrawn, with their subtrees, and of the rows it
   *  leaves out of a node that holds several (`GoFishNode.rowId`), because they lie past its frame
   *  or face away from the reader. A label placed against its mark draws
   *  nothing when its mark is among them (`labels/labelNode.tsx`); a mark
   *  that draws nothing of its own (a blank, a hidden mark) is not. */
  culled?: ReadonlySet<string>;
  /** The σ-scope registry: the one place σ / posScale is derived,
   *  shared by every scope root in this render. Created on first use
   *  (`getScopeRegistry`). */
  scopes?: ScopeRegistry;
  /** The render's measure-keyed domains (#1114, `keyedDomains.ts`): per
   *  space root, axis and unit, the domain every sized node of that unit
   *  maps into its size, and whether an axis is drawn over it. Built once
   *  by `layout`, after the type walk and before chrome and labels are
   *  elaborated; the rewrites read it and never rebuild it. Its demand half
   *  is refreshed once the axes are assigned. */
  keyedDomains?: KeyedDomains;
  /** Labels the label chooser hid in this render, per `.label()` call, for
   *  the one note the render prints (`labels/placeStep.ts`). */
  hiddenLabels?: HiddenLabels;
  /** What layout found and drew through anyway (`layoutWarnings.ts`):
   *  fixed parts larger than their slot, a drawing past the canvas. */
  warnings?: LayoutWarning[];
  /** What the checks that read the data's merges found (`diagnostics.ts`,
   *  `merge.ts`): the notes of every node built for the render
   *  (`GoFishNode.notes`) and of the walk's sums, and an error that was
   *  thrown during layout. Under the `strict` render option a note throws.
   *  The value `render` returns exposes the list (`View.diagnostics`). */
  diagnostics?: Diagnostics;
  /** The layers whose claim walk found ink children (`ClaimWalk.ink`), so
   *  the render looks for what is drawn past the root's box only where
   *  there is some (`drawnOverflow` in gofish.tsx). */
  inkLayers?: Set<GoFishNode>;
  /** Whether a node laid out draws an outline past its box
   *  (`GoFishNode.strokeOverhang`), so the render looks for it too. */
  outlined?: boolean;
  /** The render's own size per axis (`render(el, { w, h })`), undefined on
   *  an axis it does not size: the room of the render root (#1176 step 6),
   *  which a percent there is laid out in. */
  canvas?: [number | undefined, number | undefined];
  /** The `scales` of the render root, which `layout` takes off the root: the
   *  scope that owns every unit no chart inside it does. */
  scales?: Scales;
};

/** How far an outline of `stroke` color and `strokeWidth` is drawn past the
 *  geometry it strokes, on every side: half its width, for a stroke centered
 *  on the edge, or 0 where none is drawn (no width, or the color `"none"`).
 *  A shape passes it as its `strokeOverhang`. */
export const outlineOverhang = (
  stroke: unknown,
  strokeWidth: unknown
): number =>
  typeof strokeWidth === "number" &&
  strokeWidth > 0 &&
  stroke !== "none" &&
  stroke !== "transparent"
    ? strokeWidth / 2
    : 0;

/** What a node's own data size is on one axis (#972): a length of the
 *  space, a glyph size (`GoFishNode.isGlyph`), or a size an aspect lock
 *  derives from a length of the other axis where the node is placed at a
 *  datum in another unit, which claims nothing there. */
type SizeKind = "length" | "glyph" | "follows";

/** The claim walk's memos of a node (`GoFishNode._claimMemo`), cleared with
 *  its claims. */
type ClaimMemo = {
  /** Per axis, {@link GoFishNode.carriesData}. */
  carriesData: [boolean | undefined, boolean | undefined];
  /** Per axis, {@link GoFishNode.sharesRoom}. */
  sharesRoom: [boolean | undefined, boolean | undefined];
  /** Per axis, whether the node fills the room it is given
   *  ({@link GoFishNode.fillsRoom}); set with its claim. */
  fills?: [boolean, boolean];
  /** Per axis, whether a room it is given reaches something that fills
   *  it ({@link GoFishNode.readsRoom}); set with its claim. */
  reads?: [boolean, boolean];
  /** Per axis, whether its claim is one share of the scope around it, a σ
   *  weight ({@link GoFishNode.isShare}); set with its claim. */
  shares?: [boolean, boolean];
  /** Per axis, its claim where it takes its range from the siblings it
   *  owns a scale across ({@link GoFishNode.rangeOf}); set with its
   *  claim. */
  ranges?: Size<Extent | undefined>;
  /** A layer's plan per axis ({@link ClaimWalk.plan}); set with its
   *  claim. */
  plans: [LayerPlan | undefined, LayerPlan | undefined];
  /** Per axis, its own size as a length laid out in its room
   *  ({@link GoFishNode.ownLength}), once read. */
  lengths: [Pwl.Value | undefined, Pwl.Value | undefined];
  /** Per constraint and axis, the gap it lays out between its parts
   *  ({@link GoFishNode.gapOf}), once read. */
  gaps: Map<GapConstraint, [Pwl.Value | undefined, Pwl.Value | undefined]>;
  /** Per axis, its chains with members that have no size of their own
   *  (`chainsOf` in `layer`), once read. */
  chains: [ChainMembers[] | undefined, ChainMembers[] | undefined];
  /** Per axis, the key of its unit ({@link GoFishNode.unitKeyAt}), once
   *  read. */
  unitKeys?: [string | undefined, string | undefined];
  /** Per axis, what its own size is ({@link GoFishNode.sizeKind}), once
   *  read. */
  sizeKinds?: [SizeKind, SizeKind];
};

/** One chain of a layer along an axis (a `distribute` there): its members
 *  with no size of their own, each with its weight in the slack
 *  (`chainsOf` in `layer`). */
export type ChainMembers = { child: number; weight: number }[];

const freshClaimMemo = (): ClaimMemo => ({
  carriesData: [undefined, undefined],
  sharesRoom: [undefined, undefined],
  plans: [undefined, undefined],
  lengths: [undefined, undefined],
  gaps: new Map(),
  chains: [undefined, undefined],
});

/** What the claim walk reads of a layer (`GoFishNode.claimWalk`). */
export type ClaimWalk = {
  /** Per axis, the indices of its children that are ink there
   *  (`placeByClaims`), which its claim and box leave out. */
  ink: [Set<number>, Set<number>];
  /** Per axis, the indices of its children that are dressing there
   *  (`placeByClaims`): they take room, but are no part of its plot. */
  dressing: [Set<number>, Set<number>];
  /** Its plan on `axis` (`buildPlan`): where its constraints place each
   *  of its children in its frame, and its claim, the envelope of them.
   *  A node deep inside it that a ref or
   *  a label reads lands where the plans compose (`planPlacement`). */
  plan: (axis: 0 | 1) => LayerPlan | undefined;
  /** The literal pixel its own start places it at in its parent on `axis`
   *  (undefined for none: its parent places it). */
  literalStart: (axis: 0 | 1) => number | undefined;
  /** How it seats its children, read by the placement walk through it
   *  (`planPlacement`): per axis, by child index (`indexOfChild`), the
   *  constraints that act on it there, and the literal seats its
   *  constraints pin, by key (`literalSeats`; a direct operand's key is its
   *  child's uid). */
  seating: () => {
    acting: [Map<number, ConstraintSpec[]>, Map<number, ConstraintSpec[]>];
    seats: Map<string, [number | undefined, number | undefined]>;
  };
  /** Per axis, its own size there: pixels, a data value, or undefined. A
   *  size of its own makes it a σ-scope of its own there. */
  ownSize: (axis: 0 | 1) => MaybeValue<number> | undefined;
  /** Per axis, by child index, the space each child is in in this layer,
   *  as its type pass infers it: the layer's space is the collection of
   *  them, and its axes attach to the parts that are continuous or
   *  ordinal (`ClaimChild.part`). */
  parts: (axis: 0 | 1) => readonly UnderlyingSpace[] | undefined;
};

export type Placeable = {
  dims: Dimensions;
  /** How many rows it is drawn for, and one row's box, where `dims` is the
   *  box around all of them ({@link GoFishNode.rowCount}). */
  rowCount: number;
  rowDims: (row: number) => Dimensions;
  /** The node's shape in its LOCAL layout frame (see {@link GeometryFn}).
   *  Available only after layout. */
  geometry: () => Geometry;
  /** Placement state; `translate[i] === undefined` means "parent may place
   *  me". Exposed so the `baseline` align anchor can read a target's origin. */
  transform?: Transform;
  /** The node's origin (`baseline`) as a ledger projection — `transform.translate`
   *  where written, else derived from the ledger. The `baseline`
   *  align anchor reads this so it survives retiring the translate writes; `ref`
   *  stand-ins omit it (they keep a computed `transform`). */
  projectedTranslate?: (dir: Direction) => number | undefined;
  /** Coordinate of one box anchor in the node's local frame. Placement solving
   *  uses this to express every anchor as `absoluteMin + constant`, including
   *  `baseline` for asymmetric boxes such as text and negative bars. */
  localAnchor?: (axis: FancyDirection, anchor: Anchor) => number | undefined;
  /** Where one of its spans lies in its local frame, when that is not its
   *  whole box (see `GoFishNode.localSpan`): its plot, which a chain lays
   *  its parts by, or its box without its dressing, which chrome is laid
   *  beside. */
  localSpan?: (span: LocalSpan, axis: 0 | 1) => [number, number] | undefined;
  place: (axis: FancyDirection, value: number, anchor?: Anchor) => void;
  /** Write an axis extent from owned bbox keys (the size-setting primitive
   *  — `span` and an authoritative `position` pin go through it). Optional
   *  because not every placeable shape implements it (a `ref` stand-in doesn't);
   *  it is only ever invoked on real `GoFishNode` constraint targets. */
  setExtent?: (
    axis: FancyDirection,
    owned: Partial<Record<BBoxKey, number>>,
    owner?: string
  ) => void;
  /** Authoritative override pin: land `anchor` at `value`, rebuilding the
   *  ledger when the axis already self-placed (the write-once `place()` can't).
   *  Handles `baseline` too, so a scatter override never bypasses the ledger.
   *  Optional for the same reason as `setExtent` (a `ref` stand-in omits it). */
  pinAnchor?: (axis: FancyDirection, value: number, anchor: Anchor) => void;
  /** Write ONLY this axis's size, leaving position untouched (#726, align
   *  `"size"`) — the genuinely rank-1 sibling of `setExtent`'s rank-2 write
   *  (which requires ≥2 keys and refuses a lone `size`, since that alone
   *  can't determine a position; here that's the point). Optional for the
   *  same reason as `setExtent`/`pinAnchor`. */
  setSizeOnly?: (axis: FancyDirection, size: number, owner?: string) => void;
  /** This target's resolved {@link UnderlyingSpace} on `dir`, when known — the
   *  unbound-target test for align `"span"`/`"size"` (#726): `isUNDEFINED` on
   *  this means the target has no intrinsic size/position on that axis (a bare
   *  `rect({})`), so the size cell is free for the constraint to own. Optional
   *  for the same reason as the other constraint write hooks. */
  spaceOn?: (dir: Direction) => UnderlyingSpace | undefined;
};

/** Place a child's baseline at `(0, 0)` on whichever axes it hasn't already
 *  resolved a position for — the "fresh vs. already-placed" child rule of an
 *  operator that lays out already-placed operands (e.g. a `ref` whose
 *  translate was reconciled against its LCA during its own `layout()`)
 *  alongside fresh ones, with no frame to seat them in (`enclose`,
 *  `position`). `dims[axis].min === undefined` IS that placed/unplaced
 *  signal (see `combineDims`): a fresh node reports an undefined translate
 *  until placed, while an already-placed node (a ref, or any other
 *  initially-placed target — see `isInitiallyPlaced` in
 *  `constraints/placementLowering.ts`, the same rule) already has a
 *  determined `min`, so re-placing it here would be a no-op-that-should-be —
 *  except `GoFishRef.place()` has no ledger to make that a true no-op, so it
 *  must not be called at all in that case. `layer` applies the same test
 *  when it seats the children its constraints left unplaced (`seatChild`). */
export function placeUnplacedChild(child: Placeable): void {
  if (child.dims[0].min === undefined) child.place("x", 0, "baseline");
  if (child.dims[1].min === undefined) child.place("y", 0, "baseline");
}

// `scales` is the per-axis data→pixel affine scale handed down (the single
// {@link AxisScale} carrier: `sigma` = pixels-per-data-unit for size, `map` =
// the anchored data→pixel map). A node MUST NOT mutate this array: a sized
// node that solves a σ of its own (see layer.tsx) copies into a fresh array
// and passes that down — never writing back to the parent's, so a solved σ
// can't leak to the node's siblings.
//
// A layout runs in the node's AXIS ORDER (`axisDirection.ts`): the scale it
// receives, the children it reads and places, and the box and translate it
// returns all run along the node's own direction. `GoFishNode.layout` stores
// the result in pixels. Geometry a node keeps for its `lower` (in
// `renderData` or a closure) stays in that axis order too: `lower` maps it to
// pixels through its `local` map, the one place it is reflected.
//
// `intrinsicDims` is the node's box in its own frame, with no translate
// applied; `transform.translate` is its offset in the parent's frame. `dims`
// composes the two exactly once (`combineDims`), so a layout must never fold
// its translate into `intrinsicDims.min` too (#755).
//
// `shape` is the shape of the space proposed (#1222, `geometry/ring.ts`): a
// convex ring inside the box `[0, w] × [0, h]` of `size`, in the node's axis
// order, or undefined for the box itself. A node that fills its space (a
// `tile`, a `region`) fills it, and hands its children the shapes it cuts
// it into; any other node reads only `size`.
//
// `row` is the row of its data the mark is laid out for (`rowCount`): the
// layout of a mark that can hold rows reads each channel in that row (`at`
// in `columns.ts`) and runs once per row. It is 0 for every other node.
export type Layout = (
  size: Size,
  scales: Size<AxisScale | undefined>,
  children: readonly GoFishAST[],
  node: GoFishNode,
  shape: Ring | undefined,
  row: number
) => { intrinsicDims: FancyDims; transform: FancyTransform; renderData?: any };

/** Map a layout pixel (y-down, layout origin) to a final absolute canvas
 *  pixel: the gutter offset, or a boundary's own frame shift. Set once per emit
 *  on the render session. */
export type ToPixel = (p: [number, number]) => [number, number];

/**
 * Lower a node into a fragment of the display-list IR — each shape/operator owns
 * its `lower`, and the display list is the union of every node's fragment,
 * painted by a single backend (no per-shape SVG). `children` are the
 * already-lowered child items (empty for a boundary, which re-walks its own
 * subtree); `toPixel` carries the viewport offset. `local` maps a point the
 * node kept in its own local frame and axis order (see {@link Layout}) to a
 * layout pixel: the node's translate plus `(x, direction · y)`.
 */
export type Lower = (
  {
    intrinsicDims,
    transform,
    renderData,
    coordinateTransform,
    toPixel,
    local,
    pageBox,
  }: {
    intrinsicDims?: Dimensions;
    transform?: Transform;
    renderData?: any;
    coordinateTransform?: CoordinateTransform;
    toPixel: ToPixel;
    local: ToPixel;
    /** The node's box as it is drawn on the page ({@link pageBoxOf}),
     *  computed on first call: a pattern anchored to the box reads it, as
     *  the node's `effect` does for its filter region. */
    pageBox: () => PageBox;
    /** The page box of what the node draws, when that is not its layout
     *  box: the bounds of `points` (where its parent placed them: the
     *  `intrinsicDims` frame plus its translate) on the page, as `pageBox`
     *  maps its layout box, read once on first call. A box-anchored paint
     *  starts at the corner of the box a shape draws, so a shape that draws
     *  inside its layout box (an inset `rect` or `region`, a ribbon drawn
     *  in by its `inset`) resolves its paints over this box. */
    toPageBox: (
      points: () => readonly (readonly [number, number])[]
    ) => () => PageBox;
    /** The row drawn: a mark's `lower` runs once per row it holds
     *  ({@link GoFishNode.rowCount}), with that row's box as
     *  `intrinsicDims`. */
    row: number;
  },
  children: DisplayList.DisplayItem[],
  node: GoFishNode
) => DisplayList.PaintItem[];

/**
 * How a shape draws a row as one plain rect or ellipse, which lets a mark
 * that holds many rows ({@link GoFishNode.rowCount}) lower to one item
 * (`RowsItem`). The shape's own `lower` draws a mark of one row with the same
 * `box`.
 */
export type RowShape = {
  shape: DisplayList.RowsItem["shape"];
  /** The corner radii of every rect. */
  rx?: number;
  ry?: number;
  /** The box drawn for a row whose own box is `dims`, in pixels: a rect's
   *  corner and size, an ellipse's center and radii. Undefined where the
   *  space bends the shape into a path. */
  box: (
    dims: Dimensions,
    transform: Transform | undefined,
    space: CoordinateTransform | undefined,
    toPixel: ToPixel
  ) => readonly [number, number, number, number] | undefined;
  /** The style of each row. */
  style: (
    node: GoFishNode,
    pageBox: () => PageBox
  ) => OverRows<DisplayList.Style>;
};

/** See {@link GoFishNode.measuredBox}. */
export type MeasuredBox = (
  axis: 0 | 1,
  row: number
) => { min: number; size: number };

/** Where the rows of a node are drawn, as `lower` is told it for one row, and
 *  the rows to draw, in paint order. */
export type RowsFrame = {
  rows: readonly number[];
  transform: Transform | undefined;
  space: CoordinateTransform | undefined;
  toPixel: ToPixel;
};

/** An item that draws many rows, without what every one has of its node. */
type InstancesDrawn<T> = T extends DisplayList.InstancesItem
  ? Omit<T, "rows" | "id" | "role" | "datum" | "title">
  : never;

/** The rows of a node as one item: which it draws, what the drawing reads
 *  besides the frame and the rows' boxes (`interaction/steps.ts`), and the
 *  drawing, undefined when some row needs an item of its own. */
export type RowsTogether = {
  rows: readonly number[];
  given: object;
  draw: () => InstancesDrawn<DisplayList.InstancesItem> | undefined;
};

/** How a node draws the rows it holds as one item, undefined where each needs
 *  its own. Its `lower` draws a row by itself the same way. */
export type LowerRows = (
  node: GoFishNode,
  frame: RowsFrame,
  pageBox: () => PageBox
) => RowsTogether | undefined;

/** A `chart`'s or a `layer`'s `background` as written: the paint of the
 *  page under its whole box, or a record of that paint and how many pixels
 *  past the box the page reaches on each side (`padding`, default 0). */
export type Background = PaintValue | { fill: PaintValue; padding?: number };

/** A `chart`'s or a `layer`'s `background` as a node holds it: the paint of
 *  the page under its whole box, and how many pixels past the box the page
 *  reaches on each side. */
export type Page = { fill: PaintValue; padding: number };

/** The patterns `nodes` paint with, each before the ones its unit paints
 *  with. */
const patternsOf = (nodes: readonly GoFishNode[]): ResolvedPattern[] =>
  nodes.flatMap((n) =>
    n.patterns.flatMap((p) => [p, ...p.unit.patternsUnder()])
  );

/** The paints and patterns of a node that has none, shared. */
const NO_PAINTS: readonly (PaintValue | undefined)[] = Object.freeze([]);
const NO_PATTERNS: readonly ResolvedPattern[] = Object.freeze([]);

/** `node`'s box as it is drawn on the page when it is placed at
 *  `transform` (one row's, when `row` is given): where its space draws it
 *  ({@link GoFishNode.boxDrawnBy}), when it is in one, then `toPixel`. */
function pageBoxOf(
  node: GoFishNode,
  transform: Transform | undefined,
  coordinateTransform: CoordinateTransform | undefined,
  toPixel: ToPixel,
  row?: number
): PageBox {
  if (coordinateTransform !== undefined) {
    const b = node.boxDrawnBy(
      coordinateTransform.transform,
      displayTranslate(transform),
      row
    );
    return pixelBox([b.minX, b.minY], [b.maxX, b.maxY], toPixel);
  }
  const [x, y] = displayDims(node.localRowDims(row), transform);
  return placedPageBox(
    [
      [x.min, y.min],
      [x.min + x.size, y.min + y.size],
    ],
    undefined,
    toPixel
  );
}

/** The color that stands for one row of a mark ({@link GoFishNode.color}). */
type RowColor = MaybeValue<string> | undefined;

/** The bounds of points in the frame a node's parent placed it in, on the
 *  page: through the coordinate transform, when there is one, then
 *  `toPixel`. */
function placedPageBox(
  placed: readonly (readonly [number, number])[],
  coordinateTransform: CoordinateTransform | undefined,
  toPixel: ToPixel
): PageBox {
  const { minX: x0, maxX: x1, minY: y0, maxY: y1 } = ringExtent(placed);
  const b =
    coordinateTransform === undefined
      ? { minX: x0, maxX: x1, minY: y0, maxY: y1 }
      : computeTransformedBoundingBox(x0, x1, y0, y1, coordinateTransform);
  return pixelBox([b.minX, b.minY], [b.maxX, b.maxY], toPixel);
}

/**
 * A node's shape queries (see `geometry/index.ts`), computed from its laid-out
 * state. The result is in the node's LOCAL layout frame: the frame of
 * `intrinsicDims`, with no translate applied. `box` must equal
 * `intrinsicDims` as a box, and the shape a query describes must lie inside
 * that box. Called lazily, at most once per layout, by
 * {@link GoFishNode.geometry}.
 */
export type GeometryFn = (
  laidOut: {
    intrinsicDims: Dimensions;
    transform?: Transform;
    renderData?: any;
    /** The row whose shape it is ({@link GoFishNode.rowCount}). */
    row: number;
  },
  children: readonly GoFishAST[],
  node: GoFishNode
) => Omit<Geometry, "outline"> & Partial<Pick<Geometry, "outline">>;

/** Where `child` sits in `node`'s frame: its translate, read when a geometry
 *  query moves the child's shape into the node's frame. A child not placed
 *  yet has no position there, so that is a loud error. */
export const placedTranslate = (
  child: GoFishAST,
  node: GoFishNode
): [number, number] => {
  const tx = child.projectedTranslate(0);
  const ty = child.projectedTranslate(1);
  if (tx === undefined || ty === undefined)
    throw new Error(
      `[gofish] geometry(): a child of ${node.type} was not placed, so ` +
        `its position in the ${node.type}'s frame is unknown`
    );
  return [tx, ty];
};

/** The geometry a node has when its definition supplies none. A leaf answers
 *  only `box`. A node with children also answers `enclosingCircle`, lazily: the
 *  smallest circle around its children's enclosing circles, each moved by the
 *  child's translate into this node's frame. */
export const defaultGeometry: GeometryFn = (
  { intrinsicDims },
  children,
  node
) => {
  const box = boxOfDims(intrinsicDims, node.type);
  if (children.length === 0) return { box };
  return {
    box,
    enclosingCircle: () => {
      const circles = children.map((child) => {
        const c = translateCircle(
          enclosingCircle(child.geometry()),
          placedTranslate(child, node)
        );
        return { x: c.cx, y: c.cy, r: c.r };
      });
      const e = packEnclose(circles);
      return { cx: e.x, cy: e.y, r: e.r };
    },
  };
};

/** The shape of a mark that holds rows ({@link GoFishNode.rowCount}): its
 *  rows' shapes together, all in the mark's own frame. */
const joinedGeometry = (rows: readonly Geometry[]): Geometry => {
  const box = { min: [...rows[0].box.min], max: [...rows[0].box.max] } as Box;
  for (const { box: b } of rows)
    for (const axis of [0, 1] as const) {
      box.min[axis] = Math.min(box.min[axis], b.min[axis]);
      box.max[axis] = Math.max(box.max[axis], b.max[axis]);
    }
  return {
    box,
    enclosingCircle: () => {
      const e = packEnclose(
        rows.map((g) => {
          const c = enclosingCircle(g);
          return { x: c.cx, y: c.cy, r: c.r };
        })
      );
      return { cx: e.x, cy: e.y, r: e.r };
    },
    outline: (tolerance) => rows.flatMap((g) => g.outline(tolerance)),
  };
};

export type ResolveUnderlyingSpace = (
  childSpaces: Size<UnderlyingSpace>[],
  childNodes: readonly (GoFishNode | GoFishRef)[],
  /** This node's positioning constraints. `position` constraints contribute a
   *  POSITION-domain fragment to the resolved space (see `layer.tsx`). */
  constraints: readonly ConstraintSpec[],
  /** For a mark that holds rows ({@link GoFishNode.rowCount}), the one row
   *  whose space is asked for; all of them when it is left out. */
  row?: number
) => FancySize<UnderlyingSpace>;

/**
 * A node's sharing rule (#1114): which of its children share each axis, as a
 * {@link SharingPlan}. Like the type hook, each node type has its own rule,
 * and it reads only the node's children and constraints (and the node's own
 * options), never a type or a claim. Optional: a node without a rule lets
 * every child share both axes, as a layer with no constraints does. The
 * keyed domains (`keyedDomains.ts`) and the layer's own union read it, and
 * `GOFISH_DUMP_SHARING` prints it.
 */
export type ResolveSharing = (
  childNodes: readonly (GoFishNode | GoFishRef)[],
  constraints: readonly ConstraintSpec[]
) => SharingPlan;

/** Every child in the own set on both axes, nothing nested. */
export const shareAll: ResolveSharing = (childNodes) => ({
  sets: [childNodes.map(() => 0), childNodes.map(() => 0)],
  nested: [new Set(), new Set()],
});

/** Every child in a set of its own on both axes, nested in a frame of its
 *  own, its tile, which is its room (a `tile`). */
export const nestEach: ResolveSharing = (childNodes) => {
  const sets = childNodes.map((_, i) => i + 1);
  const all = () => new Set(childNodes.map((_, i) => i));
  return {
    sets: [sets, [...sets]],
    nested: [all(), all()],
    rooms: [all(), all()],
  };
};

/**
 * Whether `parent`'s child `i` is placed by its own data on `axis`: its
 * type there has a pinned origin (its data says where it is: a rect with a
 * data `x` and `x2`, a `region` in its cell, a polygon of data points, or a
 * layer of such marks), it is in `parent`'s own set, and `parent`'s type
 * there is pinned too, so `parent` has a frame of that data and the child
 * maps its data through it. It sits where its frame seats it (data 0 at
 * the frame's), and nothing in `parent` moves it: no constraint
 * (`placeByClaims`), and no cell, which it is in already
 * ({@link GoFishNode.givenRoom}). A free child (a bar's data height) still
 * waits to be placed, and so does a child with no origin (a group a middle
 * align made), whose data gives it a width but no place.
 *
 * A parent whose own constraints dropped its children's data positions has
 * no such frame: a `middle` align over pinned children (a streamgraph's
 * centered stacks) composes them to a type with no origin (`"none"`), so
 * each child is placed by the align, not by its data. A `middle` align of a
 * pinned child with a node that has no data (a `region` and its text)
 * keeps the parent pinned, and the region stays where its data puts it.
 *
 * The one rule for "placed by its own data": the claim walk, layout and the
 * sharing of rooms all read it.
 */
export const placedByOwnData = (
  parent: GoFishNode,
  i: number,
  axis: 0 | 1
): boolean =>
  parent.sharing().sets[axis][i] === 0 &&
  originIs(parent.resolveUnderlyingSpace()[axis], "pinned") &&
  originIs(spaceInParent(parent.children[i], axis), "pinned");

/** The type `child` brings its parent on `axis`: its own, or, for a glyph,
 *  the point its data places it at ({@link GoFishNode.spaceInParent}). */
export const spaceInParent = (
  child: GoFishAST,
  axis: 0 | 1
): UnderlyingSpace =>
  child instanceof GoFishNode
    ? child.spaceInParent(axis)
    : child.resolveUnderlyingSpace()[axis];

/** `root` and the nodes below it, breadth first (a leaf of the module
 *  graph, so the interaction runtime can walk a tree without importing the
 *  operators): every node at one depth
 *  before any deeper one. */
export function* breadthFirst(root: GoFishNode): Generator<GoFishNode> {
  const queue: GoFishNode[] = [root];
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    yield n;
    for (const c of n.children) if (c instanceof GoFishNode) queue.push(c);
  }
}

/** The glyph units of each scale scope in the tree under `root`, by the
 *  node that owns the scope (`GoFishNode.glyphUnitsIn`, #972): every unit
 *  some node there gives a size in where a datum in another unit places
 *  it (`GoFishNode.seedGlyphUnits`). */
const collectGlyphUnits = (root: GoFishNode): Map<GoFishNode, UnitVar[]> => {
  const byScope = new Map<GoFishNode, UnitVar[]>();
  for (const n of breadthFirst(root)) n.seedGlyphUnits(byScope);
  return byScope;
};

/**
 * A node's size-claim hook: its per-axis {@link Extent} (undefined on an axis
 * whose type is not continuous). It runs in its own walk, after every type is
 * resolved, so it may read the node's own resolved `spaces` and its children's
 * types as well as the children's claims. The type hook
 * ({@link ResolveUnderlyingSpace}) receives no claims at all, so the
 * dependency runs one way: claims may read types, types never read claims.
 * Optional: a node that adds no pixel overhead claims what its types imply
 * ({@link impliedExtents}).
 */
export type ResolveExtent = (
  childExtents: Size<Extent | undefined>[],
  childSpaces: Size<UnderlyingSpace>[],
  spaces: Size<UnderlyingSpace>,
  childNodes: readonly (GoFishNode | GoFishRef)[],
  constraints: readonly ConstraintSpec[],
  /** As in {@link ResolveUnderlyingSpace}. */
  row?: number
) => Size<Extent | undefined>;

/** Depth of type-hook calls in progress. A claim walk started from inside a
 *  type hook throws: types never read claims. */
let typeWalkDepth = 0;

/** Dev gate: set `GOFISH_CONFLICT_CHECK=1` to surface
 *  OVER-DETERMINATION the `BBox` ledger detects but the placement commit silently
 *  absorbs — a single owner writing inconsistent keys on an axis (the
 *  authority-independent half of "conflicts → named"). Off / zero-cost in prod. */
const CONFLICT_CHECK = envFlag("GOFISH_CONFLICT_CHECK");

const _conflicts = new Set<string>();
/** Report a `BBox` over-determination (a box key pinned inconsistent with the
 *  already-determined axis), once per (type, axis, key). The placement pass's
 *  "named conflict instead of silent last-writer-wins" — for the single-owner
 *  case; cross-constraint authority is the open fork (#583). */
const reportConflict = (type: string, dir: 0 | 1, c: BBoxConflict): void => {
  const key = `${type}|${dir}|${c.key}`;
  if (_conflicts.has(key)) return;
  _conflicts.add(key);
  console.warn(
    `[bbox-conflict] ${type} axis ${dir} ${c.key}: asserted=${c.asserted} implied=${c.implied} (owner=${c.owner} prior=${c.priorOwner})`
  );
};

/** Axis-claim signature for a dimension owned by a continuous axis or an
 *  explicit `axes:` override — opaque because (unlike an ordinal's keys) it
 *  carries no grouping identity to nest against, so it blocks descendant
 *  auto-claims on that dim. Ordinal owners record `"o:<keys>"` instead. */
const AXIS_CLAIM_OPAQUE = "continuous";

/** An operator's `axes` option as the {@link GoFishNode._axisOverride} it
 *  sets: one boolean for both axes, or per axis, where `false` hides the
 *  axis and any other option shows it. */
export const axisOverrideOf = (
  axes: boolean | { x?: AxisOptions; y?: AxisOptions }
): { x?: boolean; y?: boolean } => {
  const show = (opt: AxisOptions | undefined): boolean | undefined =>
    opt === undefined ? undefined : opt !== false;
  return typeof axes === "boolean"
    ? { x: axes, y: axes }
    : { x: show(axes.x), y: show(axes.y) };
};

/** The rows of a node that holds one. */
const ONE_ROW: readonly number[] = [0];

/** Whether a laid out row has a place on both axes. One that fills a room
 *  with no size has none, nor has a label beside it. */
const hasPlace = (laid: { dims: Dimensions; transform: Transform }): boolean =>
  laid.dims.every(
    ({ min }, axis) =>
      !Number.isNaN(min! + (laid.transform.translate[axis] ?? 0))
  );

/** The box a mark's options state, as it is now. */
const statedDims = (node: GoFishNode) => node.ownDims?.map((d) => ({ ...d }));

const noDatum = (): undefined => undefined;

/** What drew an item of id `item`: the `uid` of its node, and which of the
 *  node's rows when it holds several ({@link GoFishNode.rowId}). */
export const drawerOf = (item: string): { uid: string; row?: number } => {
  const [uid, row] = item.split("/", 2);
  return { uid, row: row === undefined ? undefined : Number(row) };
};

export class GoFishNode {
  public uid: string;
  private static uidCounter = 0;
  public type: string;
  public args?: any;
  public key?: string;
  /** The node's `key` was assigned POSITIONALLY (an auto-index from an operator
   *  with no `by`), not from a data grouping or an explicit user `key`. An
   *  ordinal built entirely from synthetic keys is `anonymous` — a layout-only
   *  spread that renders no axis. Set in `createOperator`; read when folding the
   *  distribute ordinal (see `compose` / `distributeSpaceFold`). */
  public _syntheticKey?: boolean;
  /** The cell the node's `key` names, when the operator grouped by a binned
   *  key (`field(x).bin(p)`): the key is the cell's id. Set in
   *  `createOperator`; read when folding the distribute ordinal, which then
   *  holds cells (`ORDINAL_TYPE.cells`, see `distributeSpaceFold`). */
  public keyCell?: KeyCell;
  /** The `by` the operator that made this node grouped by, when it grouped
   *  by one: the node's `key` is its group's key under it. Set in
   *  `createOperator`; a fused relational mark's default split reads it, to
   *  key a mark by the groups it is in (`computeDefaultBy`). */
  public keyBy?: SplitBy;
  /** The key of each row's group, on a node that holds several
   *  ({@link rowCount}) whose split has a `by` ({@link keyBy}). */
  public rowKey?: (row: number) => string;
  public _name?: string | Token;
  public _isScope: boolean = false;
  /**
   * String-name scope boundary. Set ONLY by createMark — manual `.scope()`
   * (which flips `_isScope`) does not flip this. String-name lookup
   * (`lookupName` in _ref.tsx, shared by `ref("name")` and
   * `.relate()` operands) stops walking up at the nearest `_isComponent`
   * ancestor and does not descend into nested ones, so names don't leak
   * across component boundaries in either direction.
   */
  public _isComponent: boolean = false;
  /**
   * A wrapper an elaboration pass inserted around a node (a ring of chrome
   * or labels, `wrapRing`). It is hygienic: it takes no name, adds no depth
   * to a name lookup (its children are where it is), and the node it wraps
   * is its slot 0, so the wrapper stands where that node stood.
   */
  public _transparent: boolean = false;
  /** The drawing clauses this layer's `.relate()` added, by slot: the index
   *  of each clause child, mapped to its 1-based position in the callback's
   *  clause list (for error messages). A clause was returned from the
   *  callback, not written as a plain child. A string `ref` is legal only
   *  inside such a clause, and the layer schedules the clause after the
   *  clauses that place what it reads. The list is the layer's, not a flag on
   *  the child, so another layer's `.relate()` never mistakes it for its own,
   *  and a pass that wraps a clause in its slot (axis elaboration's
   *  `replaceChild`) leaves it a clause. */
  public _relateClauses: Map<number, number> = new Map();
  /** The name registry this layer's children were resolved in (the
   *  `layer([...])` combinator's own context). Its `.relate()` clauses are
   *  resolved in it too, so a `selectAll` in a clause sees what a plain child
   *  would. A layer built without the combinator has none, as its plain
   *  children have none. */
  public _names?: LayerContext;
  /** The registry the current `.relate()` clauses were resolved in, nested
   *  in {@link _names}; the next call discards it. */
  public _clauseNames?: LayerContext;
  /** The paint-order defaults `layer` installed for its relational-mark
   *  children (`applyRelationalZBelowDefaults`): `.relate()` replaces the
   *  author's constraints, and keeps these. */
  public _paintDefaults?: ConstraintSpec[];
  /** What the last `resolveReferences` round resolved this node's
   *  references to: its constraint operands and its relate schedule (read
   *  with `resolution` in `_ref.tsx`). */
  public _resolved?: ResolvedConstraints;
  public _scopeMap?: Map<string, GoFishNode[]>;
  public parent?: GoFishNode;
  /** The union-find of unknown units a walk rooted here owns, when there is
   *  no render session to hold it (see `walkUnits`). */
  private units?: Units;
  /** The notes found while this node was built (`collectNotes` in
   *  diagnostics.ts): a channel that summed rows of a column whose merge is
   *  not declared. The render reads them into its list
   *  (`RenderSession.diagnostics`) when it starts to lay the tree out. */
  public notes?: Diagnostic[];
  public datum?: any;
  /**
   * How many rows of data this mark is drawn for. A mark in a chart is drawn
   * once per row, and one node holds all of them where nothing asks for them
   * one by one (`marks/rowMarks.ts` decides): its channels are columns
   * (`columns.ts`), its type is the union of its rows' types, its claim and
   * box the hull of theirs, and it draws each row on its own. 1 for every
   * other node, where the row is the node.
   */
  public rowCount = 1;
  /** The rows of it that draw nothing ({@link INTERNAL_emitNothing}). */
  private _silentRows?: Set<number>;
  /** What a mark that holds rows is made of, each row's datum among it
   *  ({@link holdRows}). */
  private _held?: HeldRows;
  public get held(): HeldRows | undefined {
    return this._held;
  }
  /** Each row's laid-out box in this node's frame: its min and size on x,
   *  then on y. Undefined for one row, whose box is the node's. */
  public _rowBoxes?: Float64Array;
  /** Each row's pixel size on x and y where it is a point of its space
   *  ({@link pointSize}), and NaN where it is none. Undefined where no row is,
   *  and for one row. */
  private _rowInk?: Float64Array;
  /** Paint-time reactive channels (a `live()` value per channel), stamped by the
   *  mark builders at resolve. Baked into the `liveSlots` side table at lower
   *  time; undefined on the static path. */
  public __gfLive?: Record<string, LiveValue>;
  /** Paint-time visibility rules, one per owner (see
   *  {@link INTERNAL_visibleWhile}); undefined on the static path. */
  public __gfVisible?: Map<object, () => boolean>;
  private _resolveUnderlyingSpace: ResolveUnderlyingSpace;
  private _resolveSharing: ResolveSharing;
  private _sharing?: SharingPlan;
  /** On the root of a tree: the glyph units of each scale scope in it
   *  ({@link glyphUnitsIn}), collected once before the type walk reads them
   *  and cleared with the types. */
  private _glyphUnits?: Map<GoFishNode, UnitVar[]>;
  private _resolveExtent: ResolveExtent;
  public _underlyingSpace?: Size<UnderlyingSpace> = undefined;
  public _extent?: Size<Extent | undefined> = undefined;
  /** Set by a node's claim hook when its plot claim differs from its claim
   *  (see {@link resolvePlotExtent}); cleared with the claims. */
  public _plotExtent?: Size<Extent | undefined> = undefined;
  /** Set by a layer with a size of its own whose dressing reaches past it:
   *  per axis, its box without its dressing, undefined where that is its
   *  box (see {@link resolveBareExtent}); cleared with the claims. */
  public _bareExtent?: Size<Extent | undefined> = undefined;
  /** {@link resolvePlotExtent}'s answer where the plot is the box on one
   *  axis only, a new array, with the claim and plot it was read from, so
   *  every read returns the same array while those stay the same. */
  private _mixedPlot?: {
    extent: Size<Extent | undefined>;
    plot: Size<Extent | undefined>;
    mixed: Size<Extent | undefined>;
  };
  /** The claim walk's memos of this node, cleared with the claims. */
  public _claimMemo: ClaimMemo = freshClaimMemo();
  private _layout: Layout;
  /** Per-primitive IR lowering (see {@link Lower}) — the node's sole draw
   *  description. Absent on operators that never lower themselves (their
   *  children are lowered directly); lowering such a node draws nothing
   *  when it has no children, and throws otherwise. */
  private _lower?: Lower;
  /** The lowering the node was built with, kept when
   *  {@link INTERNAL_emitNothing} silences it, so what it lends
   *  ({@link INTERNAL_lendDrawing}) is always its real drawing. */
  private readonly _ownLower?: Lower;
  /** How it draws a row as one plain rect or ellipse, for a shape that
   *  does ({@link RowShape}). */
  private readonly _rowShape?: RowShape;
  /** How it draws its rows together, for a node that is no {@link RowShape}. */
  private readonly _lowerRows?: LowerRows;
  /** Shape queries (see {@link GeometryFn}); absent means the default. */
  private readonly _geometryFn?: GeometryFn;
  /** Memo for {@link geometry}; cleared by every `layout()`. */
  private _geometry?: Geometry;
  /** The shapes of its rows, by size ({@link geometry}). */
  private _rowGeometries = new Map<string, Geometry>();
  private _children!: readonly GoFishAST[];
  private _constraints: readonly ConstraintSpec[] = [];
  /** Bumped whenever {@link children} or {@link constraints} is replaced:
   *  `resolution` compares it to the round's stamp, in O(1). Both arrays are
   *  replaced, never edited in place ({@link replaceChild}). */
  public _version = 0;
  public get children(): readonly GoFishAST[] {
    return this._children;
  }
  public set children(children: readonly GoFishAST[]) {
    this._children = children;
    this._version++;
  }
  public get constraints(): readonly ConstraintSpec[] {
    return this._constraints;
  }
  public set constraints(constraints: readonly ConstraintSpec[]) {
    this._constraints = constraints;
    this._version++;
  }
  /** The memo of {@link indexOfChild}, for one {@link _version}. */
  private _childIndex?: { version: number; index: Map<GoFishAST, number> };
  /** The slot of `child` among this node's children, or undefined when it
   *  is not one of them. A node listed twice is at its first slot. The
   *  index is built once per change to the children. */
  public indexOfChild(child: GoFishAST): number | undefined {
    let memo = this._childIndex;
    if (memo === undefined || memo.version !== this._version) {
      const index = new Map<GoFishAST, number>();
      this._children.forEach((c, i) => {
        if (!index.has(c)) index.set(c, i);
      });
      memo = this._childIndex = { version: this._version, index };
    }
    return memo.index.get(child);
  }
  /** Put `child` in slot `i` in place of the node there (an elaboration
   *  pass's wrapper), as a new children array. */
  public replaceChild(i: number, child: GoFishAST): void {
    const next = this._children.slice();
    next[i] = child;
    child.parent = this;
    this.children = next;
  }
  public intrinsicDims?: Dimensions;
  public transform?: Transform;
  /** Persistent per-axis bbox ledger: the box-key equations that determine this
   *  node's box. `layout()` seeds the self-layout size (+ a self-placed absolute
   *  min), `_pinAnchor` records the absolute anchor a pin lands at, and a rank-2
   *  `setExtent` resets the axis to its determining keys (overriding the
   *  self-layout seed). Lazily created, so the hot single pin / `place()` path
   *  allocates only on first touch. The `dims` getter reads this wherever an axis
   *  is fully solved, falling back to the `(intrinsicDims, transform)` split. */
  private _bbox?: [BBox<number>?, BBox<number>?];
  public renderData?: any;
  public coordinateTransform?: CoordinateTransform;
  /** The color that stands for this node, read by a `ref` and by a
   *  connector's default paint (a connector draws in the color of the first
   *  mark it connects), as its mark declares it: a shape's data fill, else
   *  its stroke (`shapeColor`); a text's fill. A color, never a pattern: a
   *  mark whose paint there is a pattern has none (`colorOf`). */
  public color?: MaybeValue<string>;
  private readonly _colorOfRow: (row: number) => RowColor;
  /** {@link color} for one of the rows it holds ({@link rowCount}). */
  public rowColor(row: number): RowColor {
    return this._colorOfRow(row);
  }
  /** Every paint of this node, its `fill` and `stroke` as its mark read
   *  them (`PaintValue`s, `ast/paint.ts`): a color, or a pattern built over
   *  its rows. The color pass binds every data value among them to its
   *  scale (`resolveColorScale`), a pattern's data background and the data
   *  paints of its unit included ({@link dataPaints}). */
  public paints: readonly (PaintValue | undefined)[];
  /** On a connector that sets no paint of its own: the node whose color it
   *  is drawn in, its first operand's. */
  public lender?: () => GoFishNode | undefined;
  /** How a legend's sample of this mark looks (`ast/swatch.ts`), set by the
   *  mark that built it. */
  public swatch?: Swatch;
  /** The patterns among its paints, each built over its rows where its mark
   *  read its channels. Their units are part of its drawing: their data
   *  paints are bound in this node's scope ({@link dataPaints}), and
   *  `layoutPatterns` lays them out. */
  public patterns: readonly ResolvedPattern[];
  /** By row, the style of the first item this node painted itself that puts
   *  down paint (a fill or a stroke), at rest, before any paint-time
   *  animation. Cleared by every `layout()` and set by the node's first lowering after
   *  it, so it is never stale; undefined while the row has painted nothing
   *  (not yet lowered, silenced, or no own paint, as on a compositor). Its
   *  labels lower after it and read it (see `autoLabelColorForStyle`). */
  private _paintedStyles: (DisplayList.Style | undefined)[] = [];
  public paintedStyle(row = 0): DisplayList.Style | undefined {
    return this._paintedStyles[row];
  }
  public _labels?: LabelSpec[];
  /** Where a `.label()` with no `placement` goes (see the constructor). */
  public labelPlacement?: LabelPlacement | "outline";
  /** Nodes that belong to this node as a mark but live OUTSIDE its subtree:
   *  today the labels the label pass seats for it in the tier above
   *  (`labels/elaborate.tsx`), which stay out of the subtree so they never
   *  inflate this node's box. Whoever takes the mark over (a
   *  `time.transition()`) takes these with it. */
  private _attachments?: GoFishNode[];
  /** What is attached to row `row` of this node ({@link INTERNAL_attach}). */
  public attachments(row = 0): readonly MarkAt[] {
    return (this._attachments ?? []).flatMap((node) => {
      const { rows } = node._attachedTo!;
      if (rows === undefined) return [{ node }];
      const at = bisectLeft(rows, row);
      if (rows[at] !== row) return [];
      return [node.rowCount === 1 ? { node } : { node, row: at }];
    });
  }
  /** The mark this node is attached to (the inverse of `_attachments`), set
   *  by {@link INTERNAL_attach}. An attached label paints under its mark's
   *  animation (see {@link INTERNAL_animate}). `rows` is, for each row of
   *  this node, the row of the mark it belongs to, when the mark holds
   *  several. */
  private _attachedTo?: { node: GoFishNode; rows?: Uint32Array };
  /** The mark row `row` of this node is attached to, or, with no `row`, the
   *  mark the whole node is. */
  public hostOf(row?: number): MarkAt | undefined {
    const host = this._attachedTo;
    if (host === undefined) return undefined;
    const own = row ?? (this.rowCount === 1 ? 0 : undefined);
    return {
      node: host.node,
      row: own === undefined ? undefined : host.rows?.[own],
    };
  }
  /** Paint-time animation, by row (see {@link INTERNAL_animate}); undefined on
   *  the static path. */
  public __gfAnimate?: (AnimationRule | undefined)[];
  // `undefined` means "no author opinion" — distinct from an explicit
  // `.zOrder(0)`, which is a deliberate choice and must be distinguishable
  // from silence (e.g. by the relational-mark auto-zBelow suppression check
  // in `graphicalOperators/layer.tsx`). Readers that need a numeric paint-
  // order key apply `?? 0` at the comparison site so unset behaves exactly
  // like an explicit 0 for sorting purposes.
  public _zOrder: number | undefined = undefined;
  /** Set by `.hidden()`: the node is laid out, read and counted like any
   *  other, and paints nothing (see {@link hidden}). */
  public _hidden = false;
  /** The rows `.hidden()` hides, on a node that holds several. */
  private _hiddenRows?: Set<number>;
  /** The z-order of each row, where `.zOrder()` gave the rows of a node that
   *  holds several one each. */
  private _rowZOrders?: number[];
  /** Set when a node is built as one that never paints (`blank()`): it is
   *  hidden whatever `.hidden()` says ({@link isHidden}). */
  public _neverPaints = false;
  /** Set by an `attach`: its first child is what it is made of, and the
   *  others hang off that child's edge, in a room the edge gives them
   *  ({@link ownChildren}). */
  public _oneSided = false;
  /** Set by an `effect` option (`drawEffect.ts`): the filter the node's
   *  whole drawing is drawn under. A filtered node is a bake boundary. */
  public _filter: NodeFilter | undefined = undefined;
  private renderSession?: RenderSession;
  // Axis state per dimension. Set by `resolveAxes` and consumed by the axis
  // elaboration pass (`elaborateChrome`), which wraps owning nodes in a Layer of
  // ordinary tick/label shapes.
  // true     = owns the axis (gets elaborated into shapes here)
  // "budget" = a layer sibling owns it; also elaborated (overlapping siblings
  //            overdraw identically, which keeps their content aligned)
  // false    = explicitly suppressed via axes: override (blocks children)
  // undefined = not involved
  public axis: { x?: boolean; y?: boolean } = {};
  /** Persistent per-dim record that THIS node renders an axis, and what that
   *  axis ticks at (issues #659, #1057); undefined = no axis. Unlike `axis` —
   *  a work flag consumed and CLEARED by axis elaboration — this stamp
   *  survives to layout time. The keyed domain table records it against the
   *  keyed domain the axis is over (`KeyedDomains.refreshDemand`). That
   *  demand is what drives nicing: nicing is a presentation adjustment whose
   *  demand comes from axis views, so a keyed domain is niced iff some node
   *  draws an axis over it, and to that axis's ticks. Stamped by
   *  `resolveAxes` wherever it sets an owning (`true`) flag. */
  public axisDemand: [AxisTicks | undefined, AxisTicks | undefined] = [
    undefined,
    undefined,
  ];
  public _axisOverride?: { x?: boolean; y?: boolean };
  /** Set on the node a `chart()` resolves to. A chart is where its axes are
   *  drawn (`isAxisBoundary`), around it, sized or not (#1257). Undefined on
   *  every other node. */
  public _chartBox?: true;
  /** Set on a chart's node, or a `layer`, that owns scales apart from what
   *  is around it (`scales`, `scaleScopes.ts`): a scale scope for the units
   *  it names. Undefined on every other node. */
  public _scales?: Scales;
  /** Per axis, on a node with {@link _scales}: the type of its content
   *  where it owns that content's scale, which it keeps for its own scope
   *  (its σ solve, its axis) and does not report upward. Undefined where it
   *  owns none ({@link ownsScaleOn}). */
  public _ownScale?: [UnderlyingSpace | undefined, UnderlyingSpace | undefined];
  /** On a layer that reports no y type and orders nothing along y: the y
   *  type of the owners it holds (an owner's {@link _ownScale}, or what a
   *  layer it holds holds), which it reads its y direction from. An owner
   *  shares no domain upward, but its y still runs its way, and so does
   *  the y of the layer that overlays it: direction and domain are two
   *  things (`yFrameIn`). */
  public _heldY?: UnderlyingSpace;
  /** Set on what holds a `chart()`'s marks: the node its mark resolves to,
   *  apart from the transitions it draws over them, and the layer its frame
   *  holds, every tier of a `.layer()` chain included (`frameChart`). A
   *  label is a layer of text on the nearest one around its mark
   *  (`labelLayer`). */
  public _chartContent?: true;
  /** Set by chrome elaboration on the box a node's axes are seated beside,
   *  continuous axes and category label rows alike, the content of its
   *  innermost ring (`elaborateChrome`): a plot, which covers the whole
   *  niced domain its axes draw ({@link domainSpan}). For a chart, sized or
   *  not, that box is the chart's own node ({@link _chartBox}). */
  public _axesBeside?: true;
  /** The frame a layer lays its children out in on each axis, once laid
   *  out: data `v` is at `σ·v + originPx` in its own axis order, from its
   *  local origin. On an axis with no data 0 it measures lengths of its σ
   *  from that origin (`originPx` 0), as the claim walk reads its plan (a
   *  centered stack). Undefined where it has no σ, and on a node that is
   *  no layer. A `position` with `in` reads a datum through it
   *  (`PositionOptions.in`). */
  public layoutFrames?: [AxisMap | undefined, AxisMap | undefined];
  /** Set on the node a `chart()` resolves to, next to {@link _chartBox}: the
   *  chart's own `axes` option (default `true`). It applies at the chart and
   *  below it, down to the next chart (`resolveAxes`). The render root's
   *  setting is the render's `axes`, which is this one unless the render
   *  gives its own. Undefined on every other node. */
  public _chartAxes?: AxesOptions;
  /** Set on the node a `chart()` with no coord of its own resolves to, when
   *  the chart says `axes` or `grid`: the options as written, their keys
   *  resolved to `x` and `y` against the axis names around the chart once
   *  they are known (`frameChart`). A chart nested in another that says an
   *  axis draws it along its own box: in a coord, the coord draws it
   *  (`nestedGuides` in coord.tsx). Undefined where the chart says
   *  neither. */
  public _saidGuides?: { axes?: AxesOptions; grid?: GridOptions };
  /** Set on the node a `chart()` resolves to: the chart's own `legend`
   *  option. A nested chart reads it for the legend of a color scale it
   *  owns (`scales`). Undefined on every other node. */
  public _chartLegend?: LegendOptions;
  /** Set on a stand-in for a node made once the scales are fixed (a chart
   *  of `domain(...)`, `legend(field)`; `legends/domainSource.ts`): what
   *  fills it. Cleared once it is filled. */
  public _lateBuild?: LateBuild;
  /** On a chart that hangs its guides on an example of its mark: the
   *  nodes its mark drew, and the mark drawn again over one's rows. */
  public _drawnMarks?: {
    nodes: readonly GoFishNode[];
    again: (datum: unknown) => Promise<GoFishNode>;
  };
  /**
   * Set by chrome elaboration (`elaborateChrome` in axes/elaborate.tsx) on
   * each ring of chrome it wraps around a node: a layer whose first child
   * is what it dresses (the ring inside it, or the content) and whose other
   * children are its chrome (axes, titles, a legend). Each ring is an
   * ordinary layer of what it dresses and its chrome (#1257): its claim is
   * the hull of its children where its constraints place them
   * (`placeByClaims`), its plot is its first child's, and it seats that
   * child at its origin. Its first child's room is what the chrome leaves
   * of the ring's room (`plotRooms` in `layer`). Tick and category labels
   * are chrome, not ink of the content: they sit outside it.
   */
  public _chromeRing?: true;
  /**
   * Set by chrome elaboration on the outermost ring of chrome around a
   * chart's node ({@link _chartBox}): the chart's box. The chart's chrome
   * adds around its plot, but its parent lays the chart out whole, plot and
   * chrome, so to its parent all of it is plot ({@link plotIsBox}). On an
   * axis with no data 0 it has no baseline to share, so its baseline is its
   * start (#1241, {@link localAnchor}).
   */
  public _chartRing?: true;
  /**
   * The chrome this node is asked to carry beyond the axes `resolveAxes`
   * assigned it: a title on each axis it draws (from the `axes` options) and
   * a legend ring. The chart options stamp it on the chart root; chrome
   * elaboration reads it and clears it.
   */
  public _chromeRequest?: { axes?: AxesOptions; legend?: ChromeRing };
  /** Set on the node a `chart()` or `layer()` with a `background` resolves
   *  to ({@link setBackground}): the page under its whole box, its paint
   *  and its padding. Chrome elaboration draws it as the outermost ring, a
   *  rect nested around everything else the node draws, its chrome
   *  included, with that padding, and painted below it. */
  public _background?: Page;
  /** Give the node a page ({@link _background}). The page is part of its
   *  drawing, so its paint is one of the node's `paints`: the color pass
   *  binds it in the node's own scope, and lays out its pattern. */
  public setBackground(page: Page | undefined): void {
    if (page === undefined) return;
    this._background = page;
    this.paints = [...this.paints, page.fill];
    if (isResolvedPattern(page.fill))
      this.patterns = [...this.patterns, page.fill];
  }
  /** Explicit key→node map for ordinal axis label positioning. Set by
   * operators (e.g. table) whose domain keys differ from children's .key. */
  public _ordinalKeyMap?: Record<string, GoFishNode>;
  /** Set on a tick or category label `Text` made by axis elaboration: the
   *  axis it belongs to (`dim`), and whether it labels categories or
   *  continuous ticks (`kind`).
   *  The check of a laid-out result reads them (`choice/score.ts`). */
  public axisLabel?: Pick<LabelRow, "dim" | "kind">;
  /** Per axis, whether this node reads its place there from refs (an
   *  ordinal axis's label span, which lies along the slots it spans): where
   *  it lands only layout knows, so it is ink there. It draws its box, but
   *  takes no room in its parent's claim or box (see `placeByClaims`).
   *  Layout size is separate from drawn size (#493), as a CSS box's ink
   *  overflow or a Typst box's `outset` is. */
  public inkOn?: [boolean, boolean];
  /** Per axis, the rows this node holds that are ink there, as {@link inkOn}
   *  is of a whole node: they draw, but its box leaves them out. */
  public inkRows?: Size<ReadonlySet<number>>;
  /** The text that describes each row of this node, written as the `title`
   *  of the items the row draws itself (a mark's `.tooltip()` content), or of
   *  all its items when it draws none itself. A static drawing shows it on
   *  hover. */
  public title?: (row: number) => string | undefined;
  /** Set on a legend the library draws (`legends/guides.ts`): its rows are a
   *  scale's values, not data, so what it draws is chrome, with no datum
   *  under the pointer, as an axis's ticks are. */
  public _guide?: true;
  /** Set on a node drawn as a path through its data rows, one point per
   *  row (the shape form of `line` built from rows, `shapes/band.tsx`): a
   *  tooltip focuses one of its rows, and a field list names the rows'
   *  fields (`tooltip/request.ts`). */
  public throughRows?: true;
  /** The box its own options give it (`elaborateOwnDims`), for a construct
   *  whose own `w`/`h` may be a length (#1176 step 6): the same intervals
   *  the construct reads. Its length is read here ({@link lengthOn}). */
  public ownDims?: OwnDims<unknown>;
  /** The size its own options give it on an axis as its type reads it, or
   *  the one its aspect lock takes from the other axis (`elaborateOwnDims`):
   *  data where a data value sizes it. */
  public dataSize: (axis: 0 | 1) => unknown = () => undefined;
  /** Its aspect lock, when it has one (`elaborateOwnDims`, #1087). */
  public aspectLock?: AspectLock;
  /** Per axis, whether its own layout places it there, from the refs it
   *  reads (an ordinal axis's label span): its parent's plan takes it where
   *  layout put it, as it takes a node that places itself at a literal
   *  pixel (`placesItself`). */
  public placedByLayout?: [boolean, boolean];
  /**
   * How far this node's outline is drawn past its box on every side, in
   * pixels: half the width of a centered stroke ({@link outlineOverhang}),
   * 0 for a node that draws none. The box is the
   * shape's geometry, which data places and sizes and a chain lays out. The
   * outline around it is part of the drawing, and takes room as dressing
   * does: the node's claim is its box widened by it, and its plot is its box
   * (see {@link resolveExtent}). So a stroke never moves a shape, and the
   * graphic leaves room for it at its edges.
   */
  public strokeOverhang = 0;
  /** The axis it draws a data offset along that changes along the other
   *  axis (`AxisScale.shear`): a band's value axis. A stack whose parts'
   *  offsets change along u hands each part its offset this way, and a part
   *  that draws none is an error there. */
  public shearAxis?: 0 | 1;
  /** Whether it draws its content only inside its box (a `mask`, a
   *  composite clipped to its first child): what its content would draw
   *  past its box, an outline included, is not drawn. */
  public clipsToBox = false;
  /** Whether its outline is written in its space's coordinates and drawn
   *  through the space (a polygon, a region). So its size is a length of the
   *  space on both axes, and it is never a point ({@link pointSize}). */
  public readonly drawnThrough: boolean;
  /** Set on a node whose box is read off other nodes it holds as refs (an
   *  `enclose` around placed members): where it lands in `frame`'s frame on
   *  `axis`, when the claim walk knows where the refs' targets land there
   *  (`planPlacement`), else undefined. Known, it takes room in the layer it
   *  sits in, as a label beside a ref does, and it is dressing there: no part
   *  of the plot. Unknown, it is ink, as {@link inkOn} is (see
   *  `placeByClaims`). */
  public placedFromRefs?: (
    frame: GoFishNode,
    axis: 0 | 1
  ) => Placement | undefined;
  /** Set on a layer by `layer`: what the claim walk reads of it. A node
   *  with none is not a layer. */
  public claimWalk?: ClaimWalk;
  /** Set by a construct that is its first child, moved (a `position`, an
   *  `attach`), so a tooltip on it, and what a label on it reads,
   *  are that child's (`describedNode`). */
  public movesContent?: boolean;
  /** Set by a construct that solves σ for its content against a room it
   *  claims itself: whether it does on `axis` ({@link ownsScope}). A layer
   *  does where it has a size of its own; a coordinate space does on both
   *  axes, as its room is its own coordinates. */
  public ownsScopeOn?: (axis: 0 | 1) => boolean;
  /** Set on a ROOT node by the surface that built it (a chart builder, a
   *  mark, or a component thunk): the straightline spec it was built as
   *  (`choice/firstFit.ts`), and how to build the chart again, fresh and
   *  not laid out, as another straightline spec, with the render options
   *  that spec renders with (a chart's own options, such as `axes`, fill
   *  in the render's). Layout writes each node's box once, so a spec with
   *  `firstFit` choices, laid out once per straightline spec it tries,
   *  needs a new tree for each (see `runLayout` in gofish.tsx). A node
   *  built by hand has neither. */
  public straightline?: Straightline;
  public rebuild?: (
    line: Straightline
  ) => Promise<{ node: GoFishNode; options: GoFishRenderOptions }>;
  /**
   * Stack direction of the operator that created this node.
   * Used in coord.tsx collectOverrides to route axis: overrides to the
   * correct polar axis (theta vs radial).
   */
  public axisDir?: 0 | 1;
  /** Memo for {@link yFrame}; cleared with the spaces. */
  private _yFrame?: YFrame;
  /**
   * The part of this node's elaboration that depends on which axis an axis
   * NAME means: a mark's `dims` option (e.g. `{ theta: { size: 0.5 } }`,
   * written onto its per-axis dims against `outer`, see `deferAxisDims` in
   * dims.ts), or an operator's constraints (spread's `dir`, scatter's `dims`,
   * which relate the children, so against `inner`). Deferred at construction,
   * because a name like `theta` only has a meaning inside the coordinate space
   * that declares it, and run once by {@link resolveAliases}.
   */
  public _elaborateInAxisScope?: AxisScopeHook;
  /**
   * The space a `coord` node opens for its subtree: the names of the
   * transform's coordinates (e.g. `["theta", "r"]`) and its type. Read by
   * {@link resolveAliases} to rebind the axis scope while walking into this
   * coord.
   */
  public _space?: SpaceDeclaration;
  /**
   * How this node draws its children's frame into its own frame, when that
   * is more than a translate: a `coord` maps its interior through its
   * coordinate transform (in pixels) and its content offset. This draws one
   * point of the frame. Undefined for
   * every node that only translates its children. A `ref` from outside the
   * node to a mark inside it reads the mark through this map, so it sees
   * the mark where it is drawn. Callable once the node is laid out.
   */
  public drawInterior?: (p: [number, number]) => [number, number];
  private readonly _rowGiven?: () => unknown;
  /** The box of a mark that is as big as what it draws (a text), in pixels from
   *  its own origin, on an axis in one row: it is known before layout, and no
   *  option states its size. */
  public readonly measuredBox?: MeasuredBox;
  constructor(
    {
      key,
      type,
      args,
      resolveUnderlyingSpace,
      resolveExtent,
      resolveSharing,
      layout,
      lower,
      rowShape,
      lowerRows,
      geometry,
      color,
      paints,
      strokeOverhang,
      labelPlacement,
      shearAxis,
      drawnThrough,
      rowGiven,
      measuredBox,
    }: {
      key?: string;
      type: string;
      args?: any;
      resolveUnderlyingSpace: ResolveUnderlyingSpace;
      resolveExtent?: ResolveExtent;
      resolveSharing?: ResolveSharing;
      layout: Layout;
      lower?: Lower;
      /** See {@link RowShape}. */
      rowShape?: RowShape;
      /** See {@link LowerRows}. */
      lowerRows?: LowerRows;
      geometry?: GeometryFn;
      /** See {@link GoFishNode.color}: a function of the row, for a mark that
       *  can hold several. */
      color?: MaybeValue<string> | ((row: number) => RowColor);
      /** See {@link GoFishNode.paints}. */
      paints?: readonly (PaintValue | undefined)[];
      /** See {@link GoFishNode.strokeOverhang}. */
      strokeOverhang?: number;
      /** Where a `.label()` with no `placement` goes on this node: a
       *  position or a `Placement` strategy by convention (a dot is labeled
       *  around itself, an arrow at its end), or `"outline"`, read from the
       *  outline the node draws when the label is placed: at the end of an
       *  open path, around a closed outline with no fill, inside a filled
       *  one. Default `"outset"` (above its box). A node that sets it draws
       *  its own ink and is itself the target of a `.label()` on it. */
      labelPlacement?: LabelPlacement | "outline";
      /** See {@link GoFishNode.shearAxis}. */
      shearAxis?: 0 | 1;
      /** See {@link GoFishNode.drawnThrough}. */
      drawnThrough?: boolean;
      /** What the layout of its rows reads besides the rows and what every
       *  layout is given ({@link GoFishNode.rowCount}): a label's reads the
       *  boxes of its mark, and its options. */
      rowGiven?: () => unknown;
      /** See {@link GoFishNode.measuredBox}. */
      measuredBox?: MeasuredBox;
    },
    children: GoFishAST[]
  ) {
    this.uid = `node-${GoFishNode.uidCounter++}`;
    this._resolveUnderlyingSpace = resolveUnderlyingSpace;
    this._resolveSharing = resolveSharing ?? shareAll;
    this._resolveExtent =
      resolveExtent ?? ((_ce, _cs, spaces) => impliedExtents(spaces));
    this._layout = layout;
    this._lower = lower;
    this._ownLower = lower;
    this._rowShape = rowShape;
    this._lowerRows = lowerRows;
    this._geometryFn = geometry;
    this.children = children;
    children.forEach((child) => {
      child.parent = this;
    });
    this.key = key;
    this.type = type;
    this.args = args;
    this._colorOfRow = typeof color === "function" ? color : () => color;
    this.color = this._colorOfRow(0);
    this.paints = paints ?? NO_PAINTS;
    // A node with no pattern, nearly every one, allocates nothing here.
    this.patterns = this.paints.some(isResolvedPattern)
      ? this.paints.filter(isResolvedPattern)
      : NO_PATTERNS;
    this.strokeOverhang = strokeOverhang ?? 0;
    this.labelPlacement = labelPlacement;
    this.shearAxis = shearAxis;
    this.drawnThrough = drawnThrough ?? false;
    this._rowGiven = rowGiven;
    this.measuredBox = measuredBox;
  }

  /** This node's sharing plan: its rule ({@link ResolveSharing}) applied to
   *  its children and constraints. Memoized, and cleared with the types
   *  (`clearUnderlyingSpace`), which every rewrite of the tree re-resolves.
   *  Callers must not mutate it. */
  public sharing(): SharingPlan {
    return (this._sharing ??= this._resolveSharing(
      this.children,
      this.constraints
    ));
  }

  /** Give this node another sharing rule. A wrapper built by elaboration
   *  (a chrome ring) is a node kind of its own, with its own rule. */
  public INTERNAL_setSharing(rule: ResolveSharing): this {
    this._resolveSharing = rule;
    this._sharing = undefined;
    return this;
  }

  /** The data-valued paints of this node's drawing, which the color pass
   *  binds in this node's scope: the data values among its `paints`, and
   *  for each pattern it paints with, its background when that is data and
   *  the data paints of its unit, which is part of its drawing. A node with
   *  no pattern lists its own. The keys of `scales` name these
   *  (`scaleScopes.ts`). */
  public dataPaints(): DataPaint[] {
    return this.paintHolders().flatMap((h) => h.heldDataPaints());
  }

  /** The nodes whose data paints are this node's drawing ({@link
   *  dataPaints}): itself, and each node of the unit of each pattern it
   *  paints with, with theirs. */
  private paintHolders(): GoFishNode[] {
    if (this.patterns.length === 0) return [this];
    const out: GoFishNode[] = [this];
    for (const p of this.patterns)
      for (const n of breadthFirst(p.unit)) out.push(...n.paintHolders());
    return out;
  }

  /** The data paints this node holds itself, which it resolves when it is
   *  drawn (`resolvePaint`): the data values among its `paints`, and the
   *  data background of each pattern it paints with. */
  private heldDataPaints(): DataPaint[] {
    const own = this.paints.filter((p): p is DataPaint => isValue(p));
    for (const p of this.patterns)
      if (isValue(p.background)) own.push(p.background as DataPaint);
    return own;
  }

  /** Set by {@link resolveColorScale} on every node that holds data
   *  paints ({@link heldDataPaints}): the domain each is in, before the
   *  pass finds its range. */
  private _paintDomains?: Map<DataPaint, ColorDomain>;

  /** Each data paint of this node's drawing ({@link dataPaints}) with its
   *  domain, as the pass bound them. */
  private paintDomains(): [DataPaint, ColorDomain][] {
    return this.paintHolders().flatMap((h) => [...(h._paintDomains ?? [])]);
  }

  /** Add the value of every data paint of this subtree to its domain, in
   *  first-seen order: a node's own before its children's, the children
   *  in order. A value of a unit written by hand (`Tone("muted")`,
   *  `isUnitValue`) adds the values its unit declares, its levels in
   *  order, and never itself: the unit declares its values, so there is
   *  nothing to collect. A domain any other value reaches came from data
   *  (`fromData`). */
  private collectColorValues(): void {
    const add = (domain: ColorDomain, val: unknown) => {
      if (isLiteralColor(val)) {
        domain.literalColors = true;
        return;
      }
      if (domain.seen.has(val)) return;
      domain.seen.add(val);
      domain.values.push(val);
    };
    const visit = (n: GoFishNode) => {
      for (const [paint, domain] of n.paintDomains()) {
        if (isUnitValue(paint))
          for (const level of paint.fieldType!.HasLevels?.levels ?? [])
            add(domain, level);
        else {
          add(domain, getValue(paint));
          domain.fromData = true;
        }
        const field = getValueField(paint);
        if (field !== undefined) domain.fields.add(field);
        const type = getValueFieldType(paint);
        domain.orders.add(type?.HasLevels);
        domain.midpoints.add(
          type?.HasLevels === undefined ? type?.HasMidpoint?.at : undefined
        );
      }
      for (const child of n.children)
        if (child instanceof GoFishNode) visit(child);
    };
    visit(this);
  }

  /** On a color scope (the render root, and a chart or layer that owns
   *  scales, `scales`): the domains of its color scales, one per unit its
   *  values come from ({@link colorKey}), in first-seen order. Made by
   *  {@link resolveColorScale}. */
  private _colorScales?: Map<string, ColorDomain>;
  /** The color scales drawn over the domains this node owns (the render
   *  root's, or those its `scales` names), once the color pass made them:
   *  what its legend draws, one entry per range each domain is drawn
   *  with. */
  public ownColorScales(): ColorUnit[] {
    return [...(this._colorScales?.values() ?? [])].flatMap((d) => [
      ...d.drawn.values(),
    ]);
  }
  /** Set by {@link resolveColorScale} on every node it visits: the color
   *  scopes around this node, nearest first, itself included, out to the
   *  render root. */
  private _colorScopes?: readonly GoFishNode[];
  /** Set by {@link resolveColorScale} on every node it visits: the
   *  `scales` records around this node that state a color (an entry's
   *  `color` or a kind key's), nearest first, its own included. A node
   *  that states none shares its parent's list. */
  private _statements?: readonly Scales[];

  /** The color scope a color value of this node is mapped in: the nearest
   *  scope around it that owns the value's scale (`scales`,
   *  `scaleScopes.ts`), else the render root, which owns every scale. */
  private colorScopeOf(value: unknown): GoFishNode {
    const scopes = this._colorScopes!;
    return colorOwner(scopes, value) ?? scopes.at(-1)!;
  }

  /** Set by {@link resolveColorScale} on every node that holds data
   *  paints ({@link heldDataPaints}): the scale each is drawn with. */
  private _paintScales?: Map<DataPaint, ColorUnit>;

  /** The color scale a data paint this node holds is drawn with: the
   *  domain of its unit ({@link colorKey}) in the color scope of the node
   *  whose drawing it is ({@link colorScopeOf}), with the range the
   *  nearest statement around that node gives, as the color pass found
   *  them. A node of a pattern's unit holds its paints in the scope of the
   *  node the pattern paints. Undefined for a paint the pass did not see
   *  on this node (a node made after it, or a paint borrowed from another
   *  node, which is drawn with the node it is borrowed from). */
  public colorScaleOf(paint: DataPaint): ColorUnit | undefined {
    return this._paintScales?.get(paint);
  }

  /** The color scales this node's drawing is painted with: those of its
   *  data paints ({@link dataPaints}), and the one of the color it borrows
   *  ({@link lender}). */
  public paintScales(): Set<ColorUnit> {
    const units = this.paintHolders().flatMap((h) => [
      ...(h._paintScales?.values() ?? []),
    ]);
    const lender = this.lender?.();
    const lent = lender?.color;
    const unit = isValue(lent)
      ? lender!.colorScaleOf(lent as DataPaint)
      : undefined;
    return new Set(unit === undefined ? units : [...units, unit]);
  }

  /**
   * Resolve the color scales of this subtree. A color scale is a domain
   * and a range, found apart.
   *
   * The domain belongs to a scope (the render root, or a chart whose
   * `scales` states a domain for the values' column) and to a unit: within
   * a scope, the values of each column have a domain of their own
   * ({@link colorKey}), so a domain never mixes columns. It is every value
   * of that unit in its scope, wherever the marks are, so sibling charts
   * share one extent and one assignment (#1422).
   *
   * The range is found from the mark: the nearest `scales` around the
   * node that holds the paint and states a `color` for its unit, else the
   * nearest that states one for its kind of values (`continuous` for a
   * domain with numbers, `discrete` for any other), else the default
   * range. A statement changes what it states and inherits the rest
   * (#1324): a nested chart that states only a color draws its own
   * subtree in it over the domain around it, so a palette gives a value
   * the same slot in every range of its domain. Ranges equal by value are
   * one scale ({@link rangeKey}), so a statement equal to the one it
   * would inherit changes nothing.
   *
   * Every data-valued paint of every node (its `paints`: a fill, a stroke)
   * is bound here, once per node that holds it, and is drawn through its
   * scale ({@link colorScaleOf}, read by `resolvePaint`, `ast/paint.ts`):
   * so one paint object held by nodes in two scopes, or under two ranges,
   * is drawn by each one's own scale.
   *
   * A pattern is a paint like a color. The data paints of a pattern's unit
   * and its data background are the drawing of the node it paints, so they
   * are bound in that node's scope, under its statements ({@link
   * dataPaints}). A palette of patterns is the range of a categorical
   * scale, keyed and scoped like a palette of colors. The walk returns
   * what `layoutPatterns` lays out next: every pattern the tree paints
   * with, its units' own included, and every scale it made, whose palette
   * patterns are built per scale.
   */
  public resolveColorScale(): PaintsFound {
    // Every domain exists before any value is read, so each value is read
    // into the domain of the scope that owns it.
    const nodes = [...breadthFirst(this)];
    const found: PaintsFound = { patterns: patternsOf(nodes), scales: [] };
    for (const n of nodes) {
      const parent = n === this ? undefined : n.parent!;
      const outer = parent?._colorScopes ?? [];
      const isScope = n === this || startsScope(n._scales);
      n._colorScales = isScope ? new Map() : undefined;
      n._colorScopes = isScope ? [n, ...outer] : outer;
      // Made again each render: the parent's are already made (breadth first).
      n._statements = undefined;
      n.statements();
      for (const h of n.paintHolders()) {
        const held = h.heldDataPaints();
        h._paintDomains = held.length > 0 ? new Map() : undefined;
        for (const paint of held) {
          const domains = n.colorScopeOf(paint)._colorScales!;
          const key = colorKey(paint);
          let domain = domains.get(key);
          if (domain === undefined)
            domains.set(
              key,
              (domain = {
                ...emptyColorValues(),
                names: new Set(),
                drawn: new Map(),
              })
            );
          for (const name of colorNames(paint)) domain.names.add(name);
          domain.fieldType ??= getValueFieldType(paint);
          h._paintDomains!.set(paint, domain);
        }
      }
    }
    this.collectColorValues();
    // Then each paint takes the scale of its domain under the range around
    // its node. Nodes under the same statements share one list of them, so
    // the range is looked up once per list and domain.
    const drawnUnder = new WeakMap<
      readonly Scales[],
      Map<ColorDomain, ColorUnit>
    >();
    for (const n of nodes) {
      const statements = n._statements!;
      let byDomain = drawnUnder.get(statements);
      if (byDomain === undefined)
        drawnUnder.set(statements, (byDomain = new Map()));
      for (const h of n.paintHolders()) {
        h._paintScales = h._paintDomains === undefined ? undefined : new Map();
        for (const [paint, domain] of h._paintDomains ?? []) {
          let unit = byDomain.get(domain);
          if (unit === undefined) {
            checkLiteralColorField(statements, domain);
            unit = drawnScale(
              domain,
              resolveRoleEntries(rangeAround(statements, domain), statements),
              found
            );
            byDomain.set(domain, unit);
          }
          h._paintScales!.set(paint, unit);
        }
      }
    }
    return found;
  }

  /**
   * Bind the paints of the nodes made after the color pass, in the scopes
   * they sit in, as the pass would have bound them: the chrome and labels
   * elaboration adds (an axis's ticks and text, a `.label()`'s text), and
   * the guides made once the domains are fixed (a chart of `domain(...)`,
   * a legend; `legends/domainSource.ts`). Run once, on the final tree,
   * before lowering, and on the guides when they are made. A node the pass
   * did not visit takes the color scopes and statements of the nodes around it, its own `scales` first; a ring
   * of chrome takes its content's (`INTERNAL_dress`).
   *
   * A value of a unit written by hand (`Tone("muted")`) never joins a
   * domain (its unit declares its values): it is drawn with the paint the
   * statements give it ({@link roleColor}). A data paint is drawn with the
   * scale its domain is drawn with under the range around the node
   * ({@link drawnScaleOf}), in the nearest scope that holds a domain of its
   * unit. The domains
   * are fixed by then: a value they do not hold is drawn as a scale draws
   * a value it misses, and a paint by a field no scope around the node
   * has a domain of is an error.
   */
  public bindLatePaints(): void {
    for (const n of breadthFirst(this))
      for (const h of n.paintHolders())
        for (const paint of h.heldDataPaints()) {
          if (h._paintScales?.has(paint)) continue;
          if (isUnitValue(paint)) {
            const drawn = roleColor(paint, n.statements());
            (h._paintScales ??= new Map()).set(paint, {
              color: new Map(
                drawn === undefined ? [] : [[getValue(paint), drawn]]
              ),
              declared: true,
            });
            continue;
          }
          // A value that is a paint (a literal color, a built pattern) is
          // drawn as itself.
          if (
            isLiteralColor(getValue(paint)) ||
            isResolvedPattern(getValue(paint))
          )
            continue;
          // The nearest scope that holds a domain of the paint's unit: the
          // one that owns it (a ring of chrome holds its chart's `scales`,
          // `wrapPreservingIdentity`, so ownership is read off the domains
          // the pass made, not off the statements).
          const key = colorKey(paint);
          const domain = n
            .colorScopesAround()
            .find((s) => s._colorScales?.has(key))
            ?._colorScales!.get(key);
          const unit = domain && n.drawnScaleOf(domain);
          if (unit === undefined)
            throw new Error(
              `[gofish] a mark made after the color scales were fixed (a ` +
                `chart of domain(...), a legend) paints by ${
                  getValueField(paint) === undefined
                    ? "a value"
                    : `"${getValueField(paint)}"`
                }, but no mark around it is colored by it: a chart of ` +
                `domain(...) draws the scale its scope has, and makes none.`
            );
          (h._paintScales ??= new Map()).set(paint, unit);
        }
  }

  /** Every pattern this subtree paints with, each before the ones its unit
   *  paints with. */
  public patternsUnder(): ResolvedPattern[] {
    return patternsOf([...breadthFirst(this)]);
  }

  /** The color scopes around this node, nearest first, as the color pass
   *  set them (`resolveColorScale`); for a node made after the pass, its
   *  nearest visited ancestor's. Empty for a node the pass never reached. */
  private colorScopesAround(): readonly GoFishNode[] {
    for (let n: GoFishNode | undefined = this; n; n = n.parent)
      if (n._colorScopes !== undefined) return n._colorScopes;
    return [];
  }

  /** The scale of `domain` this node draws with: the one drawn under the
   *  range its statements give, else, where only marks further in draw it,
   *  the first one drawn over the domain. A node made after the pass (a
   *  chart of `domain(...)`) draws a scale the plot has, so a range stated
   *  on one is an error when the plot draws no scale with it. */
  private drawnScaleOf(domain: ColorDomain): ColorUnit | undefined {
    const keyAt = (n: GoFishNode): string => {
      const statements = n.statements();
      return rangeKey(
        resolveRoleEntries(rangeAround(statements, domain), statements)
      );
    };
    const key = keyAt(this);
    const drawn = domain.drawn.get(key);
    if (drawn !== undefined) return drawn;
    let made: GoFishNode = this;
    while (made._colorScopes === undefined && made.parent) made = made.parent;
    if (keyAt(made) !== key)
      throw new Error(
        `[gofish] a chart of domain(...) states a color for ` +
          `"${[...domain.names][0]}" in its \`scales\`, but it draws the ` +
          `scale the plot has. State the color on the chart around both.`
      );
    return domain.drawn.values().next().value;
  }

  /**
   * The color scale `domain(name)` reads at this node: the domain, in the
   * nearest color scope around the node that has one, whose values answer
   * to `name` as a key of `scales` (a unit's name, or a column's), drawn
   * with the range the statements around the node give it. Read after the
   * color pass and the gradients' fit; `owner` is the scope that holds
   * it. Undefined when no scope around the node colors by `name`.
   */
  public colorScaleNamed(
    name: string
  ): { unit: ColorUnit; owner: GoFishNode } | undefined {
    for (const scope of this.colorScopesAround())
      for (const domain of scope._colorScales?.values() ?? [])
        if (domain.names.has(name)) {
          const unit = this.drawnScaleOf(domain);
          if (unit !== undefined) return { unit, owner: scope };
        }
    return undefined;
  }

  /** The `scales` statements around this node that state a range,
   *  nearest first, which the color pass set (`resolveColorScale`); for a
   *  node made after the pass, its own `scales` first and then its
   *  parent's. */
  private statements(): readonly Scales[] {
    if (this._statements !== undefined) return this._statements;
    const around = this.parent?.statements() ?? OUTERMOST_STATEMENTS;
    return (this._statements = statesRange(this._scales)
      ? [this._scales!, ...around]
      : around);
  }

  /**
   * The font a text at this node is drawn in, given its `font` option
   * (`font`: a value of a unit such as `TextStyle("title")`, a value read
   * from a column, a literal font, or nothing) and its text style
   * (`style`, the default its kind of mark or guide refers to, as
   * `TextStyle("body")` for a `text`). A value is read through the font
   * ranges stated for its unit in the statements around this node, as a
   * color is ({@link fontRangesAround}, `fontThrough`); a field the font
   * leaves out is filled in from the style. `what` names the option for a
   * message.
   */
  public font(
    font: unknown,
    style: DatumValueImpl,
    what: string
  ): ResolvedFont {
    const statements = this.statements();
    const through = (v: DatumValueImpl): PartialFont =>
      fontThrough(
        getValue(v),
        v.fieldType?.HasLevels?.levels ?? [],
        fontRangesAround(statements, new Set(colorNames(v)))
      );
    const own: PartialFont =
      font === undefined
        ? {}
        : isValue(font)
          ? through(font as DatumValueImpl)
          : isFontSpec(font)
            ? literalFont(font, what)
            : (() => {
                throw new Error(
                  `${what} is ${JSON.stringify(font)}. A font is a text ` +
                    `style (TextStyle("title")), a field, or a literal ` +
                    `font ({ size: 14, weight: 600 }).`
                );
              })();
    return completeFont(fillFont(through(style), own), what);
  }

  /** The data values of this node that a range maps, whose columns a key
   *  of `scales` can name: its data-valued paints ({@link dataPaints})
   *  and a data-valued font, each with the part of a `scales` entry that
   *  gives its range. */
  public scaledValues(): ScaledValue[] {
    const font = (this.args as { font?: unknown } | undefined)?.font;
    const paints: ScaledValue[] = this.dataPaints().map((value) => ({
      value,
      part: "color",
    }));
    return isValue(font) ? [...paints, { value: font, part: "font" }] : paints;
  }

  /** Draw this node, made after the color pass to dress `content` (a ring
   *  of chrome around a chart), in the scopes of the content: a chart's
   *  axes and legends are the chart's, so a theme its `scales` states
   *  restyles them too, and a legend's paints are drawn with the color
   *  scales the chart owns, though the ring is around the chart's node. */
  public INTERNAL_dress(content: GoFishNode): void {
    this._statements ??= content._statements;
    this._colorScopes ??= content._colorScopes;
  }

  /** The color a value of a unit written by hand (`Tone("muted")`) is
   *  drawn with at this node: what its scopes' statements give it. For a
   *  guide drawn straight into the display list (a polar axis), which has
   *  no node of its own to hold the paint. */
  public roleColor(value: DatumValueImpl): string | undefined {
    const paint = roleColor(value, this.statements());
    return typeof paint === "string" ? paint : undefined;
  }

  /**
   * Fit the domain of every gradient the color pass made in this render
   * (this node is its root), once the keyed domains are built, reading each
   * scope's `scales` from them (`KeyedDomains.scalesOf`). A field has
   * one domain in a scope, everything its marks occupy in that field on any
   * channel: so a gradient's domain is the union of the values it colors
   * and the keyed domains of its unit in the scope that owns it
   * (`KeyedDomains.unitDomain`). A bar occupies 0 to its value, so a field
   * drawn as bars and filled by itself has a gradient from 0, while a field
   * drawn only as a fill keeps its own smallest to largest value. A domain
   * the scope states replaces that (`scales: { v: { domain: [0, 100] } }`),
   * and `Domain.extent().nice()` rounds it outward. Every gradient drawn
   * over one domain spans the same interval. Over a field of numbers that
   * diverges from a value (`Trait.diverging(midpoint)` on its unit, in every
   * column the domain reads), each puts its middle stop there
   * (`createGradientScale`).
   */
  public fitColorDomains(keyed: KeyedDomains): void {
    for (const scope of breadthFirst(this)) {
      if (scope._colorScales === undefined) continue;
      const scales = keyed.scalesOf(scope);
      for (const d of scope._colorScales.values()) {
        const gradients = [...d.drawn.values()].filter(
          (u) => u.colorConfig?._tag === "gradient"
        );
        if (gradients.length === 0) continue;
        const rule = domainRule(statedDomain(scales, d.names));
        let domain: [number, number];
        if (rule.values !== undefined) domain = [...rule.values];
        else {
          const numbers = d.values.filter(
            (v): v is number => typeof v === "number"
          );
          const occupied = keyed.unitDomain(scope, d.names);
          if (occupied !== undefined) numbers.push(occupied.min, occupied.max);
          domain = [minOf(numbers), maxOf(numbers)];
          if (rule.nice === true)
            domain = d3Nice(domain[0], domain[1], DEFAULT_AXIS_TICKS.count) as [
              number,
              number,
            ];
        }
        // A midpoint every column of the domain states; columns that state
        // none, or different ones, give the gradient none.
        const [midpoint] = d.midpoints;
        const diverges = d.midpoints.size === 1 ? midpoint : undefined;
        for (const unit of gradients) {
          unit.domain = [...domain];
          unit.scaleFn = createGradientScale(
            unit.colorConfig as GradientScale,
            domain,
            diverges
          );
        }
      }
    }
  }

  /** This node's type on each axis, or, with a `row`, that of the one row of
   *  it ({@link rowCount}): the type a node drawn for that row alone has. */
  public resolveUnderlyingSpace(row?: number): Size<UnderlyingSpace> {
    if (row !== undefined && this.rowCount > 1) {
      if (!hasUnits())
        return withUnits(this.walkUnits(), () =>
          this.resolveUnderlyingSpace(row)
        );
      return elaborateSize(
        this._resolveUnderlyingSpace([], [], this.constraints, row)
      );
    }
    if (this._underlyingSpace) {
      return this._underlyingSpace;
    }
    // The type walk runs inside one union-find of unknown units (measure.ts),
    // so a binding made anywhere in the figure holds everywhere in it. The
    // outermost call, the walk's root, installs the one it owns.
    if (!hasUnits()) {
      return withUnits(this.walkUnits(), () => this.resolveUnderlyingSpace());
    }
    this._beingTyped = true;
    try {
      // A child's size measured from an origin of its own (`nestsOwnSize`) is
      // no part of this node's type: a glyph's (#972), which its unit's scale
      // draws in its scope, not this node's σ, and one its own data centers
      // at a datum. Here the child is what a box of pixels is, a point where
      // its own data places it and UNDEFINED elsewhere (`spaceInParent`), and
      // a glyph size's unit never joins the unit of an axis it sits on, here
      // or above.
      const childSpaces = this.children.map((child) => {
        const spaces = child.resolveUnderlyingSpace();
        if (!(child instanceof GoFishNode)) return spaces;
        return ([0, 1] as const).some((dim) => child.nestsOwnSize(dim))
          ? ([
              child.spaceInParent(0),
              child.spaceInParent(1),
            ] as Size<UnderlyingSpace>)
          : spaces;
      });
      typeWalkDepth++;
      try {
        this._underlyingSpace = elaborateSize(
          this._resolveUnderlyingSpace(
            childSpaces,
            this.children,
            this.constraints
          )
        );
        // An aspect lock draws one value of its data size's unit as a
        // length on both axes, so it ties the unit (#1087). A size in pixels
        // is no value: a lock on it says nothing about the unit of a datum
        // the mark is centered at.
        if (
          this.aspectLock !== undefined &&
          this.ownDims?.some(({ size }) => isValue(size))
        )
          for (const space of this._underlyingSpace)
            if (isCONTINUOUS(space) && space.measure?.unit !== undefined)
              tieUnit(space.measure.unit);
      } catch (e) {
        // A measure clash knows its axis index; this node knows what that
        // axis is called here (`x`, `y`, or a coordinate space's own name).
        throw e instanceof MeasureClash
          ? e.named((axis) => this.axisName(axis))
          : e;
      } finally {
        typeWalkDepth--;
      }
    } finally {
      this._beingTyped = false;
    }
    return this._underlyingSpace;
  }

  /** Whether this node's type is being resolved: {@link
   *  resolveUnderlyingSpace} is running on it, so reading its type now
   *  would resolve it again (a cycle). */
  public get beingTyped(): boolean {
    return this._beingTyped;
  }
  private _beingTyped = false;

  /**
   * This node's y frame (see `axisDirection.ts`): its y direction and whether
   * it sits in a coordinate space, read off its resolved spaces and its
   * parent's frame. Resolved once, top-down; cleared with the spaces
   * (`clearUnderlyingSpace`), which every rewrite of the tree re-resolves.
   */
  public get yFrame(): YFrame {
    if (this._yFrame !== undefined) return this._yFrame;
    if (this._underlyingSpace === undefined)
      throw new Error(
        `[gofish] ${this.type}: its y direction was read before its spaces ` +
          `were resolved.`
      );
    return (this._yFrame = yFrameIn(this, this.parent?.yFrame ?? CANVAS_FRAME));
  }

  /** The axis names visible inside this node: the scope {@link
   *  resolveAliases} gives its children, folded from the root down by
   *  `axisScopeFor`, so the innermost coordinate space decides. */
  public axisScope(): AxisScope {
    const spaces: SpaceDeclaration[] = [];
    for (let n: GoFishNode | undefined = this; n; n = n.parent)
      if (n._space) spaces.push(n._space);
    return spaces.reduceRight(
      (scope, space) => axisScopeFor(space, scope),
      BASE_AXIS_SCOPE
    );
  }

  /** The name of axis `dim` where this node sits: the name the innermost
   *  enclosing coordinate space gives it (polar's `theta` / `r`, geo's `lon` /
   *  `lat`), or `x` / `y` (also inside a space that declares no names). */
  public axisName(dim: 0 | 1): string {
    const xy = dim === 0 ? "x" : "y";
    const named = Object.entries(this.axisScope().names).find(
      ([name, axis]) => axis === dim && name !== "x" && name !== "y"
    );
    return named?.[0] ?? xy;
  }

  /** Whether this node's parent nests it in a slot of its own on `dim` (a
   *  spread, grid or `tile` slot): a set of its own that sits in a frame of
   *  its own. A child nested at a datum is in its parent's set, so it is not
   *  in a slot. Read by a layer's σ solve (`solveLayerScales`). */
  public inSlot(dim: 0 | 1): boolean {
    const p = this.parent;
    if (p === undefined) return false;
    return childRole(p.sharing(), p.indexOfChild(this) ?? -1, dim) === "slot";
  }

  /** Whether this node's own data size on `dim` is a glyph size (#972): its
   *  unit is a glyph unit of its scale scope ({@link glyphUnitsIn}). Sizing,
   *  embedding, layout and the type walk all read it. See
   *  [glyph sizes](/internals/core/underlying-space#glyph-sizes-and-lengths-of-the-space). */
  public isGlyph(dim: 0 | 1): boolean {
    return this.sizeKind(dim) === "glyph";
  }

  /** Whether this node's own data size on `dim` is measured from an origin of
   *  its own, not in its parent's frame: a glyph's ({@link isGlyph}), and any
   *  size its own data centers at a datum, which reaches as far on each side
   *  of the datum. */
  public nestsOwnSize(dim: 0 | 1): boolean {
    return (
      this.isGlyph(dim) ||
      (this.ownCenter(dim) !== undefined && isValue(this.dataSize(dim)))
    );
  }

  /** The datum this node's own data centers it at on `dim` (`cx: "x"`), a
   *  column of them when it holds rows and no `row` is given, or undefined. */
  private ownCenter(dim: 0 | 1, row?: number): MaybeValue<number> | undefined {
    const own = this.ownDims?.[dim];
    const center = own && centerOf(own as Interval<MaybeValue<number>>);
    return isValue(center) ? at(center, row) : undefined;
  }

  /** The type this node brings its parent on `dim`. It is its own type,
   *  except where its size is measured from an origin of its own ({@link
   *  nestsOwnSize}): then its own type is its size, which the parent never
   *  sees, and to the parent it is a point where its own data centers it,
   *  and nothing where none does. A size at a
   *  datum is nested there whichever of the two states the datum, the mark
   *  (`circle({ cx, cy, r })`) or the parent that places it (a scatter). */
  public spaceInParent(dim: 0 | 1): UnderlyingSpace {
    const own = this.resolveUnderlyingSpace()[dim];
    if (!this.nestsOwnSize(dim)) return own;
    const center = this.ownCenter(dim);
    return center === undefined ? UNDEFINED : pointAt(center);
  }

  /** What this node's own data size is on `dim` ({@link SizeKind}), decided
   *  from facts the tree states before the type walk: the size's unit, the
   *  glyph units of the scope that owns the unit, and where the node is
   *  placed. It reads no type, so the type walk can ask it of a child
   *  (`resolveUnderlyingSpace`) and get the answer every later pass gets.
   *  It is kept with the node's claims (`_claimMemo`), and read again once
   *  they are cleared. */
  private sizeKind(dim: 0 | 1): SizeKind {
    const memo = this._claimMemo.sizeKinds;
    if (memo !== undefined) return memo[dim];
    // A size's unit reads the type walk's union-find.
    if (!hasUnits())
      return withUnits(this.walkUnits(), () => this.sizeKind(dim));
    const kindOn = (axis: 0 | 1): SizeKind => {
      const unit = this.ownSizeUnit(axis);
      if (unit === undefined) return "length";
      if (this.lengthByHand(axis)) return "length";
      if (this.glyphUnitsIn(unit).some((g) => sameUnitVar(g, unit)))
        return "glyph";
      // A size an aspect lock derives from a length of the other axis, where
      // a datum in another unit places the node, claims nothing there.
      return this.aspectLock?.derived(axis) === true &&
        (this.placedElsewhere(axis, unit) || this.sizedInPixels(axis))
        ? "follows"
        : "length";
    };
    return (this._claimMemo.sizeKinds = [kindOn(0), kindOn(1)])[dim];
  }

  /** The unit of this node's own data size on `axis`: the size it is given
   *  there, or, where its aspect lock derives that size, the size it is
   *  given on the other axis. Undefined where its size there is no data
   *  value in a unit (a literal, a length, none). */
  private ownSizeUnit(axis: 0 | 1): UnitVar | undefined {
    const size = this.dataSize(axis);
    if (!isValue(size)) return undefined;
    const q = getQuantity(size);
    return q === undefined ? undefined : unitOf(q);
  }

  /** Whether this node is placed at a datum on `axis` in a unit other than
   *  `unit` (#972): by its own value position there, or by the parent that
   *  places it at a datum there ({@link datumPlacement}). An own end (`min`
   *  or `max`) places the node only where it is given no data size on
   *  `axis`: an end and a data size on one axis are one span, `[x, x + w]`,
   *  so the size is a length from the end, in the end's unit, as a Gantt
   *  bar's `w` is a length of its `x`. Its `center` places it at its
   *  middle either way. */
  private placedElsewhere(axis: 0 | 1, unit: UnitVar): boolean {
    const other = (v: unknown): boolean => {
      const q = getQuantity(v);
      return q === undefined || !sameUnitVar(unitOf(q), unit);
    };
    const d = this.ownDims?.[axis];
    const positions =
      d === undefined
        ? []
        : isValue(sizeForType(d.size))
          ? [d.center]
          : [d.min, d.center, d.max];
    if (positions.some((pos) => isValue(pos) && other(pos))) return true;
    const at = this.datumPlacement(axis, unit);
    return at !== undefined && other(at.datum);
  }

  /** Where a datum places this node's size of `unit` on `axis` (#972): the
   *  parent that places it, or the node around it whose type its size is
   *  part of there, that node's index in it, and the datum. Its size
   *  reaches up through each parent that shares the axis with it (its own
   *  set, not nested), and stops at a slot, a node placed elsewhere, a
   *  coordinate space, a node with a size of its own there (its content
   *  fills that size, which is what a datum places), and a chart that owns
   *  the unit's scale. Undefined when nothing places it at a datum. */
  private datumPlacement(
    axis: 0 | 1,
    unit: UnitVar | undefined
  ): { parent: GoFishNode; index: number; datum: unknown } | undefined {
    for (let n: GoFishNode = this; ; ) {
      const p = n.parent;
      const i = p?.indexOfChild(n);
      if (p === undefined || i === undefined) return undefined;
      const plan = p.sharing();
      if (plan.datumPlaced?.[axis].has(i) === true)
        return { parent: p, index: i, datum: plan.datumPlaced[axis].get(i) };
      if (childRole(plan, i, axis) !== "shared") return undefined;
      if (p._space !== undefined || p.ownDims?.[axis]?.size !== undefined)
        return undefined;
      if (unit !== undefined && ownsUnit(p._scales, unit)) return undefined;
      n = p;
    }
  }

  /** The glyph units of the scale scope that owns `unit` around this node:
   *  the nearest node with `scales` that owns it, else the tree's root. A
   *  unit is a glyph unit of a scope when some node in the scope has a size
   *  in it that is given on an axis where a datum in another unit places
   *  the node ({@link placedElsewhere}), or that the unit's scale draws in
   *  pixels on an axis that is not in them ({@link sizedInPixels}). Then every size in that unit in the
   *  scope is a glyph size, whatever holds it, but one made a length by hand
   *  ({@link lengthByHand}). The units are collected once
   *  per tree, before the type walk: a size's unit, the sharing plans and
   *  the datums of `position` constraints are all stated before it, so no
   *  type is read. */
  private glyphUnitsIn(unit: UnitVar): UnitVar[] {
    let root: GoFishNode = this;
    while (root.parent !== undefined) root = root.parent;
    const byScope = (root._glyphUnits ??= collectGlyphUnits(root));
    if (byScope.size === 0) return [];
    return byScope.get(this.scaleScopeOf(unit)) ?? [];
  }

  /** The scale scope that owns `unit` around this node: the nearest node
   *  with `scales` that owns it, else the tree's root. */
  private scaleScopeOf(unit: UnitVar): GoFishNode {
    let n: GoFishNode = this;
    while (n.parent !== undefined && !ownsUnit(n._scales, unit)) n = n.parent;
    return n;
  }

  /** Adds to `byScope` the glyph units this node gives its scopes
   *  ({@link glyphUnitsIn}): the unit of each data size it has on an axis
   *  where a datum in another unit places it, under the scope that owns the
   *  unit. A unit its scope holds already needs no such test. */
  public seedGlyphUnits(byScope: Map<GoFishNode, UnitVar[]>): void {
    for (const axis of [0, 1] as const) {
      if (this.aspectLock?.derived(axis) === true) continue;
      const unit = this.ownSizeUnit(axis);
      if (unit === undefined) continue;
      const scope = this.scaleScopeOf(unit);
      const units = byScope.get(scope) ?? [];
      if (units.some((u) => sameUnitVar(u, unit))) continue;
      if (this.placedElsewhere(axis, unit) || this.sizedInPixels(axis))
        byScope.set(scope, [...units, unit]);
    }
  }

  /** The key of this node's unit on `dim` (`unitKeyOf`), or undefined when
   *  its space there has none. Read after the type walk, and kept with the
   *  claim walk's memos, which are cleared with its space. */
  public unitKeyAt(dim: 0 | 1): string | undefined {
    const spaces = this._underlyingSpace;
    if (spaces === undefined) return undefined;
    return (this._claimMemo.unitKeys ??= [
      unitKeyOf(spaces[0]),
      unitKeyOf(spaces[1]),
    ])[dim];
  }

  /** Whether this mark's data size on `axis` is drawn in pixels because the
   *  axis is not in pixels and the unit's scale states a `size`. That scale
   *  makes pixels of the data, so its size there is a pixel size, as a
   *  literal one is. A size made a length of the space by hand, or drawn
   *  through it, stays one. */
  private sizedInPixels(axis: 0 | 1): boolean {
    const unit = this.ownSizeUnit(axis);
    if (unit === undefined || this.children.length > 0) return false;
    if (measuredInPixels(this.measuredIn(axis))) return false;
    if (this.lengthByHand(axis)) return false;
    const scope = this.scaleScopeOf(unit);
    const scales =
      scope.parent === undefined
        ? this.tryGetRenderSession()?.scales
        : scope._scales;
    return statedSize(scales, unitVarNames(unit)) !== undefined;
  }

  /** Whether its size on `axis`, which is not in pixels, is a length of the
   *  space whatever its unit: one made so by hand ({@link sizeEmbedded}), or
   *  that of an outline drawn through the space. It is never a glyph size. */
  private lengthByHand(axis: 0 | 1): boolean {
    return (
      !measuredInPixels(this.measuredIn(axis)) &&
      (this.drawnThrough || this.sizeEmbedded(axis))
    );
  }

  /** Whether its size on `axis` is a length of the space by hand (`emX`,
   *  `embedded: true`). A text's box has no size to embed. */
  private sizeEmbedded(axis: 0 | 1): boolean {
    const box = (this.args?.dims as OwnDims<unknown> | undefined)?.[axis];
    return box?.embedded === true && box.size !== undefined;
  }

  /** The room this glyph is placed in on `dim` (#972): the cell a datum
   *  interval places it across there (`SharingPlan.cells`), by its parent
   *  or by the node around it whose type its size is part of
   *  ({@link datumPlacement}), else a point: the point it is placed at, or
   *  none, for a glyph no datum places. */
  private glyphRoom(dim: 0 | 1): GlyphRoom {
    // A size's unit reads the type walk's union-find.
    if (!hasUnits())
      return withUnits(this.walkUnits(), () => this.glyphRoom(dim));
    // Its own data centers it at a datum, whatever cell is around it.
    if (this.ownCenter(dim) !== undefined) return { kind: "point" };
    const at = this.datumPlacement(dim, this.ownSizeUnit(dim));
    const span = at?.parent.sharing().cells?.[dim].get(at.index);
    if (span === undefined) return { kind: "point" };
    return {
      kind: "cell",
      axis: dim,
      span,
      width: intervalWidth(
        (this._underlyingSpace![dim] as CONTINUOUS_TYPE).dataInterval ?? {
          min: 0,
          max: 0,
        }
      ),
    };
  }

  /** The σ this glyph is sized at on `dim`: its unit's σ at `frame`
   *  (`ScopeRegistry.glyphSigma`); with no `frame`, its points' bound. */
  public glyphSigma(
    dim: 0 | 1,
    frame?: readonly [number | undefined, number | undefined]
  ): number {
    return getScopeRegistry(this.getRenderSession()).glyphSigma(
      this.glyphUnitKey(dim),
      frame
    );
  }

  /** The key of this glyph's unit on `dim` in the scale scope that owns it
   *  there (`KeyedDomains.glyphUnitKey`): the glyphs of one unit in one
   *  scope share one σ. */
  private glyphUnitKey(dim: 0 | 1): string {
    return this.getRenderSession().keyedDomains!.glyphUnitKey(
      this,
      dim,
      this.unitKeyAt(dim)!
    );
  }

  /** This node's glyph rooms (#972): on each axis where it is a glyph
   *  (`isGlyph`), its unit's key in its scope and the room it is placed in there
   *  (`ScopeRegistry.fitGlyphs`). */
  public glyphRooms(): [string, GlyphRoom][] {
    return ([0, 1] as const)
      .filter((dim) => this.isGlyph(dim))
      .map((dim) => [this.glyphUnitKey(dim), this.glyphRoom(dim)]);
  }

  /** `claim` with its glyph and follows axes in pixels (#972): a glyph at a
   *  point claims its size at its points' bound, and a glyph in a cell or a
   *  following size claims nothing. A data size its own data centers at a
   *  datum claims half of itself on each side of the datum, whatever draws it
   *  ({@link centeredExtent}). See
   *  [glyph sizes](/internals/core/underlying-space#glyph-sizes-and-lengths-of-the-space). */
  private glyphClaim(
    claim: Size<Extent | undefined>,
    row?: number
  ): Size<Extent | undefined> {
    return ([0, 1] as const).map((dim) => {
      const e = claim[dim];
      if (e === undefined) return e;
      const center = this.ownCenter(dim, row);
      if (center !== undefined && this.measuredBox !== undefined)
        return centeredExtent(
          center,
          row === undefined
            ? this.measuredSizes(dim)
            : Float64Array.of(this.measuredBox(dim, row).size),
          Pwl.affine(0, 1),
          row === undefined ? this.rowCount : 1
        );
      const size = at(this.dataSize(dim) as MaybeValue<number>, row);
      if (center !== undefined && isValue(size))
        return centeredExtent(
          center,
          size,
          this.unitWidth(dim),
          row === undefined ? this.rowCount : 1
        );
      const kind = this.sizeKind(dim);
      if (kind === "length") return e;
      if (kind === "follows") return Extent(Pwl.ZERO);
      if (this.glyphRoom(dim).kind === "cell") return Extent(Pwl.ZERO);
      const sigma = this.glyphSigma(dim);
      return Extent(
        Pwl.constant(Pwl.at(e.ascent, sigma)),
        Pwl.constant(Pwl.at(e.descent, sigma))
      );
    }) as Size<Extent | undefined>;
  }

  /** The size of every row's {@link measuredBox}. */
  private measuredSizes(dim: 0 | 1): Float64Array {
    return Float64Array.from(
      { length: this.rowCount },
      (_, row) => this.measuredBox!(dim, row).size
    );
  }

  /** How wide one unit of this node's own data size on `dim` claims to be
   *  ({@link SizeKind}): σ for a length, its unit's own scale for a glyph,
   *  and nothing for a size that follows the other axis's. */
  private unitWidth(dim: 0 | 1): Pwl.Affine {
    const kind = this.sizeKind(dim);
    return Pwl.affine(
      kind === "length" ? 1 : 0,
      kind === "glyph" ? this.glyphSigma(dim) : 0
    );
  }

  /** How wide the widest of this mark's rows claims to be on `dim`, about
   *  its own place, given the mark's claim (`claim`, {@link glyphClaim}).
   *  For a mark its data centers, the claim also spans the datums it is
   *  centered at, which is no row's size. */
  private rowWidth(dim: 0 | 1, claim: Extent): Pwl.Value {
    const center = this.ownCenter(dim);
    if (center === undefined) return claim.width;
    if (this.measuredBox !== undefined)
      return Pwl.constant(
        this.measuredSizes(dim).reduce((a, b) => (a > b ? a : b))
      );
    const size = this.dataSize(dim) as MaybeValue<number>;
    if (isValue(size))
      return Pwl.scale(greatestSize(size), this.unitWidth(dim));
    const { min, max } = rangeOf(center);
    return Pwl.add(claim.width, Pwl.affine(min - max, 0));
  }

  /** One of this node's axis spaces on `dim` as the axis machinery sees it:
   *  placed ({@link placeBaseline}) when this node is the render root, whose
   *  scope places a free baseline at its `originPx`, so the root of a bar
   *  chart renders an absolute value axis over its free bars, or a chart: a
   *  chart is placed whole, its baseline with it, so a bar chart beside a
   *  caption draws the axis it draws on its own (#1170). Anywhere else a
   *  free space is still waiting for its parent to place it. */
  public placedSpace(space: UnderlyingSpace, dim: 0 | 1): UnderlyingSpace {
    return this.parent === undefined || this._chartBox !== undefined
      ? placeBaseline(space)
      : space;
  }

  /**
   * Whether this node draws its continuous axes (#1114 step 6):
   * axes are drawn around `chart()` boundaries, sized or not (#1257). The
   * ticks read their datums in the chart's frame (`position`'s `in`), so
   * they map with the σ the marks map with wherever it is solved: inside a
   * chart with a size of its own, or above one without. The render
   * root is an implicit chart and nothing more: it draws the axes of the
   * domains its own type covers, a bare low-level render's included. A piece
   * placed apart from it (detached, so the root's type does not cover it)
   * draws an axis only if it is a chart itself. No other node draws one.
   *
   * A chart is a boundary whether or not a chart is above it, and it never
   * draws a second axis: every chart nested in another is inside that
   * chart's one content node (`frameChart`), which (or whose chart) claims
   * each axis its type covers first, and a continuous axis has one owner.
   * A nested chart draws only an axis no node above it claimed.
   */
  private isAxisBoundary(): boolean {
    return (
      this._chartBox !== undefined ||
      startsScope(this._scales) ||
      this.parent === undefined
    );
  }

  /** Whether this node owns the scale of its content on `axis` (`scales`):
   *  its content's values there are in a scale of its own, which it fits and
   *  draws the axis of. */
  public ownsScaleOn(axis: 0 | 1): boolean {
    return this._ownScale?.[axis] !== undefined;
  }

  /** The type of what this node draws on `axis` in its own scope, which its
   *  axis is drawn over: the type it reports upward, or, where it owns its
   *  content's scale ({@link ownsScaleOn}), its content's, which it does not
   *  report. */
  public scopeSpace(axis: 0 | 1): UnderlyingSpace | undefined {
    return scopeSpaceOf(this, axis);
  }

  /** {@link scopeSpace} on both axes, once its types are resolved. */
  public scopeSpaces(): Size<UnderlyingSpace> | undefined {
    return (
      this._underlyingSpace && [scopeSpaceOf(this, 0)!, scopeSpaceOf(this, 1)!]
    );
  }

  /**
   * This node's per-axis size claims ({@link Extent}), memoized. Resolves the
   * types first (claims may read them), then the children's claims, then this
   * node's own claim hook. Every continuous axis gets a claim; a
   * non-continuous axis claims only when its content's room is σ-dependent
   * (a spread of magnitudes). With a `row`, it is the claim of the one row of
   * it ({@link rowCount}), which its own hull covers.
   */
  public resolveExtent(row?: number): Size<Extent | undefined> {
    if (row !== undefined && this.rowCount > 1) return this.rowClaim(row);
    if (this._extent) return this._extent;
    // A claim may lay a scope out to read its box (a `coord` with a size of
    // its own fits its interior in its claim), so it reads units as the
    // layout pass does. The outermost claim installs the walk's.
    if (!hasUnits())
      return withUnits(this.walkUnits(), () => this.resolveExtent());
    if (typeWalkDepth > 0)
      throw new Error(
        `[gofish] ${this.type}: a size claim was read during type inference. ` +
          `Types never read claims; compute this from the types instead.`
      );
    // A claim that reads itself has no answer: refs that place each
    // other's targets (two layers whose aligns each name a ref into the
    // other) are a cycle.
    if (this._beingClaimed)
      throw new Error(
        `[gofish] ${this.type}: its size claim depends on itself. Refs ` +
          `that place each other's targets (two layers that each align to ` +
          `a ref into the other) are a cycle; place one of them first.`
      );
    this._beingClaimed = true;
    try {
      return this.claimOnce();
    } finally {
      this._beingClaimed = false;
    }
  }
  private _beingClaimed = false;

  /**
   * What this node's axis `dim` is measured in where it sits: the unit the
   * innermost coordinate space around it declares for that coordinate
   * (`Coordinate.unit`), or pixels outside every space. A space's operand
   * (the shape it reads, `Coord.envelope(ref(glass))`) is its child but
   * not in its interior: it is measured as the space itself is.
   */
  public measuredIn(dim: 0 | 1): HasUnit {
    return innermostSpace(this)?._space!.coordinates[dim].unit ?? PIXEL;
  }

  /**
   * Per axis, the pixel size this mark is drawn at as a point of the space
   * it sits in; undefined where it is no point. It is the one record of
   * that. The mark's claim decides it, with the size it claims, which the
   * room at the space's rim reads ({@link reach}). Its layout then records
   * the size it has (a bubble in a cell claims none), which its drawing
   * reads ({@link drawnDims}).
   *
   * The relations that place the mark decide it. It is for a leaf whose size
   * on some axis not in pixels ({@link measuredIn}; a polar angle, in
   * radians) is in pixels: a literal size, a measured text, or data whose
   * scale states a `size` ({@link sizedInPixels}). On each axis it has a
   * pixel size on, it is a point where they read only its middle or its
   * baseline: its size moves nothing there. It claims nothing, lays out at
   * size 0 at the middle of its box, and is drawn at its pixel size about
   * the point the space maps that middle to. Where they read its edges
   * ({@link edgesRead}), its size is a length on an axis in pixels, and an
   * error on any other ({@link pointSizes}). A size in pixels beside one in
   * the space (an arc 12 px thick) is no point's: it is a length on an axis
   * in pixels. A size made a length of the space by hand (`emX`,
   * `embedded: true`) is one, and so is the size of an outline drawn
   * through the space ({@link drawnThrough}).
   */
  public pointSize: [number | undefined, number | undefined] = [
    undefined,
    undefined,
  ];

  /** Whether the relations of its space read this mark's edges on `dim`
   *  (`SharingPlan.reads`). The nearest one that reads it decides: its own
   *  position, else a relation of its parent, else one of a layer around
   *  that, whose box this mark's is part of. A box whose size comes from
   *  outside its content ({@link isScope}, {@link givenRoom}) has edges of
   *  its own, so nothing past it reads this mark's. */
  private edgesRead(dim: 0 | 1): boolean {
    const own = this.ownDims?.[dim];
    if ((own?.min ?? own?.center ?? own?.max) !== undefined) return false;
    // A relation can name a node deep inside its layer, so each layer is
    // asked about every node on the way down to this mark, nearest first.
    const down: string[] = [];
    for (let n: GoFishNode = this, p = n.parent; p; n = p, p = p.parent) {
      down.push(n.uid);
      const reads = p.sharing().reads?.[dim];
      const as = down.map((uid) => reads?.get(uid)).find((r) => r);
      if (as !== undefined) return as === "edges";
      if (n.givenRoom(dim) || p.isScope(dim)) return false;
    }
    return false;
  }

  /** The sizes this mark is a point at ({@link pointSize}), given its pixel
   *  size on each axis. Where its edges are read, it is no point: on an axis
   *  in pixels its size is a length, and on any other there is no length to
   *  read, which is an error. */
  private pointSizes(
    pixels: [number | undefined, number | undefined]
  ): [number | undefined, number | undefined] {
    const flat = ([0, 1] as const).map((dim) =>
      measuredInPixels(this.measuredIn(dim))
    );
    if (pixels.every((size, dim) => size === undefined || flat[dim]))
      return [undefined, undefined];
    return ([0, 1] as const).map((dim) => {
      const size = pixels[dim];
      if (size === undefined || size === 0 || !this.edgesRead(dim)) return size;
      if (flat[dim]) return undefined;
      const unit = unitPlural(this.measuredIn(dim));
      const key = this.key ? `(key: "${this.key}")` : "";
      throw new Error(
        `[gofish] ${this.type}${key}: its size on ${this.axisName(dim)} is ` +
          `in pixels, and the axis is in ${unit}, so it has no edges there. ` +
          `A gap between edges, a stack, a nest or an alignment at an edge ` +
          `reads them. Place it by its middle (\`Spacing.pitch(fr(1), ` +
          `{ at: "middle" })\`), or give it a size in the space ` +
          `(\`fr(1)\`, \`percent(10)\` or data).`
      );
    }) as [number | undefined, number | undefined];
  }

  /** How far this mark draws past its own box on every side: half its
   *  outline, and half its larger side as a point ({@link pointSize}). */
  public get reach(): number {
    const [w = 0, h = 0] = this.pointSize;
    return this.strokeOverhang + Math.max(w, h) / 2;
  }

  /** `claim` with each axis it is a point on ({@link pointSize}) collapsed
   *  to the middle of its box, less the middle's pixel offset from its
   *  origin (the point sits where its data puts it, or at its origin). */
  private pointClaim(
    claim: Size<Extent | undefined>,
    row?: number
  ): Size<Extent | undefined> {
    const point = row === undefined ? this.pointSize : this.pointIn(row);
    return claim.map((e, dim) => {
      if (e === undefined || point[dim] === undefined) return e;
      const center = this.ownCenter(dim as 0 | 1, row);
      if (center !== undefined) return impliedExtent(pointAt(center));
      const middle = extentMiddle(e);
      const at = Pwl.addConstant(middle, -Pwl.at(middle, 0));
      return Extent(at, Pwl.negate(at));
    }) as Size<Extent | undefined>;
  }

  /** The laid-out box of one row in this node's frame, or, with no `row`,
   *  its whole box ({@link rowCount}). */
  public localRowDims(row?: number): Dimensions | undefined {
    const boxes = this._rowBoxes;
    if (boxes === undefined || row === undefined) return this.intrinsicDims;
    return ([0, 1] as const).map((axis) => ({
      min: boxes[4 * row + 2 * axis],
      size: boxes[4 * row + 2 * axis + 1],
      embedded: this.fillsIn(axis, row) || this.intrinsicDims![axis].embedded,
    }));
  }

  /** Where the mark of row `row` has its own origin in this node's local
   *  frame ({@link rowAlone}): at the start of its box, which is its bottom
   *  where y runs up, or, in a text, at its anchor. */
  public rowOrigin(row: number): Size {
    const [x, y] = this.localRowDims(row)!;
    return [
      x.min! + this.beforeOrigin(0, row),
      this.yFrame.direction === -1
        ? y.min! + y.size! - this.beforeOrigin(1, row)
        : y.min! + this.beforeOrigin(1, row),
    ];
  }

  /** How many pixels of the box of row `row` are before its own origin on
   *  `dim`. A point of its space has its origin at the point. */
  public beforeOrigin(dim: 0 | 1, row: number): number {
    return this.pointIn(row)[dim] === undefined
      ? 0 - (this.measuredBox?.(dim, row).min ?? 0)
      : 0;
  }

  /** `dims` of row `row`, read from the row's own origin. */
  private fromRowOrigin(row: number, dims: Dimensions): Dimensions {
    const origin = this.rowOrigin(row);
    return ([0, 1] as const).map((axis) => ({
      ...dims[axis],
      min: dims[axis].min! - origin[axis],
    })) as Dimensions;
  }

  /** The box one row draws, or, with no `row`, the box that holds what
   *  every row draws: the laid-out box, widened on each axis it is a point
   *  on ({@link pointSize}) to its pixel size about the point. */
  public drawnDims(row?: number): Dimensions | undefined {
    if (!this.isPoint()) return this.localRowDims(row);
    if (row === undefined && this.rowCount > 1) {
      const rows = this.eachRow((r) => this.drawnDims(r)!);
      return this.intrinsicDims?.map((d, dim) => {
        const min = rows.reduce((lo, r) => Math.min(lo, r[dim].min!), Infinity);
        const max = rows.reduce(
          (hi, r) => Math.max(hi, r[dim].min! + r[dim].size!),
          -Infinity
        );
        return { ...d, min, size: max - min };
      });
    }
    return this.localRowDims(row)?.map((d, dim) => {
      if (this.pointSize[dim] === undefined) return d;
      const ink = this._rowInk?.[2 * (row ?? 0) + dim] ?? this.pointSize[dim];
      if (Number.isNaN(ink)) return d;
      const mid = d.min ?? 0;
      return { ...d, min: mid - ink / 2, size: ink };
    });
  }

  /** `f` of each row it holds. */
  private eachRow<T>(f: (row: number) => T): T[] {
    return Array.from({ length: this.rowCount }, (_, row) => f(row));
  }

  /** One row's box in its parent's frame, as {@link dims} is the whole
   *  mark's. */
  public rowDims(row: number): Dimensions {
    return this.rowCount === 1
      ? this.dims
      : combineDims(this.localRowDims(row), {
          translate: [this._projectTranslate(0), this._projectTranslate(1)],
        });
  }

  /** Where one row starts when this node is drawn at `transform`: there, or,
   *  when it holds several rows ({@link rowCount}), at the row's own origin. */
  private rowTransform(
    transform: Transform | undefined,
    row: number
  ): Transform | undefined {
    if (this.rowCount === 1) return transform;
    const [x, y] = displayTranslate(transform);
    const origin = this.rowOrigin(row);
    return { translate: [x + origin[0], y + origin[1]] };
  }

  /** The datum of one row: the mark's own, or the row's when it holds
   *  several ({@link rowCount}). It is what the row's items carry. */
  public rowDatum(row: number): any {
    return this._held?.datum(row) ?? this.datum;
  }

  /** Make this mark hold `rows`, one per row its channels' columns have
   *  ({@link rowCount}). */
  public holdRows(rows: HeldRows): void {
    this.rowCount = rows.count;
    this._held = rows;
    // Its operator centers the rows in the box its options state. A mark that
    // has no such box yet (a text) reads its place from them alone.
    this.ownDims ??= this.args?.dims as OwnDims<unknown> | undefined;
    this.uid = rows.uid ??= this.uid;
  }

  /** A step of the chart's run over the rows this mark holds
   *  (`interaction/steps.ts`): what `work` gives, or gave in the last run when `given` is the
   *  same, which holds all that `work` reads besides the rows. */
  public rowStep<T>(name: string, given: object, work: () => T): T {
    if (this._held === undefined) return work();
    return step(
      this.tryGetRenderSession()?.registrar?.steps,
      this._held,
      name,
      [given],
      work
    );
  }

  /** Whether it is a point of its space ({@link pointSize}). */
  private isPoint(): boolean {
    return this.pointSize[0] !== undefined || this.pointSize[1] !== undefined;
  }

  /**
   * The box of what it draws where its coordinate space draws it, when its
   * frame sits at `at` in the space's interior and `map` is how the space
   * draws a point of its interior. On each axis where it is ink (its box
   * says it does not embed there), the box is its middle, and the ink is
   * pixels around the mapped box: half its own size on each axis for a mark
   * that is ink on both, and half its thickness all round for a warped line.
   * A group's box holds what its own box maps to, and every point in it,
   * whose ink its box leaves out. A box that bends is bounded along its
   * edges, so a polar wedge's box holds the whole wedge. The box of a mark
   * that holds rows is the box around its rows', each drawn on its own; with
   * `row`, it is that row's.
   */
  public boxDrawnBy(
    map: (p: [number, number]) => [number, number],
    at: readonly [number, number],
    row?: number
  ): BoundingBox {
    if (row === undefined && this.rowCount > 1) {
      let box = this.boxDrawnBy(map, at, 0);
      for (let r = 1; r < this.rowCount; r++)
        box = union(box, this.boxDrawnBy(map, at, r));
      return box;
    }
    const local = this.drawnDims(row)!;
    const [x, y] = ([0, 1] as const).map((axis) => {
      const { min = 0, size = 0, embedded } = local[axis];
      const lo = at[axis] + min;
      const mid = lo + size / 2;
      return embedded === false
        ? { lo: mid, hi: mid, ink: size / 2 }
        : { lo, hi: lo + size, ink: undefined };
    });
    const image = boundaryImageBox(x.lo, x.hi, y.lo, y.hi, map);
    const thickness = Math.max(x.ink ?? 0, y.ink ?? 0);
    const flat = x.ink !== undefined && y.ink !== undefined;
    const [px, py] = flat ? [x.ink!, y.ink!] : [thickness, thickness];
    return this.pointsDrawnBy(map, at).reduce(union, {
      minX: image.minX - px,
      maxX: image.maxX + px,
      minY: image.minY - py,
      maxY: image.maxY + py,
    });
  }

  /** The boxes of the points of its space under it ({@link boxDrawnBy}).
   *  A space inside it draws its own interior, so its marks are not of
   *  this space. */
  private pointsDrawnBy(
    map: (p: [number, number]) => [number, number],
    at: readonly [number, number]
  ): BoundingBox[] {
    if (this._space !== undefined) return [];
    return this.children.flatMap((child) => {
      if (!(child instanceof GoFishNode)) return [];
      const to = [
        at[0] + (child.projectedTranslate(0) ?? 0),
        at[1] + (child.projectedTranslate(1) ?? 0),
      ] as const;
      return child.isPoint()
        ? [child.boxDrawnBy(map, to)]
        : child.pointsDrawnBy(map, to);
    });
  }

  /** The children this node's type, claim and scope are made of: all of
   *  them, or an `attach`'s mark alone. */
  private get ownChildren(): readonly GoFishAST[] {
    return this._oneSided ? this.children.slice(0, 1) : this.children;
  }

  /** Whether this mark has no size of its own on `dim` in row `row`, or, with
   *  no `row`, in some of the rows it holds. That row fills the room the mark
   *  is given, as a mark with no size does. */
  private fillsIn(dim: 0 | 1, row?: number): boolean {
    return hasGap(this.dataSize(dim), row);
  }

  /** The claim of one row ({@link resolveExtent}): the steps of the claim of
   *  a leaf with a size of its own, which every mark that holds rows is
   *  (`marks/rowMarks.ts`), read over that row. */
  private rowClaim(row: number): Size<Extent | undefined> {
    this.resolveExtent();
    if (!hasUnits())
      return withUnits(this.walkUnits(), () => this.rowClaim(row));
    const claim = this.bareRowClaim(row);
    const o = this.claimedOverhang;
    return o === 0
      ? claim
      : (claim.map((e) => e && padExtent(e, o)) as Size<Extent | undefined>);
  }

  /** {@link rowClaim} less the mark's outline. */
  private bareRowClaim(row: number): Size<Extent | undefined> {
    const own = this._resolveExtent(
      [],
      [],
      this.resolveUnderlyingSpace(row),
      [],
      this.constraints,
      row
    );
    return this.pointClaim(this.glyphClaim(own, row), row).map((e, dim) =>
      this.fillsIn(dim as 0 | 1, row) ? undefined : e
    ) as Size<Extent | undefined>;
  }

  /**
   * The mark of row `row` by itself: the type, the claim and, once it is laid
   * out, the local box that a node of its own would have, which an operator
   * places by a constraint. Here the operator gives the node that holds every
   * row their centers instead (`marks/rowMarks.ts`), so its own type, claim
   * and boxes have the place of each row in them. A ref to the row stands for
   * the mark, so it reads these, and its place as any ref reads its target's
   * (`planPlacement`, {@link rowOrigin}).
   */
  public rowAlone(row: number) {
    const node = this;
    return {
      get type(): Size<UnderlyingSpace> {
        return ([0, 1] as const).map((axis) =>
          glyphAxis(
            undefined,
            at(node.dataSize(axis), row) as MaybeValue<number>
          )
        ) as Size<UnderlyingSpace>;
      },
      get claim(): Size<Extent | undefined> {
        return node.resolveExtent(row).map((e, dim) => {
          const before = node.beforeOrigin(dim as 0 | 1, row);
          return (
            e && Extent(Pwl.addConstant(e.width, -before), Pwl.constant(before))
          );
        }) as Size<Extent | undefined>;
      },
      get box(): Dimensions | undefined {
        const box = node.localRowDims(row);
        return box && node.fromRowOrigin(row, box);
      },
    };
  }

  /** One run of {@link resolveExtent}. */
  private claimOnce(): Size<Extent | undefined> {
    const spaces = this.resolveUnderlyingSpace();
    const childSpaces = this.children.map((c) => c.resolveUnderlyingSpace());
    const childExtents = this.children.map((c) => c.resolveExtent());
    const own = this._resolveExtent(
      childExtents,
      childSpaces,
      spaces,
      this.children,
      this.constraints
    );
    const glyph = this.glyphClaim(own);
    const pixels = ([0, 1] as const).map((dim) => {
      const claim = glyph[dim];
      if (
        this.children.length > 0 ||
        this.drawnThrough ||
        this.sizeEmbedded(dim) ||
        claim === undefined
      )
        return undefined;
      const width = this.rowWidth(dim, claim);
      return Pwl.isConstant(width) ? Pwl.at(width, 0) : undefined;
    }) as [number | undefined, number | undefined];
    this.pointSize = this.pointSizes(pixels);
    const extent = this.pointClaim(glyph);
    // Where the rows are points, one with no size on an axis is none, and its
    // size on the other can be a length ({@link pointIn}).
    if (this.isPoint() && (this.fillsIn(0) || this.fillsIn(1))) {
      const lengths: Size<Extent | undefined>[] = [];
      for (let row = 0; row < this.rowCount; row++)
        if (this.fillsIn(0, row) || this.fillsIn(1, row))
          lengths.push(this.bareRowClaim(row));
      for (const dim of [0, 1] as const)
        extent[dim] &&= hullExtent([
          extent[dim],
          ...lengths.flatMap((claim) => claim[dim] ?? []),
        ]);
    }
    if (this._plotExtent !== undefined)
      this._plotExtent =
        this._plotExtent === own
          ? extent
          : this.pointClaim(this.glyphClaim(this._plotExtent));
    // A node fills the room it is given when it has no size of its own: a
    // leaf with no claim, a node whose room is given to it from outside
    // its content (`isScope`), or a node with no size of its own whose
    // children all fill. A scope of its own claims none of its content
    // outward, since its content's claim is in its own σ. Where the room is
    // a share (`inShare`), a node that fills claims one σ of the scope
    // around it (#493 piece 3), and a scope of its own adds what its chrome
    // reaches past that σ (`aroundShare`). In a scope that data sizes, only
    // a part of a chain is a share: it is one data unit wide, and its chain
    // warns that the axis mixes data-driven and flexible sizes
    // (`warnFlexibleSizes`).
    const scopePlot: Size<Extent | undefined | null> = [null, null];
    const shares: [boolean, boolean] = [false, false];
    const ranges: Size<Extent | undefined> = [undefined, undefined];
    this._claimMemo.fills = ([0, 1] as const).map((dim) => {
      const own = this.ownsScope(dim);
      const scope = !own && this.isScope(dim);
      const fills =
        this.children.length > 0
          ? this.fillsBy(
              dim,
              (c) => c._claimMemo.fills?.[dim] === true,
              own,
              scope
            )
          : extent[dim] === undefined && this.inkOn?.[dim] !== true;
      const forms =
        scope && extent[dim] !== undefined
          ? plotForms(extent[dim], (this._plotExtent ?? extent)[dim], (claim) =>
              this.widenToDomain(dim, this.scopeSpace(dim), claim)
            )
          : undefined;
      if (scope) extent[dim] = undefined;
      // The scope the node's own claim is in: the one around it, for a
      // scope of its own.
      const sharesScope = !(scope ? this.parent! : this)
        .scopeOf(dim)
        .carriesData(dim);
      if (
        fills &&
        extent[dim] === undefined &&
        this.inShare(dim) &&
        (sharesScope || this.inSlot(dim))
      ) {
        const weight =
          (this.shareOf(dim) as Pwl.Affine | undefined) ?? Pwl.SIGMA;
        const share =
          forms === undefined ? undefined : aroundShare(forms, weight);
        extent[dim] = share?.whole ?? Extent(weight);
        if (scope) scopePlot[dim] = share?.plot ?? extent[dim];
        shares[dim] = true;
      } else if (scope) {
        // A node that owns its content's scale on an axis that runs across
        // its siblings takes its range from them: its plot is theirs, and
        // its chrome reaches past it (`rangeOf`).
        const range =
          fills && forms !== undefined ? this.rangeOf(dim) : undefined;
        const around = range && aroundPlot(forms!, range);
        extent[dim] = around?.whole;
        scopePlot[dim] = around?.plot;
        ranges[dim] = around?.whole;
      }
      return fills;
    }) as [boolean, boolean];
    this._claimMemo.shares = shares;
    this._claimMemo.ranges = ranges;
    // A node reads the room it is given where something in it fills that
    // room: it fills, or it has no scope of its own and some child reads
    // the room it hands that child.
    this._claimMemo.reads = ([0, 1] as const).map((dim) => {
      if (this.children.length === 0)
        return this._claimMemo.fills![dim] || this.fillsIn(dim);
      const own = this.ownsScope(dim);
      return (
        !own &&
        (this.isScope(dim) ||
          this.ownChildren.some(
            (c) => c instanceof GoFishNode && c._claimMemo.reads?.[dim] === true
          ))
      );
    }) as [boolean, boolean];
    // Its flexible parts and gaps, checked once per axis it lays out
    // (`warnFlexibleSizes`).
    warnFlexibleSizes(this, 0);
    warnFlexibleSizes(this, 1);
    if (scopePlot[0] !== null || scopePlot[1] !== null) {
      const plot = this._plotExtent ?? extent;
      this._plotExtent = [
        scopePlot[0] === null ? plot[0] : scopePlot[0],
        scopePlot[1] === null ? plot[1] : scopePlot[1],
      ];
    }
    for (const dim of [0, 1] as const) {
      if (
        isCONTINUOUS(spaces[dim]) &&
        extent[dim] === undefined &&
        !this.isScope(dim)
      )
        throw new Error(
          `[gofish] ${this.type}: axis ${dim} has a continuous type but no ` +
            `size claim. Every continuous axis has a claim.`
        );
    }
    // A drawn outline takes room as dressing does: the claim reaches past
    // the box by it, and the plot is the box, so a chain still lays the
    // shape by its box. Inside a coordinate space a claim is in the space's
    // own units, not pixels, and the space holds its interior's outlines
    // itself (`coord`).
    const o = this.claimedOverhang;
    if (o > 0 && extent.some((e) => e !== undefined)) {
      this._plotExtent ??= extent;
      this._extent = extent.map((e) =>
        e === undefined ? undefined : padExtent(e, o)
      ) as Size<Extent | undefined>;
      return this._extent;
    }
    this._extent = extent;
    return extent;
  }

  /** The outline this node's claim reaches past its box by: its
   *  {@link strokeOverhang}, or 0 inside a coordinate space (a `coord` above
   *  it), whose interior is laid out in the space's own coordinates and which
   *  holds its interior's outlines itself. */
  public get claimedOverhang(): number {
    const o = this.strokeOverhang;
    return o > 0 && this.parent?.yFrame.inCoord === true ? 0 : o;
  }

  /** This node's own claim rule over `childExtents` in place of its
   *  children's claims, without the outline it adds: what it composes from
   *  any form of its children. The plan (`solver/plan.ts`) reads a
   *  node's box this way, from its children's boxes. */
  public composeExtent(
    childExtents: Size<Extent | undefined>[]
  ): Size<Extent | undefined> {
    return this._resolveExtent(
      childExtents,
      this.children.map((c) => c.resolveUnderlyingSpace()),
      this.resolveUnderlyingSpace(),
      this.children,
      this.constraints
    );
  }

  /** Whether the room this node is given on `axis` is a share: it is in a
   *  slot (a spread or grid slot), or inside a node that is, short of a
   *  scope ({@link isScope}). A node in no slot (a rule laid over a bar
   *  chart) is given the whole room of what holds it, and a node its parent
   *  gives a room ({@link givenRoom}: a region's cell, a `tile` cell) is
   *  given that room. */
  private inShare(axis: 0 | 1): boolean {
    for (let n: GoFishNode | undefined = this; n !== undefined; ) {
      if (n.givenRoom(axis)) return false;
      if (n.inSlot(axis)) return true;
      n = n.parent;
      if (n?.isScope(axis) === true) return false;
    }
    return false;
  }

  /** Whether this node's parent gives it its room on `axis`, from outside
   *  its content: a region's cell (a `partition` cell) or a `tile` cell
   *  (`SharingPlan.rooms`). A child its own data places in its parent's
   *  frame ({@link placedByOwnData}: a layer of marks in a cell, or a
   *  partition inside another's cell) is in its cell already and reads the
   *  parent's frame, so the cell is not its room. */
  public givenRoom(axis: 0 | 1): boolean {
    const p = this.parent;
    if (p === undefined) return false;
    const i = p.indexOfChild(this) ?? -1;
    if (p.sharing().rooms?.[axis].has(i) !== true) return false;
    return !placedByOwnData(p, i, axis);
  }

  /** Whether what this node holds on `axis` is in a σ of its own, not its
   *  parent's: it is a scope ({@link isScope}), or a glyph
   *  ({@link isGlyph}), whose size its unit's scale draws. */
  public inOwnSigma(axis: 0 | 1): boolean {
    return this.isScope(axis) || this.isGlyph(axis);
  }

  /**
   * Whether this node is a σ-scope of its own on `axis` (#1114, #1176 step
   * 5): the room it is given there is fixed from outside its content, so it
   * solves σ for its content in that room. That is a node with a size of
   * its own, a literal or a data value; a coordinate space; a node whose
   * room its parent gives
   * it ({@link givenRoom}: a region's cell, a `tile` cell), with content
   * that σ sizes (of any type but UNDEFINED: data, or a chain of keyed
   * parts); and a node of pinned data in a slot (a facet panel). Content
   * that σ does not size (a text, a shape that fills) has nothing to solve,
   * and keeps its own size in its room. The render root is the top scope,
   * whose room is the canvas.
   */
  public isScope(axis: 0 | 1): boolean {
    if (this.ownsScope(axis)) return true;
    // A node that owns its content's scale (`scales`) maps none of its
    // values into its parent's σ, so the room it is given there is fixed
    // from outside its content: its share along a chain, its siblings' plot
    // across them ({@link rangeOf}), and the whole room among owners.
    if (this.ownsScaleOn(axis)) return true;
    if (this.children.length === 0 || this.parent === undefined) return false;
    if (this.shareOf(axis) !== undefined) return true;
    const space = this._underlyingSpace?.[axis];
    return (
      (this.givenRoom(axis) && space !== undefined && !isUNDEFINED(space)) ||
      (originIs(space, "pinned") && this.inSlot(axis))
    );
  }

  /** The scope this node's content is in on `axis`: the nearest scope at
   *  or above it ({@link isScope}), or the root. */
  public scopeOf(axis: 0 | 1): GoFishNode {
    let scope: GoFishNode = this;
    while (scope.parent !== undefined && !scope.isScope(axis))
      scope = scope.parent;
    return scope;
  }

  /** The scope this node's content is in on `axis` ({@link scopeOf}), where
   *  the node has the whole of that scope to lay its parts out in. Undefined
   *  where it or a node above it is nested in part of the scope: a slot, a
   *  datum's place, or a room it is given ({@link givenRoom}). A pixel
   *  position moves a node and nests it in nothing. */
  public unnestedScope(axis: 0 | 1): GoFishNode | undefined {
    let n: GoFishNode = this;
    while (n.parent !== undefined && !n.isScope(axis)) {
      const p: GoFishNode = n.parent;
      const nested = p.sharing().nested[axis].has(p.indexOfChild(n) ?? -1);
      if (nested || n.givenRoom(axis)) return undefined;
      n = p;
    }
    return n;
  }

  /**
   * This node's own size on `axis` when it is a length (#1176 step 6),
   * laid out in its room, as a value in σ: a constant where the room is
   * known before the layer solve (a percent of a node with a size of its
   * own, or of the canvas), `ρσ` for a percent of a band, and `kσ` for
   * `fr(k)`, a weight in its nearest scope. Undefined when its size there
   * is no length.
   */
  public ownLength(axis: 0 | 1): Pwl.Value | undefined {
    const len = this.lengthOn(axis);
    if (len === undefined) return undefined;
    const memo = this._claimMemo.lengths[axis];
    if (memo !== undefined) return memo;
    const v = lengthIn(len, () =>
      this.parent === undefined
        ? this.canvasRoom(axis)
        : this.parent.roomFor(axis, `${this.type}'s ${printLength(len)}`, this)
    );
    this._claimMemo.lengths[axis] = v;
    return v;
  }

  /**
   * The gap `c` lays out between the parts this node places along `axis`
   * (a chain's spacing, a table's gap between tracks), as a value in the σ
   * of the scope the parts are in (#1176 step 6): pixels as given, a
   * percent of this node's room ({@link roomFor}), and `kσ` for `fr(k)`, a
   * flexible part of the chain. It is read, never written into `c`: the
   * claim walk and layout both read it here, once per constraint and axis.
   */
  public gapOf(c: GapConstraint, axis: 0 | 1): Pwl.Value {
    const spacing = spacingOn(c, axis) ?? 0;
    if (typeof spacing === "number") return Pwl.constant(spacing);
    const memo = this._claimMemo.gaps.get(c) ?? [undefined, undefined];
    const known = memo[axis];
    if (known !== undefined) return known;
    const what = `${c.type === "grid" ? "table's " : ""}spacing ${printLength(spacing)}`;
    const v = lengthIn(spacing, () => this.roomFor(axis, what));
    memo[axis] = v;
    this._claimMemo.gaps.set(c, memo);
    return v;
  }

  /** Whether this node's claim on `axis` is one share of the scope around
   *  it, a σ weight: it fills a share it is given and has no claim of its
   *  own there (see {@link resolveExtent}). */
  public isShare(axis: 0 | 1): boolean {
    this.resolveExtent();
    return this._claimMemo.shares?.[axis] === true;
  }

  /**
   * The range this node takes from its parent on `axis`. This is the one
   * rule for where a node that owns its content's scale there
   * ({@link ownsScaleOn}, an owner) puts its plot; chrome only adds
   * around it, so the rule is the same with axes or without, at any depth:
   *
   *   - an owner with a size of its own there maps its domain into that
   *     size;
   *   - an owner whose parent maps a domain there, from siblings that share
   *     it, takes its range from them: its plot is the plot that domain
   *     takes, in the σ of the scope around it, about its parent's data 0,
   *     which is its origin and its baseline;
   *   - any other owner (along a chain, among owners, beside content that
   *     carries no data there) fills the room it is given, less its chrome,
   *     and shares no data 0 with its parent: its baseline is its start
   *     ({@link baselineIsStart}).
   *
   * In each case its zero sits in its plot where its own domain puts it.
   * The parent's domain is its scope's type ({@link scopeSpace}), which an
   * owner parent keeps though it reports none. This returns that plot,
   * the domain its parent maps there, or undefined where it takes none.
   */
  private rangeOf(axis: 0 | 1): Extent | undefined {
    const parent = this.parent;
    if (!this.ownsScaleOn(axis) || parent === undefined) return undefined;
    const space = parent.scopeSpace(axis);
    const implied = space && impliedExtent(space);
    return implied && parent.widenToDomain(axis, space, implied);
  }

  /** This node's claim on `axis` where it takes its range from its
   *  siblings ({@link rangeOf}): its plot with its chrome around it, about
   *  its origin, its parent's data 0. */
  private rangedClaim(axis: 0 | 1): Extent | undefined {
    this.resolveExtent();
    return this._claimMemo.ranges?.[axis];
  }

  /** The type its parent seats this node by on `axis` (`seatInScope`): the
   *  type it reports, or, where it takes its range from its siblings
   *  ({@link rangeOf}), a free magnitude's, since its origin, its baseline,
   *  is its parent's data 0 though it reports no type there. */
  public seatSpace(axis: 0 | 1): UnderlyingSpace | undefined {
    const reported =
      this._underlyingSpace === undefined
        ? undefined
        : this.spaceInParent(axis);
    const parent = this.parent?.scopeSpace(axis);
    return this.ownsScaleOn(axis) &&
      this.rangedClaim(axis) !== undefined &&
      parent !== undefined &&
      isCONTINUOUS(parent)
      ? CONTINUOUS(parent.dataInterval, "free")
      : reported;
  }

  /** Where this node takes its range from its siblings ({@link rangeOf}),
   *  its box on `axis` at the σ `sigma` it is handed: its size, and how far
   *  its origin is past its start. Its frame is measured from that origin
   *  (`layer`), so its parent seats it by its baseline at its data 0. */
  public rangedBox(
    axis: 0 | 1,
    sigma: number | undefined
  ): { size: number; origin: number } | undefined {
    const claim = this.rangedClaim(axis);
    return claim === undefined || sigma === undefined
      ? undefined
      : {
          size: Pwl.at(claim.width, sigma),
          origin: Pwl.at(claim.descent, sigma),
        };
  }

  /** This node's own size on `axis` in pixels when it is a length known
   *  before the layer solve ({@link ownLength}): a percent of a room of
   *  known size. Undefined when it has no length there or the length is a
   *  share ({@link shareOf}). */
  public lengthPx(axis: 0 | 1): number | undefined {
    const v = this.ownLength(axis);
    return v !== undefined && Pwl.isConstant(v) ? Pwl.at(v, 0) : undefined;
  }

  /** This node's own size on `axis` when it is a share of its nearest
   *  scope: `fr(k)`, or a percent of a band ({@link ownLength}). Such a
   *  node is given its room from outside its content, so it is a scope for
   *  its content ({@link isScope}). */
  public shareOf(axis: 0 | 1): Pwl.Value | undefined {
    const v = this.ownLength(axis);
    return v && !Pwl.isConstant(v) ? v : undefined;
  }

  /** Its own `w`/`h` on `axis` when that is a length (`percent(30)`,
   *  `fr(2)`), read from its own box ({@link ownDims}). */
  public lengthOn(axis: 0 | 1): Length | LengthValue | undefined {
    const size = this.ownDims?.[axis]?.size;
    return isLength(size) ? size : undefined;
  }

  /**
   * The size this node fixes for itself on `axis`, from its own box
   * ({@link ownDims}): pixels or a data value as given, and a length's
   * pixels where its room is known before the layer solve
   * ({@link lengthPx}). Undefined where it gives no size, and where its
   * length is a share of its scope ({@link shareOf}): the scope sizes it,
   * so it fills the room it is given, as a node with no size does.
   */
  public fixedSize(axis: 0 | 1): MaybeValue<number> | undefined {
    const size = this.ownDims?.[axis]?.size;
    return isLength(size)
      ? this.lengthPx(axis)
      : (size as MaybeValue<number> | undefined);
  }

  /**
   * Whether this node has a size of its own on `axis` (#1257): a literal or
   * data size, a percent, or a leaf that claims a size (a measured text, a
   * rect with a height). Anything else (a rect with no height, a layer with
   * no size of its own, an `fr` weight) is laid out in the room its parent
   * gives it: its whole room in an overlay, and along a chain its need,
   * plus its share of the slack where its room reaches something that
   * fills it ({@link readsRoom}; `chainRooms` in `layer`).
   *
   * A ring of chrome ({@link _chromeRing}) is sized where the box it
   * dresses is ({@link dressedBox}): a chart's `w`/`h` are on its plot.
   */
  public sizedOn(axis: 0 | 1): boolean {
    const box = this.dressedBox();
    const len = box.lengthOn(axis);
    if (len !== undefined) return !isFr(len);
    if (box.children.length === 0)
      return box.resolveExtent()[axis] !== undefined && !box.isShare(axis);
    return box.claimWalk?.ownSize(axis) !== undefined || box.ownsScope(axis);
  }

  /** The weight of this node's share of a chain's slack on `axis`: `k` for
   *  `fr(k)`, and 1 for a node with no size of its own. A ring of chrome
   *  has the weight of the box it dresses ({@link sizedOn}). */
  public flexWeight(axis: 0 | 1): number {
    const len = this.dressedBox().lengthOn(axis);
    return (len === undefined ? undefined : frWeight(len)) ?? 1;
  }

  /** Its own box on `axis` ({@link ownDims}) with the size it fixes for
   *  itself ({@link fixedSize}): a length's pixels, or none for a share of
   *  its scope, which fills its room. */
  public fixedBox(axis: 0 | 1): Interval<MaybeValue<number>> {
    return {
      ...(this.ownDims?.[axis] as Interval<MaybeValue<number>>),
      size: this.fixedSize(axis),
    };
  }

  /** The room of the render root on `axis`: the render's size, or the
   *  default canvas where the render gives none (a data σ is solved in it
   *  there too). */
  private canvasRoom(axis: 0 | 1): Pwl.Value {
    const given = this.tryGetRenderSession()?.canvas?.[axis];
    return Pwl.constant(given ?? DEFAULT_CANVAS_SIZE);
  }

  /**
   * The room a length `what` is laid out in when this node holds it on
   * `axis` (#1176 step 6): the room this node lays its children out in, for
   * a child's own size, and its own room, for one of its own options (a
   * spread's spacing). A node with a size of its own is that room (its
   * plot: its chrome adds outside it). A node whose room is a share of the
   * scope around it and that its content does not size (a band: an overlay
   * of parts that fill one share) has `σ` as its room. The render root has
   * the canvas, and a coordinate that cycles has its sweep (a full turn),
   * in its own units. A node that hugs its content has no room of its own, so it
   * passes the question to its parent (the Typst rule): no length is ever a
   * share of a box its own content sizes, so no fixed point is solved.
   *
   * A room that is given only at layout, from outside a scope whose content
   * is in a σ of its own (a share-sized node, a facet panel, a region cell,
   * a `tile` cell, a coordinate space, the edge an `attach` lays its contents
   * along), is neither a constant nor a σ term
   * of the content's scope, so a percent there is an error.
   * TODO(#1176): a percent inside such a scope needs its room, a term of the
   * outer σ, inside the inner scope's claim.
   */
  public roomFor(axis: 0 | 1, what: string, child?: GoFishNode): Pwl.Value {
    // `from` is the child of `n` the length is in, when it is not `n`'s own.
    for (let n: GoFishNode = this, from = child; ; from = n, n = n.parent!) {
      const sweep = n._space?.sweep?.[axis];
      if (sweep !== undefined) return Pwl.constant(sweep);
      const len = n.lengthOn(axis);
      if (len !== undefined) {
        const px = n.lengthPx(axis);
        if (px !== undefined) return Pwl.constant(px);
        throw new Error(
          `${what}: its room is ${n.type}'s ${printLength(len)}, a share of ` +
            `the scope around it, which a percent inside it cannot be laid ` +
            `out in yet. Give ${n.type} a size in pixels, or use fr inside it.`
        );
      }
      const own = n.claimWalk?.ownSize(axis);
      if (typeof own === "number") return Pwl.constant(own);
      // A node that owns its scope with no size of its own is a coordinate
      // space.
      const given =
        own !== undefined
          ? `${n.type}'s size, which is data`
          : n.ownsScope(axis)
            ? "a coordinate space, whose room is in its own units (#1238)"
            : n.parent !== undefined && n.isScope(axis)
              ? `the room ${n.type} is given at layout (a facet panel, a ` +
                `region cell or a tile cell)`
              : (n._oneSided && from !== undefined && from !== n.children[0]) ||
                  (n.isBand(axis) && n.onEdge(axis))
                ? "the edge it is attached to, whose length is known at layout"
                : undefined;
      if (given !== undefined)
        throw new Error(
          `${what}: its room is ${given}, which a percent cannot be laid ` +
            `out in yet. Use pixels or fr there.`
        );
      if (n.parent === undefined) return n.canvasRoom(axis);
      if (n.isBand(axis)) return Pwl.SIGMA;
    }
  }

  /** Whether this node is in what an `attach` lays along an edge, short of
   *  a scope: the σ it is drawn at is the mark's, not a share of the edge. */
  private onEdge(axis: 0 | 1): boolean {
    for (let n: GoFishNode = this; n.parent !== undefined; n = n.parent) {
      if (n.parent._oneSided && n.parent.children[0] !== n) return true;
      if (n.isScope(axis)) return false;
    }
    return false;
  }

  /** Whether this node's room on `axis` is one share of its scope, a band
   *  ({@link roomFor}): it is in a share, it is no chain along the axis
   *  (whose parts each take a share), and what it holds fills the room it
   *  is given: at least one part, and every part but those sized by a
   *  length of their own, which never size the node that holds them. */
  private isBand(axis: 0 | 1): boolean {
    if (this.children.length === 0 || !this.inShare(axis)) return false;
    if (chainOn(this, axis) !== undefined) return false;
    let filled = false;
    for (const c of this.ownChildren) {
      if (c instanceof GoFishNode && c.lengthOn(axis) !== undefined) continue;
      if (!(c instanceof GoFishNode) || !c.fillsShape(axis)) return false;
      filled = true;
    }
    return filled;
  }

  /** Whether this node fills the room it is given on `axis`, read without
   *  the claims of what it holds (as {@link fillsRoom} is read with them),
   *  so a length's room walk can ask it of a node whose claim it is part
   *  of: a node sized by a length of its own, a scope, a leaf with no claim
   *  there, or a node whose children all fill. */
  private fillsShape(axis: 0 | 1): boolean {
    if (this.lengthOn(axis) !== undefined) return true;
    if (this.children.length > 0)
      return this.fillsBy(axis, (c) => c.fillsShape(axis));
    return (
      !this.ownsScope(axis) && (this.isScope(axis) || this.fillsRoom(axis))
    );
  }

  /** Whether this node, which holds children, fills the room it is given
   *  on `axis`, where `childFills` says whether a child does: it has no
   *  scope of its own (`own`), and its room is given to it from outside its
   *  content (`scope`) or every child fills. */
  private fillsBy(
    axis: 0 | 1,
    childFills: (c: GoFishNode) => boolean,
    own = this.ownsScope(axis),
    scope = !own && this.isScope(axis)
  ): boolean {
    return (
      !own &&
      (scope ||
        this.ownChildren.every((c) => c instanceof GoFishNode && childFills(c)))
    );
  }

  /** Whether the room this node is given on `axis` reaches something that
   *  fills it: it fills ({@link fillsRoom}), or it has no scope of its own
   *  and some child reads its room. A part of a chain that reads no room
   *  takes only its need of the chain's slack (`chainsOf` in `layer`): a
   *  room larger than its box would change nothing it draws. */
  public readsRoom(axis: 0 | 1): boolean {
    this.resolveExtent();
    return this._claimMemo.reads?.[axis] === true;
  }

  /** Whether this node solves σ for its content against a room it claims
   *  itself on `axis`, as its construct declares ({@link ownsScopeOn}): a
   *  size of its own, or a coordinate space, whose room is its own
   *  coordinates (`coord` fits its content to them, and claims its box). */
  private ownsScope(axis: 0 | 1): boolean {
    return this.ownsScopeOn?.(axis) === true;
  }

  /** Whether this node fills the room it is given on `axis`: a leaf with
   *  no size of its own, a scope of its own ({@link isScope}), or a node
   *  with no size of its own whose children all fill. A share gives such a
   *  node one σ (`inShare`), but a `nest` that derives it gives it its
   *  inner's size plus the padding instead. */
  public fillsRoom(axis: 0 | 1): boolean {
    this.resolveExtent();
    return this._claimMemo.fills?.[axis] === true;
  }

  /**
   * The claim of this node's plot: its claim without its dressing, what is
   * placed beside a node the claim walk places elsewhere (a value label
   * beside its bar's ref, an axis beside the content it dresses). A node
   * with a size of its own maps its plot into that size, and its dressing,
   * like its chrome, adds around it (#1032). A layer computes it with its
   * claim (`placeByClaims`' plot hull); any other node's plot is its claim.
   * On an axis where its plot is its whole box ({@link plotIsBox}), it is
   * its claim.
   */
  public resolvePlotExtent(): Size<Extent | undefined> {
    const extent = this.resolveExtent();
    const plot = this._plotExtent;
    if (plot === undefined) return extent;
    const picked = ([0, 1] as const).map((axis) =>
      this.plotIsBox(axis) ? extent[axis] : plot[axis]
    );
    // A reader asks whether the plot differs from the claim by identity
    // (`plot !== claim`: a dressed child, `plotIsClaim` in layer), so the answer is
    // the claim or the plot itself where it is one of them, and otherwise
    // one array per claim and plot.
    const same = (of: Size<Extent | undefined>) =>
      picked[0] === of[0] && picked[1] === of[1];
    if (same(extent)) return extent;
    if (same(plot)) return plot;
    const memo = this._mixedPlot;
    if (memo?.extent === extent && memo.plot === plot) return memo.mixed;
    const mixed: Size<Extent | undefined> = [picked[0], picked[1]];
    this._mixedPlot = { extent, plot, mixed };
    return mixed;
  }

  /**
   * The claim of this node's box without its dressing: what the chrome
   * around it is laid beside, so an axis sits beside the part of it that
   * carries its type and the dressing (an outline, a value label) draws
   * over the axis. Inner chrome is part of it. A layer's is its plan's
   * (`ChildForms.bare`, read there); a node with a size of its own has its
   * content's at the σ it solved (`layer`); any other node is all box, as
   * is a chart's box ({@link plotIsBox}). Undefined where it is its box.
   */
  public resolveBareExtent(axis: 0 | 1): Extent | undefined {
    this.resolveExtent();
    return this._chartRing === true ? undefined : this._bareExtent?.[axis];
  }

  /**
   * Whether this node's baseline on `axis` is its start, not its data 0:
   * it has no data 0 there to share with its parent, so it sits by its
   * start in reading order (#1241). That is an owner of its content's scale
   * there that takes no range from its siblings ({@link rangeOf}), chrome
   * or none; and a chart's box ({@link _chartRing}), placed whole, its
   * chrome with it (#1257), whose type there has no data 0. Every other box
   * keeps its own origin (a layer of literal positions, a rotated label's
   * pivot). Either way it is the type its parent seats it by
   * ({@link seatSpace}) that has no data 0. Read by {@link localAnchor} and by the claim walk's stand-in
   * for the node (`ClaimChild.startBaseline`).
   */
  public baselineIsStart(axis: 0 | 1): boolean {
    return (
      (this.ownsScaleOn(axis) || this._chartRing === true) &&
      !hasOrigin(this.seatSpace(axis))
    );
  }

  /**
   * Whether this node or an ancestor is a guide ({@link _guide}).
   */
  private inGuide(): boolean {
    for (let n: unknown = this; n instanceof GoFishNode; n = n.parent)
      if (n._guide) return true;
    return false;
  }

  /**
   * The box this node's rings of chrome dress: down its first child through
   * each ring to the node they wrap. This node itself when it is no ring.
   */
  public dressedBox(): GoFishNode {
    let n: GoFishNode = this;
    while (n._chromeRing === true) {
      const c = n.children[0];
      if (!(c instanceof GoFishNode)) break;
      n = c;
    }
    return n;
  }

  /**
   * Whether this node's plot on `axis` is its whole box: it is a part of
   * its parent's plot with its chrome and dressing included. That is a
   * chart's box ({@link _chartRing}), and a node with a size of its own
   * there, which maps its plot into that size and claims the total.
   */
  public plotIsBox(axis: 0 | 1): boolean {
    return (
      this._chartRing === true || this.claimWalk?.ownSize(axis) !== undefined
    );
  }

  /**
   * Whether something data sizes or places on `axis` composes into this
   * node's claim: its type there is continuous, or a child's is, short of a
   * child that is a scope of its own ({@link isScope}), whose data is in its
   * own σ, or a glyph ({@link isGlyph}), whose size is in pixels to its
   * parent, as its type is (`resolveUnderlyingSpace`). Read from the types
   * alone, which the claim walk resolves first.
   */
  public carriesData(axis: 0 | 1): boolean {
    const memo = this._claimMemo.carriesData;
    if (memo[axis] !== undefined) return memo[axis]!;
    const result =
      this._underlyingSpace?.[axis]?.kind === "continuous" ||
      this.ownChildren.some(
        (c) =>
          c instanceof GoFishNode && !c.inOwnSigma(axis) && c.carriesData(axis)
      );
    memo[axis] = result;
    return result;
  }

  /**
   * Whether this node's σ on `axis` is the size of a share (#493 piece 3).
   * σ is the one free variable of the scope this node is in (the nearest
   * {@link isScope}, or the root). When nothing in the scope is
   * sized or placed by data there (`carriesData`), σ has no data unit to be
   * the pixels of, and it is the room a node with no size of its own takes:
   * a band of a category axis is one σ, and a spread of `n` bands with
   * spacing `g` claims `n·σ + (n − 1)·g`. So what hangs off a band (a label
   * beside it, a category label past the last band) takes room, and the
   * bands narrow to make it. Inside a coordinate space a share is in the
   * space's own coordinates, which the space fits its content to.
   */
  public sharesRoom(axis: 0 | 1): boolean {
    const memo = this._claimMemo.sharesRoom;
    if (memo[axis] !== undefined) return memo[axis]!;
    const result = !this.scopeOf(axis).carriesData(axis);
    memo[axis] = result;
    return result;
  }

  /**
   * Whether a share has no room in this node's scope on `axis` (#1176 step
   * 5): its σ is a share ({@link sharesRoom}) and is the render root's,
   * which is no scope of its own there, on an axis the render gives no
   * size. The default canvas gives a data σ room but gives shares none, so
   * the root lays that axis out unsized at a σ of 0: a node with no size of
   * its own keeps its default size, and an `fr` gap is 0. (An unsized band
   * keeps its default; a CSS-style `fr` on an unsized axis may come later.)
   */
  // TODO(#1254): a shortcut. The fit cannot tell a band's σ from an `fr`
  // gap's, and the default canvas gives shares no room, so this asks the
  // root's canvas directly instead of the one fit.
  public sharesHaveNoRoom(axis: 0 | 1): boolean {
    const scope = this.scopeOf(axis);
    return (
      scope.parent === undefined &&
      !scope.isScope(axis) &&
      this.tryGetRenderSession()?.canvas?.[axis] === undefined &&
      this.sharesRoom(axis)
    );
  }

  /**
   * Drop the memoized underlying space for this node and its whole subtree, so a
   * later `resolveUnderlyingSpace()` recomputes from scratch. Used after the axis
   * elaboration pass rewrites the tree (inserts wrappers, moves keys). Keeping
   * the invalidation here — rather than ad hoc at the call site — means any
   * future memoized field can be cleared in one place.
   */
  public clearUnderlyingSpace(): void {
    this._underlyingSpace = undefined;
    this._yFrame = undefined;
    this._extent = undefined;
    this._plotExtent = undefined;
    this._bareExtent = undefined;
    this._claimMemo = freshClaimMemo();
    this._sharing = undefined;
    this._glyphUnits = undefined;
    this.children.forEach((c) => {
      if (c instanceof GoFishNode) c.clearUnderlyingSpace();
    });
  }

  /**
   * Top-down pass that gives axis NAMES their meaning. `x`/`y` mean axis 0/1
   * everywhere; a coordinate space adds the names of the coordinates its
   * transform declares (polar `theta`/`r`, geo `lon`/`lat`). Mirrors {@link resolveAxes}:
   * it carries the scope downward, and every `coord` rebinds it for its
   * subtree to the names it declares (the innermost coord wins; one that
   * declares no names leaves only `x`/`y`).
   *
   * At each node it consumes the {@link _elaborateInAxisScope} hook, the work a
   * factory could not do at construction, when the enclosing coord did not
   * exist yet. The hook gets both scopes: `outer`, where the node's own box
   * lives (its PARENT's space, even on a coord), and `inner`, its children's.
   *
   * The walk is synchronous and only collects the hooks, in pre-order; they
   * then run one at a time in that order. Not concurrently: an operator's hook
   * calls `relate`, whose environment walks the subtree, so it must not
   * interleave with a descendant's hook. The walk sees the tree as it was
   * before any hook ran, which is enough: spread's and scatter's `relate`
   * return constraints only, so no hook adds a node that needs a hook of its
   * own.
   *
   * A hook is cleared once it has run to completion, so the pass is
   * idempotent and can rerun over a tree that an elaboration pass (axes,
   * legends) extended with new nodes. A hook that throws stays in place, as do
   * the hooks queued after it, so a rerun meets the same error again instead
   * of silently skipping the rest of the work.
   *
   * Runs BEFORE `resolveUnderlyingSpace` (which reads the dims and the
   * constraints). The `embedded` flag is authored later by
   * {@link resolveEmbedding}, not here. A name no enclosing coord declares is
   * a build-time error that lists the names that are declared.
   */
  public async resolveAliases(): Promise<void> {
    const work: (() => Promise<void>)[] = [];
    this.collectAxisScopeWork(BASE_AXIS_SCOPE, work);
    for (const run of work) await run();
  }

  /** The synchronous walk of {@link resolveAliases}: queue each node's hook,
   *  with its scopes, in pre-order. Every coord establishes its own scope: the
   *  names its transform declares, or only `x`/`y` when it declares none (a
   *  name has a meaning only inside the space that declares it). */
  private collectAxisScopeWork(
    outer: AxisScope,
    work: (() => Promise<void>)[]
  ): void {
    const inner = this._space ? axisScopeFor(this._space, outer) : outer;
    const hook = this._elaborateInAxisScope;
    if (hook) {
      work.push(async () => {
        await hook(outer, inner);
        if (this._elaborateInAxisScope === hook)
          this._elaborateInAxisScope = undefined;
      });
    }
    for (const c of this.children) {
      if (c instanceof GoFishNode) c.collectAxisScopeWork(inner, work);
    }
  }

  /**
   * Top-down pass that authors each own dim's `embedded` flag (a shape's
   * `args.dims`) — the flag a shape's `lower` switches on to draw a mark as
   * point (0 embedded axes) / line (1) / area (2). It is the **sole author**
   * of that flag, except an explicit
   * `emX`/`emY` (or `connect`'s `embed()`), which lock the flag to `true` and are
   * never recomputed here.
   *
   * A dim embeds iff {@link baseEmbedded} holds (its size is a data value
   * or unsized) and, inside a coordinate space, it is no glyph size
   * ({@link isGlyph}): a size placed at a datum in another unit, by its
   * parent or by its own `min`/`center`/`max`, stays ink, drawn flat at the
   * mapped point (a scatter bubble). Embedding and sizing ask the one
   * question, so a glyph is never warped and never a length of the space.
   *
   * A mark's laid-out box records its embedding too (`intrinsicDims`, read
   * through `dims`, and so through a `ref`): it states it in the box its
   * layout returns (a rect, ellipse or petal its own flag from here, a
   * placed text or image `false`, an outline drawn through the space
   * `true`). A group's box records none.
   *
   * The glyph revocation only fires INSIDE a coord. Runs AFTER `resolveUnderlyingSpace`, BEFORE `layout`/render;
   * like {@link resolveAliases} it mutates the shared `args.dims` element so the
   * captured render closure observes it.
   */
  public resolveEmbedding(insideCoord: boolean = false): void {
    // Unit equality reads the type walk's union-find.
    if (!hasUnits()) {
      return withUnits(this.walkUnits(), () =>
        this.resolveEmbedding(insideCoord)
      );
    }
    const within = insideCoord || this.type === "coord";

    const dims = this.args?.dims as OwnDims<unknown> | undefined;
    if (dims) {
      for (const dir of [0, 1] as const) {
        const dim = dims[dir];
        if (dim === undefined) continue;
        // Explicit emX/emY (or connect's embed()) is a hard claim — leave it.
        if (dim.embedded === true) continue;
        // A length embeds as the size it fixes (`fixedSize`): its pixels
        // never do, and a share of its scope does, as a box with no size.
        // On an axis not in pixels it is a share of the space (a percent of
        // the turn), which does too.
        const box = isLength(dim.size) ? this.fixedBox(dir) : dim;
        // Inside a coord, a glyph size (`isGlyph`: placed at a datum in
        // another unit, by its parent or by its own position) is ink.
        const embedded =
          (isLength(dim.size) && !measuredInPixels(this.measuredIn(dir))) ||
          (baseEmbedded(box as Dimensions[number]) &&
            !(within && this.isGlyph(dir)));
        dims[dir] = { ...dim, embedded };
      }
    }

    this.children.forEach((c) => {
      if (c instanceof GoFishNode) c.resolveEmbedding(within);
    });
  }

  /**
   * Top-down walk that marks which nodes should render axes.
   *
   * `claimed` maps each dimension an ancestor already owns to a SIGNATURE of
   * what claimed it: an ordinal axis records `"o:<keys>"`, a continuous axis
   * records `"c:<keyed domain>"` (`KeyedDomains.axisKey`), and anything else
   * (an explicit override with no signature) records
   * {@link AXIS_CLAIM_OPAQUE}. The signature lets ordinal axes NEST — a node
   * claims its own ordinal axis even under an ancestor ordinal, as long as
   * it's a DIFFERENT grouping (a finer level), so a grouped/faceted chart
   * renders one ordinal axis per grouping level (per facet). Continuous axes
   * stay single-owner: only the root-most unclaimed chart boundary
   * (`isAxisBoundary`, #1114) claims one, and an explicit override over a
   * keyed domain an ancestor already draws is the same axis, so it is not
   * drawn again.
   *
   * `enabled` is what the nearest enclosing chart's `axes` option decides
   * on each dim (`axesEnabled`): the render's at the root, and each chart's
   * own below it ({@link _chartAxes}). On a dim it turns on, it maps to what
   * the axis ticks at ({@link AxisTicks}): a node that claims the axis draws
   * it and stamps those ticks as its `axisDemand`. On a dim it turns off
   * (`false`), a node that claims the axis still owns it, so the axis is
   * hidden, not drawn by a chart below. A dim it decides nothing about (a
   * bare render that passes no `axes`) is claimed by no node, so each chart
   * below decides its own (#1170). An operator's explicit override can draw
   * an axis on a dim `enabled` does not turn on, with the default ticks.
   */
  public resolveAxes(
    claimed: Map<0 | 1, string> = new Map(),
    enabled: Map<0 | 1, AxisTicks | false> = new Map([
      [0, DEFAULT_AXIS_TICKS],
      [1, DEFAULT_AXIS_TICKS],
    ])
  ): void {
    // A `layer` is treated like any other node: it claims the axis for its own
    // (unioned) space ONCE, so overlaid children share a single axis. Per-child
    // axes still happen via explicit operator `axes:` overrides, which the
    // override branch honors regardless.

    // A coordinate transform (polar, clock, wavy, geo, ...) draws its own
    // axes, from the `axes` and `grid` options of the chart or layer that
    // gives it (`axes/coordGuides.tsx`), so no Cartesian axis is drawn in
    // it. An operator's `axes` option inside it that asks for an axis
    // would draw nothing, so it is an error rather than silently dropped.
    // One that only turns axes off (`axes: false`) asks for nothing, and
    // nothing is drawn: it is not an error.
    if (this.type === "coord") {
      const rejectOverrides = (n: GoFishNode) => {
        if (n._axisOverride?.x === true || n._axisOverride?.y === true)
          throw new Error(
            `[gofish] ${n.type}: an operator's axes option cannot draw an ` +
              `axis inside a coordinate transform. Give the axes on the ` +
              `chart or layer with the coord, keyed by its coordinates ` +
              `(e.g. axes: { theta: false, r: true }).`
          );
        n.children.forEach((c) => {
          if (c instanceof GoFishNode) rejectOverrides(c);
        });
      };
      this.children.forEach((c) => {
        if (c instanceof GoFishNode) rejectOverrides(c);
      });

      const allClaimed = new Map<0 | 1, string>([
        [0, AXIS_CLAIM_OPAQUE],
        [1, AXIS_CLAIM_OPAQUE],
      ]);
      this.children.forEach((c) => {
        if (c instanceof GoFishNode)
          c.resolveAxes(allClaimed, c.axesBelow(enabled));
      });
      // A claim below can still set a descendant's axisX/Y, which would
      // apply Cartesian axis budgets in the coordinate space: clear them.
      const clearCartesianAxes = (n: GoFishNode): void => {
        n.axis.x = undefined;
        n.axis.y = undefined;
        n.children.forEach((c) => {
          if (c instanceof GoFishNode) clearCartesianAxes(c);
        });
      };
      this.children.forEach((c) => {
        if (c instanceof GoFishNode) clearCartesianAxes(c);
      });
      return;
    }

    // Copy-on-claim: most nodes claim nothing, so they pass `claimed` itself
    // down. Every read below is of `claimed`, never of `next`, so deferring the
    // copy is observationally identical.
    let next = claimed;
    const claim = (dim: 0 | 1, sig: string): void => {
      if (next === claimed) next = new Map(claimed);
      next.set(dim, sig);
    };
    // The types it draws axes over: on an axis whose scale it owns, its
    // content's (`scopeSpace`).
    const space = this.scopeSpaces();
    const ticksOf = (dim: 0 | 1): AxisTicks =>
      enabled.get(dim) || DEFAULT_AXIS_TICKS;
    // A continuous axis is named by the keyed domain it is drawn over.
    const continuousSig = (dim: 0 | 1): string | undefined => {
      const s = space?.[dim];
      if (s === undefined || axisOver(this.placedSpace(s, dim)) === undefined)
        return undefined;
      const key = this.tryGetRenderSession()?.keyedDomains?.axisKey(
        this,
        dim,
        s
      );
      return key === undefined ? undefined : `c:${key}`;
    };
    for (const dim of [0, 1] as (0 | 1)[]) {
      const override =
        dim === 0 ? this._axisOverride?.x : this._axisOverride?.y;
      if (override !== undefined) {
        // An explicit `axes:{x/y:...}` override. `false` always suppresses. A
        // `true`, though, must not DUPLICATE an axis an ancestor already renders
        // for the SAME ordinal grouping: under the recursive-axis model an
        // enclosing facet cell auto-claims this node's ordinal (nesting), so an
        // inner `axes:{x:true}` on the same grouping would draw a redundant
        // second label row. Suppress the duplicate (but still block descendants).
        const s = space?.[dim];
        const mySig =
          s && isORDINAL(s) && !s.anonymous
            ? "o:" + JSON.stringify(s.domain ?? [])
            : undefined;
        // The continuous analogue: an ancestor already draws an axis over
        // this node's keyed domain (#1114), so this node's axis would be the
        // same axis again (a ridgeline's rows under the chart's x axis).
        const sig = mySig ?? continuousSig(dim);
        const dup =
          override !== false && sig !== undefined && claimed.get(dim) === sig;
        const show = override !== false && !dup;
        if (dim === 0) this.axis.x = show;
        else this.axis.y = show;
        if (show) this.axisDemand[dim] = ticksOf(dim);
        claim(dim, sig ?? AXIS_CLAIM_OPAQUE); // claim regardless — false blocks children too
      } else if (space && !isUNDEFINED(space[dim]) && enabled.has(dim)) {
        // A baseline magnitude ("free") owns no guide yet, and an
        // origin-less space ("none") has no positions to name, so it owns
        // none at all (its scale gets a length entry in the legend). Only an
        // anchored (POSITION) or ORDINAL axis does.
        const s = space[dim];
        const prior = claimed.get(dim);
        let sig: string | undefined;
        if (isORDINAL(s) && !s.anonymous) {
          // Ordinal axes nest: claim unless this exact grouping is already
          // claimed by an ancestor (same keys → a duplicate of the same axis) or
          // a continuous/override owner holds the dim (opaque).
          //
          // An `anonymous` ordinal (its keys are positional — see
          // `ORDINAL_TYPE.anonymous` / `_syntheticKey`) is a `spread` with no
          // `by` — unit dots packed along a dimension for layout only. It carries
          // no grouping identity, so it renders no guide: it neither claims nor
          // labels an axis. An explicitly-KEYED spread (the low-level `key:`
          // idiom) is NOT anonymous and keeps its axis — its semantic
          // keys are a real category axis even without a `by`-derived measure.
          const mySig = "o:" + JSON.stringify(s.domain ?? []);
          if (
            prior === undefined ||
            (prior.startsWith("o:") && prior !== mySig)
          )
            sig = mySig;
        } else if (axisOver(this.placedSpace(s, dim)) !== undefined) {
          // Continuous: single-owner — only the root-most unclaimed chart
          // boundary claims (`isAxisBoundary`). A chart that owns the scale
          // (`scales`) draws its axis even under an ancestor's, since it is
          // a different scale; a coordinate space's opaque claim still
          // holds.
          if (
            (prior === undefined ||
              (this.ownsScaleOn(dim) && prior !== AXIS_CLAIM_OPAQUE)) &&
            this.isAxisBoundary()
          )
            sig = continuousSig(dim) ?? AXIS_CLAIM_OPAQUE;
        }
        // A node owns the axis whether or not its chart draws it: an axis
        // its chart turns off is hidden, not handed to a chart below.
        if (sig !== undefined) {
          if (enabled.get(dim) !== false) {
            if (dim === 0) this.axis.x = true;
            else this.axis.y = true;
            this.axisDemand[dim] = ticksOf(dim);
          }
          claim(dim, sig);
        }
      }
    }
    this.children.forEach((c) => {
      if (c instanceof GoFishNode) c.resolveAxes(next, c.axesBelow(enabled));
    });
  }

  /** Throw when an axis this tree would draw on `dim` is continuous: its
   *  labels cannot be hidden, since nothing else carries its tick values (a
   *  legend can carry categories). Asked before the axes are assigned, of a dim
   *  whose labels some alternative of the spec hides, so a choice throws
   *  whichever alternative is laid out. */
  public checkHiddenLabels(
    dim: 0 | 1,
    enabled: Map<0 | 1, AxisTicks | false>
  ): void {
    this.resolveAxes(
      new Map(),
      new Map([...enabled, [dim, DEFAULT_AXIS_TICKS]])
    );
    for (const n of breadthFirst(this)) {
      const owns = dim === 0 ? n.axis.x : n.axis.y;
      const space = n.scopeSpaces()?.[dim];
      n.axis = {};
      n.axisDemand = [undefined, undefined];
      if (owns && space && axisOver(n.placedSpace(space, dim)) !== undefined)
        throw new Error(
          `axes.${"xy"[dim]}.label.hidden: only a category axis's labels can ` +
            `be hidden, and this axis is continuous. To hide the whole axis, ` +
            `set it to false.`
        );
    }
  }

  /** The axes this node draws, given its parent's (`enabled`): its own
   *  chart's `axes` option when it is a chart, else its parent's. */
  public axesBelow(
    enabled: Map<0 | 1, AxisTicks | false>
  ): Map<0 | 1, AxisTicks | false> {
    return this._chartAxes === undefined
      ? enabled
      : axesEnabled(this._chartAxes);
  }

  /**
   * Lay this node out and return it as its parent sees it.
   *
   * The node's own `_layout` reasons in its AXIS ORDER (see `axisDirection.ts`):
   * the box and translate it returns, and the scale it receives, run along its
   * own direction. Here that result is stored in pixels (`orientDims`,
   * `orientTransform`), and the node is handed back to its parent as a view in
   * the PARENT's axis order (`orientView`). The y scale is reflected on the
   * way in when the two directions differ (`orientScales`), and so is the
   * proposed `shape` (see {@link Layout}), about the middle of its box.
   */
  public layout(
    size: Size,
    scales: Size<AxisScale | undefined>,
    shape?: Ring
  ): Placeable {
    // Layout re-joins a layer's position measures (`collectPositionDomains`),
    // so it reads the type walk's union-find of units, whose bindings it
    // must see. The outermost call installs it, as the walk's root does.
    if (!hasUnits()) {
      return withUnits(this.walkUnits(), () =>
        this.layout(size, scales, shape)
      );
    }
    // A percent is laid out at the length its claim reads (`ownLength`), so
    // the claim walk and layout agree (#1300): a constant where its room is
    // known before the layer solve (`fixedSize`), and a share of its scope
    // (`ρσ` for a percent of a band) at the σ its parent hands it, which is
    // the room it fills.
    for (const axis of [0, 1] as const) {
      const len = this.lengthOn(axis);
      const share =
        len === undefined || isFr(len) ? undefined : this.shareOf(axis);
      const sigma = scales[axis]?.sigma;
      if (share === undefined || sigma === undefined) continue;
      size = (
        axis === 0
          ? [Pwl.at(share, sigma), size[1]]
          : [size[0], Pwl.at(share, sigma)]
      ) as Size;
    }
    // A glyph is sized at its unit's σ (#972), at the σ of the frame its
    // parent places it in.
    if (this.isGlyph(0) || this.isGlyph(1)) {
      const frame = [scales[0]?.sigma, scales[1]?.sigma] as const;
      scales = ([0, 1] as const).map((dim) =>
        this.isGlyph(dim)
          ? { ...scales[dim], sigma: this.glyphSigma(dim, frame) }
          : scales[dim]
      ) as Size<AxisScale | undefined>;
    }
    // Nothing gives an axis with no map a length, so its values are not
    // spread over it. A mark whose operator placed it by data (`holdRows`)
    // is then centered at the axis's origin in every row, where the layer
    // solve puts a node per row (`Constraint.position` at σ 0).
    if (this._held !== undefined)
      scales = scales.map((scale) =>
        scale?.map === undefined
          ? { ...scale, map: { sigma: 0, originPx: 0 } }
          : scale
      ) as Size<AxisScale | undefined>;
    const direction = this.yFrame.direction;
    const parentDirection = yDirection(this.parent);
    this._spans.plot.fill(undefined);
    this._spans.bare.fill(undefined);
    if (this.strokeOverhang > 0) {
      const session = this.tryGetRenderSession();
      if (session !== undefined) session.outlined = true;
    }
    const oriented = orientScales(scales, direction, parentDirection);
    const fitted =
      shape === undefined || direction === parentDirection
        ? shape
        : shape.map(([x, y]) => [x, size[1] - y] as const);
    const layRow = (row: number) =>
      this.settle(
        this._layout(size, oriented, this.children, this, fitted, row),
        direction,
        this.pointIn(row)
      );
    // The first row that has a place gives the others their frame.
    let frame = layRow(0);
    for (let row = 1; row < this.rowCount && !hasPlace(frame); row++)
      frame = layRow(row);
    const { ink, ...first } = frame;
    this.intrinsicDims = first.dims;
    this.transform = first.transform;
    this.renderData = first.renderData;
    if (this.rowCount === 1) this.pointSize = ink;
    else this.joinRows(layRow, { size, scales: oriented, direction, fitted });
    this._geometry = undefined;
    this._rowGeometries.clear();
    this._paintedStyles = [];

    // Seed the per-axis ledger from this node's own layout: the `size` is
    // frame-invariant, and a self-placed node (`translate` defined) also records
    // the absolute `min`. While unplaced only `size` is recorded — rank-1, so
    // `min`/`center`/`max` read `undefined`, the "not yet placed" state
    // `combineDims` encodes.
    for (const dir of [0, 1] as const) {
      const id = this.intrinsicDims?.[dir];
      if (id?.size === undefined && id?.min === undefined) continue;
      this._bbox ??= [undefined, undefined];
      const ledger = (this._bbox[dir] ??= new BBox(numbers));
      if (id?.size !== undefined)
        this._addEquation(ledger, dir, "size", id.size);
      const tr = this.transform?.translate?.[dir];
      if (tr !== undefined && id?.min !== undefined)
        this._addEquation(ledger, dir, "min", tr + id.min);
      // The ledger now records the self-placement (`min = translate + localMin`),
      // so the redundant written translate is retired: the parent's later
      // `place()` short-circuits on the solved ledger, not on the translate.
      this._clearTranslateIfSolved(dir);
    }
    return orientView(this, parentDirection);
  }

  /** {@link pointSize} for row `row` alone: a row with no size of its own on
   *  an axis is no point there, nor on the other where its size is a length. */
  private pointIn(row: number): GoFishNode["pointSize"] {
    const sizes = this.pointSize.map((size, dim) =>
      this.fillsIn(dim as 0 | 1, row) ? undefined : size
    ) as GoFishNode["pointSize"];
    return sizes.every((size, dim) => size === this.pointSize[dim])
      ? sizes
      : this.pointSizes(sizes);
  }

  /** One run of a node's layout, in pixels: its box and translate, with
   *  each axis it is a point on (`ink`, {@link pointSize}) at size 0, and the
   *  size it is drawn at there, which it writes to `ink`. */
  private settle(
    laid: ReturnType<Layout>,
    direction: AxisDirection,
    ink: GoFishNode["pointSize"]
  ): {
    dims: Dimensions;
    transform: Transform;
    renderData: any;
    ink: [number | undefined, number | undefined];
  } {
    const dims = orientDims(elaborateDims(laid.intrinsicDims), direction);
    const transform = orientTransform(
      elaborateTransform(laid.transform),
      direction
    );
    // A point of its space lays out at size 0 (`pointSize`, `drawnDims`),
    // with its origin at the point. A position of its own is where the point
    // is, whichever part of its box it names: its pixels are no length of
    // the space, so they are not added to it.
    const own = this.args?.dims as OwnDims<unknown> | undefined;
    for (const dim of [0, 1] as const) {
      const d = dims[dim];
      if (ink[dim] === undefined || d?.size === undefined) continue;
      const { min = 0, size } = d;
      ink[dim] = size;
      dims[dim] = { ...d, min: 0, size: 0 };
      const at = transform.translate[dim];
      if (at === undefined) continue;
      const named =
        own?.[dim]?.center !== undefined
          ? min + size / 2
          : own?.[dim]?.max !== undefined
            ? min + size
            : 0;
      transform.translate[dim] = at + named;
    }
    return { dims, transform, renderData: laid.renderData, ink };
  }

  /** Lay out every row this mark holds ({@link rowCount}) with `layRow`,
   *  keep each row's box in the frame the first row, laid out already, gave
   *  the mark, and make the mark's box the hull of them. `given` is what the
   *  layout is given: a row's own is read off it, the columns and the box
   *  its options state. */
  private joinRows(
    layRow: (row: number) => ReturnType<GoFishNode["settle"]>,
    given: object
  ) {
    const { boxes, inks, pointSize, lo, hi } = this.rowStep(
      "boxes",
      {
        ...given,
        dims: statedDims(this),
        pointOn: this.pointSize.map((size) => size !== undefined),
        units: [this.measuredIn(0), this.measuredIn(1)],
        ink: this.inkRows?.map((rows) => [...rows]),
        read: this._rowGiven?.(),
      },
      () => this.rowBoxes(layRow)
    );
    this._rowBoxes = boxes;
    this._rowInk = inks;
    this.pointSize = [...pointSize];
    for (const axis of [0, 1] as const)
      this.intrinsicDims![axis] = {
        ...this.intrinsicDims![axis],
        min: lo[axis],
        size: hi[axis] - lo[axis],
      };
  }

  /** Each row's box and pixel size ({@link _rowBoxes}, {@link _rowInk}), the
   *  greatest pixel size, and the hull of the boxes. */
  private rowBoxes(layRow: (row: number) => ReturnType<GoFishNode["settle"]>) {
    const pointSize = this.pointSize.map(
      (size) => size && 0
    ) as GoFishNode["pointSize"];
    const boxes = new Float64Array(4 * this.rowCount);
    const inks = this.isPoint()
      ? new Float64Array(2 * this.rowCount)
      : undefined;
    const origin = this.transform!.translate;
    const lo = [Infinity, Infinity];
    const hi = [-Infinity, -Infinity];
    for (let row = 0; row < this.rowCount; row++) {
      const { dims, transform, ink } = layRow(row);
      for (const axis of [0, 1] as const) {
        const { min, size } = dims[axis];
        const [at, from] = [transform.translate[axis], origin[axis]];
        // A node something else places (a label) has no origin yet, which
        // its rows then share.
        const shift = at === from ? 0 : at! - from!;
        if (
          (at === undefined) !== (from === undefined) ||
          min === undefined ||
          size === undefined
        )
          throw new Error(
            `[gofish] ${this.type}: a mark that holds rows places each by ` +
              `its own data, but row ${row} has no place on axis ${axis}.`
          );
        const start = min + shift;
        boxes[4 * row + 2 * axis] = start;
        boxes[4 * row + 2 * axis + 1] = size;
        // A row with no place takes no room ({@link hasPlace}).
        if (!Number.isNaN(start) && this.inkRows?.[axis].has(row) !== true) {
          lo[axis] = Math.min(lo[axis], start);
          hi[axis] = Math.max(hi[axis], start + size);
        }
        if (inks !== undefined) {
          const px = ink[axis];
          inks[2 * row + axis] = px ?? NaN;
          if (pointSize[axis] !== undefined)
            pointSize[axis] = Math.max(pointSize[axis], px ?? 0);
        }
      }
    }
    return { boxes, inks, pointSize, lo, hi };
  }

  /**
   * Put each row this node holds in a box of its parent's frame, in pixels:
   * its min and size on x, then on y, a row after a row. A step that places a node
   * after the solve writes its place so (the label chooser).
   */
  public seatRows(boxes: Float64Array): void {
    this._rowBoxes = this.rowCount > 1 ? boxes : undefined;
    this._geometry = undefined;
    for (const axis of [0, 1] as const) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 2 * axis; i < boxes.length; i += 4) {
        lo = Math.min(lo, boxes[i]);
        hi = Math.max(hi, boxes[i] + boxes[i + 1]);
      }
      const size = this.rowCount > 1 ? hi - lo : boxes[2 * axis + 1];
      this.intrinsicDims![axis] = {
        ...this.intrinsicDims![axis],
        min: lo,
        size,
      };
      this._pinAnchor(axis, "baseline", 0);
    }
  }

  /**
   * This node's shape in its LOCAL layout frame (see {@link GeometryFn}),
   * computed on first call after layout and memoized until the next layout.
   * Geometry exists only after layout; a sizing-time form is #967. With a
   * `row`, it is the shape of that row's mark, in its own local frame
   * ({@link rowAlone}).
   */
  public geometry(row?: number): Geometry {
    if (!this.intrinsicDims)
      throw new Error(
        `[gofish] geometry() called on ${this.type} before it was laid out`
      );
    if (row !== undefined && this.rowCount > 1) {
      // About its own origin, a row's shape is told by its size.
      const boxes = this._rowBoxes!;
      const size = `${boxes[4 * row + 1]},${boxes[4 * row + 3]}`;
      let shape = this._rowGeometries.get(size);
      if (shape === undefined)
        this._rowGeometries.set(
          size,
          (shape = this.shapeIn(this.rowAlone(row).box!, row))
        );
      return shape;
    }
    return (this._geometry ??= this.geometryOf((row) =>
      this.localRowDims(row)
    ));
  }

  /** Its shape at the size it is drawn ({@link drawnDims}), which a reader
   *  outside its coordinate space reads. A reader inside the space reads
   *  {@link geometry}, where a point of the space has no width. */
  public drawnGeometry(row?: number): Geometry {
    if (row !== undefined && this.rowCount > 1)
      return this.shapeIn(this.fromRowOrigin(row, this.drawnDims(row)!), row);
    return this.isPoint()
      ? this.geometryOf((row) => this.drawnDims(row))
      : this.geometry();
  }

  /** Its shape when each row it holds is in the local box `boxOf` gives. */
  private geometryOf(boxOf: (row: number) => Dimensions | undefined): Geometry {
    return this.rowCount === 1
      ? this.shapeIn(boxOf(0)!, 0)
      : joinedGeometry(this.eachRow((row) => this.shapeIn(boxOf(row)!, row)));
  }

  /** The shape its definition gives row `row` in the local box
   *  `intrinsicDims`. */
  private shapeIn(intrinsicDims: Dimensions, row: number): Geometry {
    const g = (this._geometryFn ?? defaultGeometry)(
      {
        intrinsicDims,
        transform: this.transform,
        renderData: this.renderData,
        row,
      },
      this.children,
      this
    );
    // A node whose definition gives no outline is read as its box, its
    // edges named in its own axis order. The box only bounds its ink
    // (`Outline.bounds`). Its samples are kept per tolerance, for every
    // reader of this layout.
    const outline =
      g.outline ??
      (() => [
        {
          ...boxOutline(g.box, this.yFrame.direction),
          bounds: true as const,
        },
      ]);
    const sampled = new Map<number, Outline[]>();
    return {
      ...g,
      outline: (tolerance) => {
        let o = sampled.get(tolerance);
        if (o === undefined) sampled.set(tolerance, (o = outline(tolerance)));
        return o;
      },
    };
  }

  public get dims(): Dimensions {
    // The persistent per-axis ledger is the geometry AUTHORITY wherever it is
    // fully solved (rank 2): `dims` derives its absolute `(min, size)` from the
    // ledger and re-derives center/max via `localAnchorPoint`, exactly as
    // `combineDims` does. An under-determined or absent ledger falls back to the
    // `(intrinsicDims, transform)` split, derived lazily so a fully-solved node
    // never pays for it.
    let split: Dimensions | undefined;
    const fromSplit = (dir: Direction) =>
      (split ??= combineDims(this.intrinsicDims, this.transform))[dir];
    return ([0, 1] as const).map((dir) => {
      const ledger = this._bbox?.[dir];
      if (!ledger?.solved) return fromSplit(dir);
      const min = ledger.readValue("min")!;
      const size = ledger.readValue("size")!;
      return {
        min,
        center: localAnchorPoint("center", min, size),
        max: localAnchorPoint("max", min, size),
        size,
        // `embedded` is a layout-fold flag, never a ledger key — read it from
        // the local box.
        embedded: this.intrinsicDims?.[dir]?.embedded,
      };
    });
  }

  /** The node's parent-frame offset (`transform.translate`) as a DERIVED VIEW of
   *  the ledger — `ledger.min − localMin` on a fully solved axis, else the written
   *  `transform.translate` (the unplaced/under-determined fallback). Uses the
   *  CURRENT `intrinsicDims.min` (a rank-2 `setExtent` keeps it and sets the
   *  size), never a stale local box. */
  private _projectTranslate(dir: Direction): number | undefined {
    const ledger = this._bbox?.[dir];
    if (!ledger?.solved) return this.transform?.translate?.[dir];
    const min = ledger.readValue("min");
    if (min === undefined) return this.transform?.translate?.[dir];
    return min - (this.intrinsicDims?.[dir]?.min ?? 0);
  }

  /** "Is this axis already placed?" — read the LEDGER (a defined `min` means
   *  positioned), not the written `transform.translate`, which is retired where
   *  solved. Shared by `place()`'s short-circuit and `_pinAnchor`'s override
   *  check. */
  private _isPlacedOn(dir: Direction): boolean {
    return this._bbox?.[dir]?.readValue("min") !== undefined;
  }

  /** The single reconciliation every ledger write does: on a solved axis the
   *  ledger is the authority, so CLEAR the redundant written translate (the split
   *  becomes a projection, not a stale mirror). An under-determined axis keeps its
   *  written fallback. Shared by the `layout()` seed, `_pinAnchor`, and rank-2
   *  `setExtent`. */
  private _clearTranslateIfSolved(dir: Direction): void {
    if (this._bbox?.[dir]?.solved && this.transform?.translate)
      this.transform.translate[dir] = undefined;
  }

  /** Add a box-key equation to a per-axis ledger, surfacing any over-determination
   *  the `BBox` detects (the placement pass's "named conflict, not silent
   *  last-writer" — single-owner case; observe-only behind GOFISH_CONFLICT_CHECK).
   *  Every ledger write goes through here so no conflict is silently dropped. */
  private _addEquation(
    box: BBox<number>,
    dir: Direction,
    key: BBoxKey,
    value: number,
    owner?: string
  ): void {
    const conflict = box.add(key, value, owner);
    if (CONFLICT_CHECK && conflict)
      reportConflict(this.type, dir as 0 | 1, conflict);
  }

  /** Public read of {@link _projectTranslate} for cross-node geometry: `_ref`
   *  accumulates the parent-frame translate up/down the tree to position a ref. */
  public projectedTranslate(dir: Direction): number | undefined {
    return this._projectTranslate(dir);
  }

  /** {@link localSpan}'s memo, per span and axis, cleared when it is laid
   *  out (`null`: the span is its box). */
  private readonly _spans: Record<
    LocalSpan,
    [[number, number] | null | undefined, [number, number] | null | undefined]
  > = { plot: [undefined, undefined], bare: [undefined, undefined] };

  /**
   * Where one of its spans lies on `axis` in its local frame, once laid
   * out, or undefined when that is its whole box: its plot, its box without
   * its dressing and chrome (see {@link resolvePlotExtent}), which a chain
   * lays its parts by (`anchorOffset`), so dressing never moves the parts
   * it dresses (#1032); or its box without its dressing (see
   * {@link resolveBareExtent}), which chrome is laid beside. A layer's is
   * the hull of its children that are no dressing and no ink there, each at
   * its own, a ring's chrome included, and its niced domain where its axes
   * sit beside it ({@link domainSpan}).
   *
   * Where a span is its whole box differs by span, as the claims of each
   * say. A plot is a box placed whole ({@link plotIsBox}: a chart's box, a
   * node with a size of its own, which maps its plot into that size), and
   * any other node that wears chrome has its content's. A box without its
   * dressing is a chart's box, whose dressing is its own, and any node that
   * is no layer: only a layer sets dressing apart (`placeByClaims`), and a
   * node with a size of its own still has its content's, since its
   * dressing reaches past that size.
   */
  public localSpan(span: LocalSpan, axis: 0 | 1): [number, number] | undefined {
    const memo = this._spans[span];
    if (memo[axis] !== undefined) return memo[axis] ?? undefined;
    const value = this.spanHull(span, axis);
    memo[axis] = value ?? null;
    return value;
  }

  private spanHull(span: LocalSpan, axis: 0 | 1): [number, number] | undefined {
    const walk = this.claimWalk;
    if (
      span === "plot"
        ? this.plotIsBox(axis)
        : walk === undefined || this._chartRing === true
    )
      return undefined;
    const out = (i: number) =>
      walk?.dressing[axis].has(i) === true || walk?.ink[axis].has(i) === true;
    const own = this.children.map((c, i) =>
      c instanceof GoFishNode && !out(i) ? c.localSpan(span, axis) : undefined
    );
    if (!this.children.some((_, i) => out(i)) && own.every((p) => !p))
      return undefined;
    // The domain's span is in this node's axis order, as its layout reads
    // it; its box is stored in pixels, `direction × order` (`frameAt` in
    // `layer`), so a y-up node reflects it.
    const ordered = this.domainSpan(axis);
    const dir = axis === 0 ? 1 : this.yFrame.direction;
    const domain: [number, number] | undefined =
      ordered === undefined || dir === 1 ? ordered : [-ordered[1], -ordered[0]];
    let lo = domain?.[0] ?? Infinity;
    let hi = domain?.[1] ?? -Infinity;
    // A child's span in its parent's frame, or its box when that is its
    // span. Both are in pixels, as the child stores its box, whichever way
    // the parent reads y: a parent that reads y the other way sees the span
    // through its view of the child (`orientView`), which reflects it.
    this.children.forEach((c, i) => {
      if (out(i) || !(c instanceof GoFishNode)) return;
      const { min, max } = c.dims[axis];
      if (min === undefined || max === undefined) return;
      const s = own[i];
      const shift = min - (c.localAnchor?.(axis, "min") ?? 0);
      lo = Math.min(lo, s === undefined ? Math.min(min, max) : s[0] + shift);
      hi = Math.max(hi, s === undefined ? Math.max(min, max) : s[1] + shift);
    });
    return lo <= hi ? [lo, hi] : undefined;
  }

  /**
   * `claim` widened to the keyed domain this node maps on `axis`, its type
   * there being `space`, and niced as every axis over that domain is
   * (`KeyedDomains.scope`, `viaSet` as it reads it). `claim` itself outside
   * a render, or where it maps no domain.
   */
  public widenToDomain(
    axis: 0 | 1,
    space: UnderlyingSpace | undefined,
    claim: Extent,
    viaSet = true
  ): Extent {
    return (
      this.tryGetRenderSession()?.keyedDomains?.scope(
        this,
        axis,
        space,
        claim,
        viaSet
      )[1] ?? claim
    );
  }

  /**
   * On the box a chart's axes are seated beside ({@link _axesBeside}), whose
   * type on `axis` is `space`, the type its whole niced domain is read in
   * there: `space` placed ({@link placedSpace}). A plot covers that domain,
   * in its claim (`domainPlan` in `layer`) and in its layout
   * ({@link domainSpan}). On a space with no data 0 the domain is a width,
   * which its content sits centered in, as the claim widens (`widenTo`).
   * Undefined on any other node, on a space that maps no domain, and
   * outside a render.
   */
  public coveredDomain(
    axis: 0 | 1,
    space: UnderlyingSpace | undefined
  ): UnderlyingSpace | undefined {
    return this._axesBeside === true &&
      (hasOrigin(space) || domainOver(space) === "widths") &&
      this.tryGetRenderSession()?.keyedDomains !== undefined
      ? this.placedSpace(space!, axis)
      : undefined;
  }

  /**
   * On the box a chart's axes are seated beside ({@link _axesBeside}), the
   * pixels its whole domain spans on `axis` in its local frame and its own
   * axis order (as its layout reads its box), once laid out: the keyed
   * domain it maps, widened and niced as every axis over it
   * is (`KeyedDomains.scope`). That box is a plot, and a plot covers its
   * niced domain, not only the hull of its marks, so an axis seated beside
   * it sits at the domain's floor, on both axes (a facet panel that draws
   * only its y axis still covers the shared x domain). On a space with no
   * data 0 the domain's width is centered on the content's. Undefined on
   * any other node, and on a space that maps no domain.
   */
  public domainSpan(axis: 0 | 1): [number, number] | undefined {
    const frame = this.layoutFrames?.[axis];
    const space = this.coveredDomain(axis, this.scopeSpace(axis));
    if (frame === undefined || space === undefined) return undefined;
    const niced = this.tryGetRenderSession()!.keyedDomains!.scope(
      this,
      axis,
      space,
      undefined
    )[0];
    if (!isCONTINUOUS(niced) || !isCONTINUOUS(space)) return undefined;
    // A width domain, centered on the content's, in the content's frame
    // (`differenceSpan`).
    const [min, max] =
      domainOver(space) === "widths"
        ? differenceSpan(space, niced)
        : [niced.dataInterval.min, niced.dataInterval.max];
    if (!Number.isFinite(min) || !Number.isFinite(max)) return undefined;
    const a = frame.sigma * min + frame.originPx;
    const b = frame.sigma * max + frame.originPx;
    return [Math.min(a, b), Math.max(a, b)];
  }

  /** Where its `anchor` sits in its local frame on `axis`. Its baseline is
   *  its start where it has no data 0 to share ({@link baselineIsStart}). */
  public localAnchor(axis: FancyDirection, anchor: Anchor): number | undefined {
    const dir = elaborateDirection(axis);
    return localAnchorOf(
      this.intrinsicDims?.[dir],
      anchor === "baseline" && this.baselineIsStart(dir) ? "min" : anchor
    );
  }

  private get _displayTransform(): Transform | undefined {
    const tx = this._projectTranslate(0);
    const ty = this._projectTranslate(1);
    // Derive a transform whenever the ledger supplies a translate OR one was
    // written, so lowering sees the position either way. Undefined only for a
    // node with neither (an unplaced leaf).
    if (tx === undefined && ty === undefined && !this.transform)
      return undefined;
    return { translate: [tx, ty], scale: this.transform?.scale };
  }

  public place(
    axis: FancyDirection,
    value: number,
    anchor: Anchor = "min"
  ): void {
    const dir = elaborateDirection(axis);
    // Until the anchor's local point is determined (see `anchorDetermined`), the
    // only thing place() can record is the local `min` — `center`/`max` aren't
    // stored, and `baseline` can't resolve its origin without a local `min`.
    if (!anchorDetermined(this.intrinsicDims?.[dir], anchor)) {
      if (anchor === "min") {
        this.intrinsicDims![dir].min = value;
        this._geometry = undefined;
      }
      return;
    }

    // Already placed on this axis? The "I have an opinion, don't move me" signal,
    // now read off the ledger (see `_isPlacedOn`), not the retired translate.
    if (this._isPlacedOn(dir)) return;

    // Pin the anchor to `value` (shared with `setExtent`'s rank-1 pin), rather
    // than reading a separately-stored `center`/`max` — so the two placement
    // paths can never disagree on an asymmetric box.
    this._pinAnchor(dir, anchor, value);
  }

  /**
   * Write a node's per-axis extent from OWNED bbox keys (min/max/center/size)
   * — the bbox-backed primitive that `span` and an authoritative `position` pin
   * share. Two or more owned keys DETERMINE the box (size included — the
   * size-setting case, e.g. span's two edges): the local box keeps its min and
   * takes the size, and the translate is the absolute min less that local
   * min. A single owned key is a
   * position pin: the size comes from the node's own layout (the second
   * equation), the local box is left intact, and only the translate moves — so
   * the pin OVERRIDES a self-placed translate, which the write-once `place()`
   * cannot. Anchor keys map start→min, end→max, middle→center; `baseline`
   * (the origin) is not a bbox key, so a baseline pin still uses `place()`.
   *
   * The rank-2 solve writes through the PERSISTENT per-axis ledger
   * ({@link _bbox}) so it mirrors the node's authoritative geometry: a
   * determining constraint resets the axis's ledger (overriding the
   * self-layout seed). Cross-call over-determination
   * detection (two constraints fighting over one axis) waits on the authority
   * model — a self-layout default vs a hard constraint pin.
   */
  public setExtent(
    axis: FancyDirection,
    owned: Partial<Record<BBoxKey, number>>,
    owner?: string
  ): void {
    const dir = elaborateDirection(axis);
    const keys = (
      Object.entries(owned) as [BBoxKey, number | undefined][]
    ).filter((e): e is [BBoxKey, number] => e[1] !== undefined);
    if (keys.length === 0) return;

    const sizeOwned = keys.length >= 2;

    if (!sizeOwned) {
      // Rank-1 position pin: a single anchor key lands at its value; the size
      // is the node's own layout (the second equation). No BBox needed — the
      // anchor's local point is derived directly, the SAME `localAnchorPoint`
      // arithmetic `place()` uses, so the two paths can't diverge (and the hot
      // pin path allocates nothing). The local box is left intact; only the
      // translate moves, so the pin OVERRIDES a self-placed translate.
      const [key, value] = keys[0];
      if (key === "size") return; // a lone size can't determine a position
      this._pinAnchor(dir, key, value);
      return;
    }

    // Rank-2: two+ owned keys DETERMINE the box (size included). This is an
    // overriding determination — it discards whatever the node's own layout seed
    // (or an earlier pin) recorded for this axis. So the persistent ledger is
    // RESET to hold just these keys — and is now the SOLE record of this axis's
    // position.
    this._bbox ??= [undefined, undefined];
    const bbox = (this._bbox[dir] = new BBox(numbers));
    for (const [key, value] of keys)
      this._addEquation(bbox, dir, key, value, owner);
    const absMin = bbox.readValue("min");
    const size = bbox.readValue("size");
    if (absMin === undefined || size === undefined) return; // under-determined

    if (!this.intrinsicDims) this.intrinsicDims = [];
    // Store only the local box (min, size); the `dims` getter derives center/max.
    // The local min stays where the node's own layout put it: a container's
    // children are placed in its local frame, so moving that frame's min to 0
    // would draw them off the box by the old min (a spread pinned across a
    // cell on an upward y drew its bars one cell away). The translate is
    // read as `absMin − localMin` either way.
    this.intrinsicDims[dir] = {
      ...(this.intrinsicDims[dir] ?? {}),
      min: this.intrinsicDims[dir]?.min ?? 0,
      size,
    };
    this._geometry = undefined;
    // Translate is derived from the solved ledger, not written here; clear any
    // stale prior value (see `_clearTranslateIfSolved`).
    this._clearTranslateIfSolved(dir);
  }

  /**
   * Authoritative override pin: land `anchor` at `value`, REBUILDING the
   * ledger when the axis was already self-placed — which the write-once `place()`
   * cannot do. The public face of {@link _pinAnchor}, shared by an authoritative
   * `position` pin (scatter repositioning a self-placed glyph). Handles EVERY
   * anchor, `baseline` (the origin) included, so no override bypasses the ledger
   * — every reader (`dims`/render via `_projectTranslate`) derives the new
   * position. Optional on `Placeable` for the same reason as `setExtent` (a `ref`
   * stand-in doesn't implement it; only real constraint targets are ever pinned).
   */
  public pinAnchor(axis: FancyDirection, value: number, anchor: Anchor): void {
    this._pinAnchor(elaborateDirection(axis), anchor, value);
  }

  /**
   * Pin one axis so the box's `anchor` lands at `value`, deriving the
   * anchor's local point from `(min, size)` via `localAnchorPoint`. The single
   * arithmetic shared by `place()`'s determined branch, `setExtent`'s rank-1
   * position pin, and the public {@link pinAnchor}, so the placement paths can
   * never disagree on an asymmetric box. Writes only the translate; the local
   * box is left intact.
   */
  private _pinAnchor(dir: Direction, anchor: Anchor, value: number): void {
    const intrinsic = this.intrinsicDims?.[dir];
    // Is this a re-pin of an already-placed axis (so rebuild the ledger below)?
    // Read the ledger's prior state (see `_isPlacedOn`) before the block below
    // mutates it.
    const override = this._isPlacedOn(dir);

    // Record the pin into the ledger so it represents EVERY anchor, `baseline`
    // included. A `baseline` pin sets the box's local-0 ORIGIN (not a
    // min/max/center edge), so record the absolute min that origin implies —
    // screen-min = origin + localMin = value + intrinsicDims.min — and
    // `_projectTranslate`/`dims` derive its geometry like any other anchor. A
    // `setExtent` rank-1 / re-placement OVERRIDE rebuilds the axis ledger (a new
    // position), re-seeding the frame-invariant size.
    this._bbox ??= [undefined, undefined];
    if (override || !this._bbox[dir]) this._bbox[dir] = new BBox(numbers);
    const ledger = this._bbox[dir]!;
    if (intrinsic?.size !== undefined)
      this._addEquation(ledger, dir, "size", intrinsic.size);
    if (anchor === "baseline") {
      this._addEquation(ledger, dir, "min", value + (intrinsic?.min ?? 0));
    } else {
      this._addEquation(ledger, dir, anchor, value);
    }

    // Write the pin's translate, then reconcile: on a solved axis the ledger is
    // the authority so the write is cleared (a re-pin OVERRIDING an earlier
    // written translate has its stale value cleared too, not left to diverge);
    // on an under-determined axis (size unknown) the write stays as the readers'
    // fallback. See `_clearTranslateIfSolved`.
    this.ensureTranslate()[dir] = translateForAnchor(intrinsic, anchor, value);
    this._clearTranslateIfSolved(dir);
  }

  /**
   * Write ONLY this axis's size (align `"size"`) — no bbox ledger, no
   * translate write. Overwrites whatever the node's own layout computed for
   * `size` (e.g. a bare rect's baked `DEFAULT_RECT_SIZE`) in place, so a
   * subsequent position write (a companion align, or the parent's seat for
   * a child its constraints left unplaced) still lands normally — this genuinely does
   * not participate in position resolution at all.
   */
  public setSizeOnly(
    axis: FancyDirection,
    size: number,
    _owner?: string
  ): void {
    const dir = elaborateDirection(axis);
    if (!this.intrinsicDims) this.intrinsicDims = [];
    this.intrinsicDims[dir] = { ...(this.intrinsicDims[dir] ?? {}), size };
    this._geometry = undefined;
  }

  /** {@link Placeable.spaceOn} */
  public spaceOn(dir: Direction): UnderlyingSpace | undefined {
    return this._underlyingSpace?.[dir];
  }

  /** Lazily ensure `transform.translate` exists (preserving any `scale`) and
   *  return it. Shared by `place()` and `setExtent` — the one place the
   *  `[undefined, undefined]` "unplaced on both axes" seed is written. */
  private ensureTranslate(): (number | undefined)[] {
    if (!this.transform) this.transform = { translate: [undefined, undefined] };
    if (!this.transform.translate)
      this.transform.translate = [undefined, undefined];
    return this.transform.translate;
  }

  public embed(direction: FancyDirection): void {
    this.intrinsicDims![elaborateDirection(direction)].embedded = true;
  }

  /**
   * Make this node draw nothing: it keeps its dims, its layout, its datum and
   * its ref-anchoring role, but contributes no display items. Every lower path
   * goes through {@link INTERNAL_lower}, so replacing the lowering — rather than
   * consulting a "visible" flag at paint — makes the node invisible everywhere by
   * construction. A mark with no value is built this way (`withGoFish.ts`);
   * `GoFishRef` draws nothing for the same reason. Unlike {@link hidden}, it
   * gives no shape to a compositor either. With a `row`, it is that row of a
   * node that holds several ({@link rowCount}) that draws nothing.
   */
  public INTERNAL_emitNothing(row?: number): void {
    if (row === undefined) this._lower = () => [];
    else (this._silentRows ??= new Set()).add(row);
  }

  /** The rows this node draws, in the order they are painted, `isDrawn`
   *  leaving some out ({@link INTERNAL_lower}). */
  private paintedRows(isDrawn?: (row: number) => boolean): readonly number[] {
    const silent = this._silentRows;
    const hides = this.hidesRows() && !this.underComposite();
    const all = this.rowsInOrder();
    return silent === undefined && !hides && isDrawn === undefined
      ? all
      : all.filter(
          (row) =>
            silent?.has(row) !== true &&
            !(hides && this.rowHidden(row)) &&
            isDrawn?.(row) !== false
        );
  }

  /** Whether `.hidden()` hides row `row` of this node, itself or by the row
   *  of the mark it is attached to. */
  private rowHidden(row: number): boolean {
    if (this._hiddenRows?.has(row)) return true;
    const host = this.hostOf(row);
    return host?.row !== undefined && host.node.rowHidden(host.row);
  }

  /** Whether some rows may be hidden ({@link rowHidden}). */
  private hidesRows(): boolean {
    return (
      this._hiddenRows !== undefined ||
      this._attachedTo?.node.hidesRows() === true
    );
  }

  /** The rows of this node in paint order: by the z-order of each
   *  ({@link zOrder}), then in the order of the data, as the marks of one
   *  layer are (`orderChildrenForPaint`). */
  private rowsInOrder(): readonly number[] {
    if (this.rowCount === 1) return ONE_ROW;
    const rows = this.eachRow((row) => row);
    const z = this._rowZOrders;
    return z === undefined
      ? rows
      : rows.sort((a, b) => (z[a] ?? 0) - (z[b] ?? 0));
  }

  /**
   * Whether this node holds nothing at all: a layer (every operator's node)
   * with no child that holds anything, as an operator over no rows. A mark
   * is never empty, even one that draws nothing (a blank, a hidden mark):
   * it has a place.
   */
  public isEmpty(): boolean {
    return (
      this.type === "layer" &&
      this.children.every(
        (child) => child instanceof GoFishNode && child.isEmpty()
      )
    );
  }

  /**
   * Lend this node's own drawing to another node to paint: the returned
   * function lowers the node exactly as it was built to draw itself, placed
   * at `transform` (an absolute transform, like `INTERNAL_lower`'s override)
   * and mapped by `toPixel`. Call it while lowering, like any `_lower`. It lends the node's own lowering
   * even when the node has been silenced (`INTERNAL_emitNothing`), so a node
   * can be silenced and lend in either order, any number of times. A
   * `time.transition()` moves a keyframe's text this way: it draws the copy
   * where the playhead has taken the text. With a `row`, it lends the drawing
   * of that row alone ({@link rowCount}).
   */
  public INTERNAL_lendDrawing(
    row?: number
  ): (transform: Transform, toPixel: ToPixel) => DisplayList.PaintItem[] {
    const own = this._ownLower;
    // Lowered as `INTERNAL_lower` lowers, ids and live channels included,
    // but without the visibility rule: the node painting the copy owns when
    // it shows.
    return (at, toPixel) => {
      if (!own) return [];
      // One row is placed by its own origin, which is `rowOrigin` in the
      // node's frame, where the row draws.
      let transform = at;
      if (row !== undefined && this.rowCount > 1) {
        const [x, y] = displayTranslate(at);
        const origin = this.rowOrigin(row);
        transform = { translate: [x - origin[0], y - origin[1]] };
      }
      const pageBox = this.pageBox(transform, toPixel, undefined);
      return this.filtered(
        this.lowerWith(
          own,
          transform,
          toPixel,
          undefined,
          pageBox,
          false,
          row === undefined ? this.rowsInOrder() : [row]
        ),
        pageBox
      );
    };
  }

  /**
   * Make this node's items show only while `visible()` says so, as a PAINT-time
   * fact: the items are lowered either way, and their opacity is patched per
   * frame from the same live-slot side table a `live()` channel uses.
   *
   * This is the other half of the pair with {@link INTERNAL_emitNothing}, and
   * the difference is which tier decides. A node that must not draw AT ALL
   * (a mark with no value, a `ref`, a keyframe a transition moves when its sequence
   * keeps no history) is hidden by construction, at resolve. A node whose
   * drawing comes and goes with a signal — a `time.sequence`'s keyframe
   * groups, where the clock picks which band is showing, or the keyframe marks
   * a `time.transition()` leaves behind as its trail — cannot be, because a
   * resolve-time answer would make the signal a pipeline dependency and put
   * the whole chart through layout on every tick. The layout is the same
   * either way (every keyframe is placed, which is what holds the axes still),
   * so only the painting changes, and only the painting is patched.
   *
   * A rule is set under an `owner`, the thing that decides it (a
   * `time.sequence` for its keyframes). The rule covers the node's whole
   * subtree: a node paints only while every owner's rule holds, and each
   * owner's rule is the one set nearest the node (see `effectiveVisibility`).
   * So marks that an elaboration pass adds under the node later are hidden
   * with it, a descendant can refine what the same owner decides for its own
   * subtree (a transition's trail, over the sequence's keyframe groups), and
   * setting a rule again from the same owner, e.g. on a second layout,
   * replaces the first rather than piling up.
   *
   * Emitting nothing WINS over this: a node whose `_lower` returns no items has
   * nothing to patch, so the two compose with no coordination.
   *
   * The limitation is the live channels' own: the item the runtime records for
   * hit-testing is the one lowered at resolve, so a hidden node still answers
   * to a pointer. See /internals/frontend/reactivity.
   */
  public INTERNAL_visibleWhile(owner: object, visible: () => boolean): void {
    (this.__gfVisible ??= new Map()).set(owner, visible);
  }

  /**
   * Record that `node` belongs to this node as a mark though it lives outside
   * its subtree (a label the label pass seats in the tier above), in both
   * directions: `this._attachments` lists it, and `node._attachedTo` names
   * this node, and which of its rows when it holds several. Whoever takes the
   * mark over (a `time.transition()`) takes its attachments with it, and an
   * attachment paints under its mark's animation. `rows` is, for each row of
   * `node`, the row of this node it belongs to.
   */
  public INTERNAL_attach(node: GoFishNode, rows?: Uint32Array): void {
    (this._attachments ??= []).push(node);
    node._attachedTo = { node: this, rows };
  }

  /**
   * Animate this node's items at PAINT time: the node lowers at rest, and
   * `rule` rewrites the items to the build clock's current state and patches
   * the fields that change per frame through the live-slot side table, the
   * same channel `INTERNAL_visibleWhile` and a `live()` value use. Nothing is
   * laid out again: the node keeps its layout box, the room it takes at rest.
   * The nodes attached to this one (its labels) paint under the same rule, as
   * riders that follow its timing. See `src/animation/paint.ts`. With a
   * `row`, the rule is for that row of a node that holds several
   * ({@link rowCount}).
   */
  public INTERNAL_animate(rule: AnimationRule, row = 0): void {
    (this.__gfAnimate ??= [])[row] = rule;
  }

  /** The visibility this node paints under: for each owner, the rule set
   *  nearest the node, on it or an ancestor, and all of them must hold. A rule
   *  set on a node covers its whole subtree, including nodes a later
   *  elaboration pass adds under it (a label's `Text`, an axis's ticks), so
   *  nothing has to be stamped node by node. Undefined when no rule is set
   *  anywhere up the chain, which is the static path. TODO(#1267): it reads
   *  the parent chain only, so a label does not follow its mark's rule as it
   *  follows its `.hidden()` (`paintAncestors`); should it? */
  private effectiveVisibility(): (() => boolean) | undefined {
    const owners = new Set<object>();
    const rules: (() => boolean)[] = [];
    for (let n: GoFishNode | undefined = this; n; n = n.parent) {
      if (n.__gfVisible === undefined) continue;
      for (const [owner, rule] of n.__gfVisible) {
        if (owners.has(owner)) continue;
        owners.add(owner);
        // One decision per rule, shared by every item the rule covers, so a
        // tick patches the items whose rule changed its answer and no others.
        rules.push(sharedDecision(rule));
      }
    }
    if (rules.length === 0) return undefined;
    if (rules.length === 1) return rules[0];
    return () => {
      for (const rule of rules) if (!rule()) return false;
      return true;
    };
  }

  /**
   * Lower this node and its subtree into display-list items: call this node's
   * `_lower`, then append the lowered label. `transformOverride` is the baked
   * absolute transform from the bake pass. `isDrawn` says which of the rows
   * a mark holds are drawn ({@link rowCount}), for a coordinate space that
   * leaves some of them out.
   */
  public INTERNAL_lower(
    coordinateTransform?: CoordinateTransform,
    transformOverride?: Transform,
    isDrawn?: (row: number) => boolean
  ): DisplayList.PaintItem[] {
    // Children are NOT pre-recursed here. A node reaching
    // INTERNAL_lower is either a leaf (no children) or a bake boundary (coord,
    // box, connect, arrow, enclose, …) that carries its own absolute transform —
    // a boundary must re-walk its subtree with that transform composed in (via
    // `bakeChildren`) so descendants land in absolute coordinates before
    // `toPixel`. Pre-recursed, parent-relative child items would be mispositioned.
    // A node with no lowering of its own draws only its children, so with
    // no children it draws nothing: an operator over a group with no rows,
    // such as an empty cell's.
    if (!this._lower && this.children.length === 0) return [];
    const session = this.getRenderSession();
    // A hidden node draws nothing, or, under a compositor, its shape only.
    const visibility = this.visibility();
    if (visibility === "none") return [];
    const toPixel = session.toPixel;
    if (!toPixel) {
      throw new Error("[gofish] toPixel not set on the render session");
    }

    const transform = transformOverride ?? this._displayTransform;
    const pageBox = this.pageBox(transform, toPixel, coordinateTransform);
    // The bake lowers the children of a node with no lowering of its own
    // directly, unless the node is filtered: then it lowers them here, where
    // it put them, to filter them as one picture.
    let items: DisplayList.PaintItem[];
    if (this._lower)
      items = this.lowerWith(
        this._lower,
        transform,
        toPixel,
        coordinateTransform,
        pageBox,
        true,
        this.paintedRows(isDrawn)
      );
    else if (this._filter !== undefined)
      items = lowerChildrenOffset(this, transform, coordinateTransform);
    else
      throw new Error(
        `[gofish] node type "${this.type}" has no lower() yet — cannot ` +
          `emit the display list.`
      );
    let drawn = this.filtered(items, pageBox);
    if (visibility === "shape") markShapeOnly((drawn = plainItems(drawn)));
    session.drawn?.set(this, drawn);
    return drawn;
  }

  /** This node's box on the page when it is drawn at `transform`
   *  ({@link pageBoxOf}), computed once, on first call: one row's, or, with
   *  no `row`, the whole mark's, which its `effect` reads. */
  private pageBox(
    transform: Transform | undefined,
    toPixel: ToPixel,
    coordinateTransform: CoordinateTransform | undefined,
    row?: number
  ): () => PageBox {
    let box: PageBox | undefined;
    return () =>
      (box ??= pageBoxOf(this, transform, coordinateTransform, toPixel, row));
  }

  /** The node's drawing under its `effect` option, which filters the whole
   *  drawing as one picture, over the node's box on the page (`pageBox`,
   *  `filterOver`) grown by the outlines drawn past it
   *  ({@link outlineReach}). Both {@link INTERNAL_lower} and a lent
   *  drawing ({@link INTERNAL_lendDrawing}) draw through it. */
  private filtered(
    items: DisplayList.PaintItem[],
    pageBox: () => PageBox
  ): DisplayList.PaintItem[] {
    if (items.length === 0 || this._filter === undefined) return items;
    // TODO(#1437): the region is the node's layout box on the page grown by
    // its outlines and a declared slack of a few pixels (`filterOver`), so
    // ink further past the box (rotated tick labels, overflowing text) is
    // clipped. The right region is the drawn items' own bounds, which needs
    // text measured in the display list.
    return [
      {
        kind: "group",
        transform: {},
        filter: filterOver(this._filter, pageBox(), this.outlineReach()),
        children: plainItems(items),
      },
    ];
  }

  /** How far the outlines of this node and the nodes under it are drawn
   *  past their boxes, the most of any ({@link strokeOverhang}). */
  private outlineReach(): number {
    let reach = this.strokeOverhang;
    for (const child of this.children)
      if (child instanceof GoFishNode)
        reach = Math.max(reach, child.outlineReach());
    return reach;
  }

  /**
   * The body of {@link INTERNAL_lower}, shared with the drawing
   * {@link INTERNAL_lendDrawing} lends: call `lower` for this node, stamp the
   * items' ids, wire its live channels, and, when `withVisibility` is set,
   * apply the paint-time visibility rule. A lent drawing skips that rule
   * because the node painting it decides when it shows, and it passes the
   * lowering it was lent, which the node itself may since have been silenced
   * out of. `rows` are the rows of its data to draw, in paint order
   * ({@link rowCount}).
   */
  private lowerWith(
    lower: Lower,
    transform: Transform | undefined,
    toPixel: ToPixel,
    coordinateTransform: CoordinateTransform | undefined,
    pageBox: () => PageBox,
    withVisibility: boolean,
    rows: readonly number[]
  ): DisplayList.PaintItem[] {
    // Paint-time animation (see `INTERNAL_animate`): this node's own rule, or
    // the rule of the mark it is attached to. A taken-over drawing skips it:
    // its new owner decides how it shows.
    const rules = withVisibility
      ? (this.__gfAnimate ?? this._attachedTo?.node.__gfAnimate)
      : undefined;
    const [tx, ty] = displayTranslate(transform);
    const direction = this.yFrame.direction;
    const liveChannels = this.__gfLive;
    const hides = withVisibility && this.hidesRows();
    // An animation rule and a live channel are read per row, a hidden row is
    // among `rows` only where a compositor reads its shape, and a node made
    // to draw nothing (`INTERNAL_emitNothing`) has another lowering.
    const together =
      lower === this._ownLower &&
      rules === undefined &&
      liveChannels === undefined &&
      !(hides && rows.some((row) => this.rowHidden(row)))
        ? this.lowerTogether(
            { rows, transform, space: coordinateTransform, toPixel },
            pageBox
          )
        : undefined;
    let items: DisplayList.PaintItem[] = together ? [together] : [];
    // Where the items of each of `rows` start in `items`.
    const starts: number[] = [];
    for (const row of together ? [] : rows) {
      starts.push(items.length);
      let drawn = lower(
        {
          intrinsicDims: this.drawnDims(row),
          transform,
          renderData: this.renderData,
          coordinateTransform,
          toPixel,
          local: ([x, y]) => [x + tx, direction * y + ty],
          pageBox:
            this.rowCount === 1
              ? pageBox
              : this.pageBox(transform, toPixel, coordinateTransform, row),
          toPageBox: (points) => {
            let box: PageBox | undefined;
            return () =>
              (box ??= placedPageBox(points(), coordinateTransform, toPixel));
          },
          row,
        },
        [],
        this
      );
      // Live channels (a `live()` value): bake a datum-bound thunk per
      // channel into the paint-time side table so paint re-evaluates it
      // reactively. The thunks are held OUTSIDE the display item (WeakMap) so
      // the item stays pure data for serialization / normalized-DOM captures.
      if (liveChannels) {
        const plain = (drawn = plainItems(drawn));
        const datum = this.rowDatum(row);
        const slots: Record<string, () => unknown> = {};
        for (const channel in liveChannels) {
          const accessor = liveChannels[channel];
          slots[channel] = () => accessor(datum);
        }
        for (const item of plain) setLiveSlots(item, slots);
      }
      // Stamp the items with the id of the mark drawn (hit-testing hook): the
      // node's uid, or, for one of several rows, the row's (`rowId`).
      // Boundary nodes re-walk children through the children's own
      // INTERNAL_lower, so descendants keep their own ids; `??=` preserves
      // any id a lower body sets itself.
      const id = this.rowId(row);
      const own: DisplayList.PaintItem[] = [];
      for (const item of drawn) {
        if ((item.id ??= id) === id) own.push(item);
        items.push(item);
      }
      // The row's painted style: the style of its first own item that puts
      // down paint (a fill or a stroke). A boundary's items include its
      // children's, which carry their own ids, and an own item may carry no
      // paint of its own (a scaled box's `group`, a compositor's `composite`
      // or `mask`), so neither stands for the node's paint. The animation and
      // visibility rules below replace an item's style rather than mutate it,
      // so this stays the style at rest.
      this._paintedStyles[row] ??= own
        .map((item) =>
          DisplayList.hasInstances(item) ? undefined : item.style
        )
        .find((s) => s?.fill !== undefined || s?.stroke !== undefined);
      if (hides && this.rowHidden(row)) markShapeOnly(plainItems(drawn));
      const title = this.title?.(row);
      if (title !== undefined)
        for (const item of own.length > 0 ? own : drawn)
          if (DisplayList.hasInstances(item)) item.title = () => title;
          else item.title = title;
    }
    // A container lowers its leaves through their own `lowerWith`, so each
    // node looks up its ancestors for the flag, as for visibility.
    if (items.length > 0 && this.inGuide())
      for (const item of items) {
        // The item of a mark that holds rows has none already.
        if (DisplayList.hasInstances(item)) continue;
        item.datum = undefined;
        item.role = roleFor(undefined);
      }
    // A node with no items has nothing to hide, so it skips the walk to the
    // root that finding its visibility takes.
    if (!withVisibility || items.length === 0) return items;
    // Lowering is paint, not resolve: the reads below (the rule's paint, the
    // visibility) register nothing with any chart. The inputs they read were
    // registered as the chart resolved.
    if (rules) {
      const plain = (items = plainItems(items));
      const role = this.__gfAnimate ? "host" : "rider";
      // Each row is a mark of its own, which grows from its own baseline.
      starts.forEach((start, i) =>
        rules[
          role === "host" ? rows[i] : (this.hostOf(rows[i])!.row ?? 0)
        ]?.paint(
          plain.slice(start, starts[i + 1]),
          { transform: this.rowTransform(transform, rows[i]), toPixel },
          this,
          role
        )
      );
    }
    // Paint-time visibility (see `INTERNAL_visibleWhile`): the item keeps the
    // opacity it was lowered with while it is showing, and goes to 0 while it
    // is not. The STATIC value is read here, so a headless lowering and a
    // screenshot show exactly what the live chart shows at that playhead; the
    // slot then patches the one attribute per frame.
    const visible = this.effectiveVisibility();
    if (visible) {
      const showing = readLive(visible);
      const plain = (items = plainItems(items));
      for (const item of plain) {
        const own = item.style?.opacity ?? 1;
        if (!showing) item.style = { ...item.style, opacity: 0 };
        setLiveSlots(item, { opacity: () => (visible() ? own : 0) });
      }
    }
    return items;
  }

  /** The drawing of the rows of `frame` as one item, for a node that holds many
   *  and draws each as a plain rect or ellipse in a color ({@link RowShape}) or
   *  as a text ({@link LowerRows}), or undefined for any other. */
  private lowerTogether(
    frame: RowsFrame,
    pageBox: () => PageBox
  ): DisplayList.InstancesItem | undefined {
    if (this.rowCount === 1 || frame.rows.length === 0) return undefined;
    const together =
      this._rowShape === undefined
        ? this._lowerRows?.(this, frame, pageBox)
        : this.boxesTogether(this._rowShape, frame, pageBox);
    if (together === undefined) return undefined;
    const inGuide = this.inGuide();
    const { title } = this;
    const { rows, given, draw } = together;
    const item = this.rowStep(
      "item",
      {
        ...given,
        ...frame,
        rows,
        inGuide,
        title,
        boxes: this._rowBoxes,
        inks: this._rowInk,
        pointSize: this.pointSize,
      },
      (): DisplayList.InstancesItem | undefined => {
        const drawn = draw();
        return (
          drawn && {
            ...drawn,
            rows: Uint32Array.from(rows),
            id: this.uid,
            role: roleFor(inGuide ? undefined : this.rowDatum(rows[0])),
            datum: inGuide ? noDatum : this._held!.datum,
            title,
          }
        );
      }
    );
    item?.rows.forEach((row, i) => {
      this._paintedStyles[row] ??= item.styles[item.styleOf[i]];
    });
    return item;
  }

  /** The rows of a shape that draws each as a rect or an ellipse. */
  private boxesTogether(
    { shape, rx, ry, box, style }: RowShape,
    { rows, transform, space, toPixel }: RowsFrame,
    pageBox: () => PageBox
  ): RowsTogether {
    const styles = style(this, pageBox);
    return {
      rows,
      given: {
        styles:
          styles instanceof CodeColumn ? { ...styles } : { distinct: [styles] },
        dims: statedDims(this),
        embedded: this.intrinsicDims!.map((d) => d.embedded),
      },
      draw: () => {
        const colors = rowStyles(styles, rows);
        if (colors === undefined) return undefined;
        const n = rows.length;
        const [x, y, w, h] = [0, 0, 0, 0].map(() => new Float64Array(n));
        for (let i = 0; i < n; i++) {
          const drawn = box(
            this.drawnDims(rows[i])!,
            transform,
            space,
            toPixel
          );
          if (drawn === undefined) return undefined;
          [x[i], y[i], w[i], h[i]] = drawn;
        }
        return {
          kind: "rows",
          shape,
          x,
          y,
          w,
          h,
          rx,
          ry,
          ...colors,
        };
      },
    };
  }

  /** The id of the items that draw row `row`: the node's own, or one per row
   *  when it holds several ({@link rowCount}). */
  public rowId(row: number): string {
    return this.rowCount === 1 ? this.uid : DisplayList.rowId(this.uid, row);
  }

  /** Whether a layout has run over this node or a tree it sits in. A tree
   *  built for a render has none until it is laid out. */
  public get laidOut(): boolean {
    return this.renderSession !== undefined;
  }

  public setRenderSession(session: RenderSession): void {
    this.renderSession = session;
    // A pattern's unit resolves its colors in this render's scale.
    for (const p of this.patterns) p.unit.setRenderSession(session);
    this.children.forEach((child) => {
      if (
        "setRenderSession" in child &&
        typeof child.setRenderSession === "function"
      ) {
        child.setRenderSession(session);
      }
    });
  }

  /** The union-find of unknown units this node's walks run in (measure.ts):
   *  the render session's when there is one (`RenderSession.units`), else the
   *  one the root of the first walk over this node's tree owns, which that
   *  walk creates. The layout pass and the embedding pass read the same one,
   *  so they see the type walk's bindings. */
  private walkUnits(): Units {
    const session = this.tryGetRenderSession();
    if (session !== undefined)
      return (session.units ??= new Units(
        (session.diagnostics ??= new Diagnostics())
      ));
    for (let n: GoFishNode | undefined = this; n; n = n.parent) {
      if (n.units !== undefined) return n.units;
    }
    return (this.units = new Units());
  }

  public getRenderSession(): RenderSession {
    if (this.renderSession) {
      return this.renderSession;
    }
    if (this.parent && "getRenderSession" in this.parent) {
      return this.parent.getRenderSession();
    }
    throw new Error("Render session not set");
  }

  /** Non-throwing session lookup for the layout-path σ-scope registry: the full
   *  `gofish()` flow always sets a session before layout, but a
   *  standalone `node.layout(...)` (some coord/confluence tests) has none — then
   *  the scope solve just uses a throwaway registry with identical arithmetic. */
  public tryGetRenderSession(): RenderSession | undefined {
    if (this.renderSession) return this.renderSession;
    const parent = this.parent as
      | { tryGetRenderSession?: () => RenderSession | undefined }
      | undefined;
    return parent && typeof parent.tryGetRenderSession === "function"
      ? parent.tryGetRenderSession()
      : undefined;
  }

  public render(container: HTMLElement, options: GoFishRenderOptions) {
    return gofish(container, options, this);
  }

  /**
   * Render to a detached `<svg>` element instead of mounting into the page.
   * Same options as {@link render}, plus `background`. Requires a DOM
   * (browser or notebook front-end); headless Node is tracked in #577.
   */
  public toSVGElement(
    options: GoFishExportOptions = {}
  ): Promise<SVGSVGElement> {
    return gofishToSVGElement(options, this);
  }

  /** Render to a standalone SVG markup string. See {@link toSVGElement}. */
  public toSVG(options: GoFishExportOptions = {}): Promise<string> {
    return gofishToSVG(options, this);
  }

  /**
   * Emit the post-layout *render IR* — a flat display list of positioned
   * primitives in absolute pixels, solved at this viewport. The SVG/Canvas/
   * WebGPU backends each consume it. See {@link toDisplayList}.
   */
  public toDisplayList(options: GoFishRenderOptions = {}) {
    return toDisplayList(this, options);
  }

  /**
   * Render and save to `filename`. Format is inferred from the extension
   * (only `.svg` today). In a browser this downloads; in Node it writes the
   * file.
   */
  public save(
    filename: string,
    options: GoFishExportOptions = {}
  ): Promise<void> {
    return gofishSave(filename, options, this);
  }

  public name(name: string | Token): this {
    this._name = name;
    return this;
  }

  public scope(): this {
    this._isScope = true;
    return this;
  }

  /**
   * Label this node (see `labels/elaborate.tsx`). `call` stands for the
   * `.label()` call the label comes from, and the labels of one call are
   * placed together: a mark's or an operator's `.label()` passes the one
   * `call` it made to every node it labels. Called on a node directly, it
   * is a call of its own.
   */
  public label(
    accessor: LabelAccessor,
    options?: LabelOptions,
    call: object = {}
  ): this {
    checkLabelOptions(options);
    (this._labels ??= []).push({
      accessor,
      ...withKindValues(options),
      group: call,
    });
    return this;
  }

  public setKey(key: string): this {
    this.key = key;
    return this;
  }

  /**
   * Relate nodes inside this layer. `fn` receives the layer's environment
   * (`relateEnv`: one operand per name inside the layer) and returns a list of
   * clauses. A clause is either a constraint (`Constraint.align`, ...), which
   * places its operands, or a term that draws: an operator or mark such as
   * `arrow(opts, [a, b])` or `enclose(opts, [a, b])`, whose children may
   * mix operands from the environment with fresh marks. A drawing clause
   * becomes a child of this layer, recorded in the layer's clause list
   * (`_relateClauses`), and the layer lays it out after the clauses that
   * write the positions it reads (see `scheduleRelate` in
   * `constraints/relate.ts`). A later call replaces the clauses of an earlier
   * one. `rows` are the rows the layer was drawn for, when it is a mark: a
   * drawing clause is a mark position over them, so an empty-scope `chart()`
   * in it binds them, as one among the layer's children does.
   *
   * Each call is a binding form: its operands carry this layer as their
   * scope, so an operand used in a nested layer's clause still means the
   * node this layer's lookup finds, not a same-named node of the nested
   * layer.
   */
  public async relate(fn: RelateFn, rows?: unknown): Promise<this> {
    this.requireLayer();
    return this.INTERNAL_relate(fn(relateEnv(this), this), rows);
  }

  /**
   * The core of {@link relate}: install `clauses` (what a relate callback
   * returns) in place of an earlier call's. An operator that relates its
   * children by their slot handles (`spread`, `scatter`, `partition`, ...)
   * calls it directly, since it reads no environment. The clauses are all
   * resolved before the layer changes, so one that throws leaves the layer
   * as it was. A drawing clause is resolved in a fresh registry nested in
   * the one the layer's plain children were resolved in (`_names`; a root
   * for a layer built without the combinator), so a `selectAll` in a clause
   * sees the names the layer holds, and the call that replaces it discards
   * that registry, so its names are gone.
   */
  public async INTERNAL_relate(
    clauses: unknown,
    rows?: unknown
  ): Promise<this> {
    this.requireLayer();
    const names = this._names?.child() ?? new LayerContext();
    let resolved: Awaited<ReturnType<typeof resolveRelateClauses>>;
    try {
      resolved = await resolveRelateClauses(clauses, this, names, rows);
    } catch (e) {
      names.discard();
      throw e;
    }
    const { constraints, nodes, positions } = resolved;
    // A later call replaces the drawing clauses of an earlier one.
    const old = this._relateClauses;
    const kept = this.children.filter((_, i) => !old.has(i));
    this._clauseNames?.discard();
    this._clauseNames = names;
    this._relateClauses = new Map(
      positions.map((position, k) => [kept.length + k, position])
    );
    for (const node of nodes) node.parent = this;
    this.children = [...kept, ...nodes];
    // The relate's constraints replace an earlier relate's, and the layer's
    // paint-order defaults for its own relational-mark children stay.
    this.constraints = [...(this._paintDefaults ?? []), ...constraints];
    // A drawing clause that is a relational mark (`enclose`, `line`, ...)
    // paints under the nodes it reads, by the same default a layer gives its
    // children (`applyRelationalZBelowDefaults`); a clause's operands are
    // names of this layer.
    applyRelationalZBelowDefaults(this, nodes);
    return this;
  }

  /** Only a layer schedules clauses around its solve (layer.tsx). */
  private requireLayer(): void {
    if (this.type !== "layer" && this.type !== "box") {
      throw new Error(
        `.relate() is a layer method, but it was called on a ${this.type}. ` +
          `Wrap the nodes to relate in a layer([...]) and relate that.`
      );
    }
  }

  /** `.zOrder(value)`: where the node is painted among the children of its
   *  layer. With a `row`, where that row is painted among the rows of a node
   *  that holds several ({@link rowCount}). */
  public zOrder(value: number, row?: number): this {
    if (row === undefined || this.rowCount === 1) {
      this._zOrder = value;
      this._rowZOrders = undefined;
    } else (this._rowZOrders ??= [])[row] = value;
    return this;
  }

  /**
   * `.hidden(value = true)`: the node keeps its layout, its datum, its name
   * and everything it feeds (scales, axes, legends, refs), and paints
   * nothing, so it takes no pointer either. An ancestor's hidden wins over a
   * descendant's `.hidden(false)`: a node paints only when no node on its
   * path to the root is hidden ({@link visibility}). On one node the last call
   * wins.
   *
   * Hidden drops paint, not shape: under a compositor, which reads its
   * operands' shapes, a hidden node lowers as it would draw, and its items
   * are recorded as shape only (`displayList/shapeOnly.ts`), so a hidden
   * operand still gives its alpha (porterDuff.tsx). A label hides with its
   * mark, though it lives out of the mark's subtree ({@link INTERNAL_attach}).
   *
   * With a `row`, it hides or shows that row of a node that holds several
   * ({@link rowCount}).
   */
  public hidden(value = true, row?: number): this {
    if (row === undefined || this.rowCount === 1) {
      this._hidden = value;
      this._hiddenRows = undefined;
      return this;
    }
    this._hidden = false;
    if (value) (this._hiddenRows ??= new Set()).add(row);
    else this._hiddenRows?.delete(row);
    return this;
  }

  /**
   * How this node draws ({@link hidden}): `"shown"`; `"shape"`, hidden below
   * the nearest compositor, which reads its shape; or `"none"`, hidden with
   * no compositor reading it. A node is hidden when it never paints
   * (`_neverPaints`, a `blank()`), or when `.hidden()` is set on it, an
   * ancestor up to the nearest compositor, or the mark one of them is
   * attached to (a label's). Never painting is the node's own: a blank's
   * label shows unless the blank is `.hidden()`. A hidden flag at or above
   * the compositor is the compositor's own to answer for: the compositor
   * draws nothing, or is itself a shape. With a `row`, it is how that row
   * draws ({@link rowCount}).
   */
  public visibility(row?: number): "shown" | "shape" | "none" {
    if (this._neverPaints) return this.underComposite() ? "shape" : "none";
    for (const at of this.paintAncestors(row))
      if (
        at.node._hidden ||
        (at.row === undefined
          ? at.node._hiddenRows?.size === at.node.rowCount
          : at.node._hiddenRows?.has(at.row))
      )
        return this.underComposite() ? "shape" : "none";
    return "shown";
  }

  /** Whether this node itself draws nothing of its own: `.hidden()` set it,
   *  or it is built as one that never paints (`_neverPaints`, a `blank()`),
   *  which no `.hidden()` call turns back on. */
  public isHidden(): boolean {
    return this._hidden || this._neverPaints;
  }

  /**
   * The nodes whose paint this node's paint follows: itself, its ancestors
   * up to the nearest compositor, and, for each of them attached to a mark
   * (a label), that mark's own paint ancestors.
   */
  private *paintAncestors(row?: number): Generator<MarkAt> {
    yield { node: this, row };
    for (let n: GoFishNode | undefined = this; n; n = n.parent) {
      if (n !== this) yield { node: n };
      const host = n.hostOf(n === this ? row : undefined);
      if (host) yield* host.node.paintAncestors(host.row);
      if (n.parent && COMPOSITE_TYPES.has(n.parent.type)) return;
    }
  }

  /** Whether a compositor is above this node, reading its shape. */
  private underComposite(): boolean {
    for (let n = this.parent; n; n = n.parent)
      if (COMPOSITE_TYPES.has(n.type)) return true;
    return false;
  }

  /** Whether the bake stops at this node, which lowers its own subtree
   *  (`coordinateTransforms/bake.ts`): a boundary type, or a node with a
   *  `effect`, which draws its subtree as one picture. */
  public isBakeBoundary(): boolean {
    return BAKE_BOUNDARY_TYPES.has(this.type) || this._filter !== undefined;
  }

  /** The raw author-set z-order hint, or `undefined` if never set (distinct
   *  from an explicit `.zOrder(0)`). Callers that need a numeric sort key
   *  should apply `?? 0`; callers that need to detect "was a hint given at
   *  all" should compare against `undefined`. */
  public getZOrder(): number | undefined {
    return this._zOrder;
  }
}

const isGoFishNode = (node: GoFishNode | GoFishAST): node is GoFishNode => {
  return "intrinsicDims" in node && "transform" in node && "dims" in node;
};

const nodeLabel = (node: GoFishNode | GoFishAST): string => {
  const name = isGoFishNode(node) ? node._name : node.name;
  return `${node.type}${name ? ` (${name})` : ""}`;
};

/** One line per node, plus optional detail lines printed inside the node's
 *  console group. The shared shape every debug tree printer below formats into. */
type TreeLine = { label: string; details?: string[] };

/** Depth-first console printer shared by the debug tree dumps: a node with
 *  children (or detail lines) opens a console group, everything else is a
 *  single line. */
const walkTree = (
  node: GoFishNode | GoFishAST,
  format: (node: GoFishNode | GoFishAST) => TreeLine,
  indent: string = ""
): void => {
  const { label, details } = format(node);
  const children = ("children" in node ? node.children : undefined) ?? [];
  const grouped = children.length > 0 || (details?.length ?? 0) > 0;
  if (grouped) console.group(`${indent}${label}`);
  else console.log(`${indent}${label}`);
  details?.forEach((line) => console.log(`${indent}${line}`));
  children.forEach((child) => walkTree(child, format, indent + "  "));
  if (grouped) console.groupEnd();
};

export const debugNodeTree = (node: GoFishNode | GoFishAST): void =>
  walkTree(node, (n) => {
    const details: string[] = [];
    if (isGoFishNode(n)) {
      n.intrinsicDims?.forEach((dim, i) => {
        details.push(
          `${i === 0 ? "Width" : "Height"}: ${JSON.stringify({
            min: dim.min,
            center: dim.center,
            max: dim.max,
            size: dim.size,
          })}`
        );
      });
      if (n.transform)
        details.push(`Transform: ${JSON.stringify(n.transform.translate)}`);
      details.push(`Combined Dimensions: ${JSON.stringify(n.dims)}`);
    }
    return { label: `Node: ${nodeLabel(n)}`, details };
  });

const formatSpace = (s: UnderlyingSpace): string => {
  if (isCONTINUOUS(s)) {
    return `${s.origin}(${toJSON(s.dataInterval)})`;
  }
  if (isORDINAL(s)) return `ordinal(${s.domain})`;
  if (isUNDEFINED(s)) return `undefined`;
  return "unknown";
};

export const debugUnderlyingSpaceTree = (node: GoFishNode | GoFishAST): void =>
  walkTree(node, (n) => ({
    label: `${nodeLabel(n)} → [${n.resolveUnderlyingSpace().map(formatSpace).join(", ")}]`,
  }));

const formatArgValue = (val: any): string => {
  if (
    typeof val === "object" &&
    val !== null &&
    "type" in val &&
    val.type === "datum"
  ) {
    return `v(${JSON.stringify(val.datum)})`;
  }
  if (Array.isArray(val)) return `[${val.map(formatArgValue).join(", ")}]`;
  if (typeof val === "object" && val !== null) {
    return `{${Object.entries(val)
      .map(([key, nested]) => `${key}: ${formatArgValue(nested)}`)
      .join(", ")}}`;
  }
  return JSON.stringify(val);
};

const formatArgs = (args: any): string => {
  if (args === undefined || args === null) return "";
  try {
    return ` ${formatArgValue(args)}`;
  } catch {
    return ` [Object]`;
  }
};

export const debugInputSceneGraph = (node: GoFishNode | GoFishAST): void =>
  walkTree(node, (n) => ({
    label: `${nodeLabel(n)}${isGoFishNode(n) ? formatArgs(n.args) : ""}`,
  }));
