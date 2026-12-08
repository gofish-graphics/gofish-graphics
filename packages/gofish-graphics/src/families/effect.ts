/**
 * The `Effect` family: the strategies of the `effect` option every mark and
 * `layer` take (#1267). The option filters the node's whole drawing as one
 * picture, after layout, so no box moves. It takes one strategy, a list of
 * them applied in order (`[Effect.roughen(), Effect.shadow()]`), or a raw
 * CSS filter string (`"url(#shadow)"`).
 *
 * `lib.ts` binds this module as `Effect` (`Effect.shadow()`), and
 * `gofish-graphics/effect` exports the same module. A strategy with no
 * required option is a value as it is, and calling it sets options:
 * `Effect.shadow` is `Effect.shadow()` (#1133, `ast/strategyKind.ts`).
 * `Effect.blur(radius)` has a required option, so it is a call only. A
 * strategy is a plain object, `{ kind, ...params }`, and that object is also
 * its wire form. The kinds and their params are declared once, in
 * gofish-ir's `STRATEGIES` table. Each is drawn as SVG filter primitives
 * (`ast/drawEffect.ts`), never as a CSS filter function, which WebKit
 * ignores on SVG elements.
 */
import type { Frontend } from "gofish-ir";
import { bareKind, given } from "../ast/strategyKind";

/** Every built-in effect strategy. */
export type Effect = Frontend.EffectIR;

/** `shadow()`: a drop shadow. See {@link shadow}. */
export type ShadowEffect = Extract<Effect, { kind: "shadow" }>;
/** `blur(radius)`: a Gaussian blur. See {@link blur}. */
export type BlurEffect = Extract<Effect, { kind: "blur" }>;
/** `roughen()`: wobbled edges. See {@link roughen}. */
export type RoughenEffect = Extract<Effect, { kind: "roughen" }>;
/** `grain()`: paper grain inside the drawing. See {@link grain}. */
export type GrainEffect = Extract<Effect, { kind: "grain" }>;
/** `threshold()`: ink cut to black on white. See {@link threshold}. */
export type ThresholdEffect = Extract<Effect, { kind: "threshold" }>;

/** `grayscale()`: the drawing in grays. See {@link grayscale}. */
export type GrayscaleEffect = Extract<Effect, { kind: "grayscale" }>;

/** `luminanceToAlpha()`: the drawing as a luminance mask. See
 *  {@link luminanceToAlpha}. */
export type LuminanceToAlphaEffect = Extract<
  Effect,
  { kind: "luminanceToAlpha" }
>;

/**
 * A drop shadow that follows the drawing's shape: its coverage, blurred,
 * moved by `x`, `y` and filled with `color`, drawn under it.
 *
 * @param x How far right the shadow falls, in pixels. Default 0.
 * @param y How far down the shadow falls, in pixels. Default 2.
 * @param blur The standard deviation of the shadow's blur, in pixels.
 *   Default 4.
 * @param color The shadow's color, any CSS color. Default
 *   `"rgba(0, 0, 0, 0.35)"`.
 */
export const shadow = bareKind(
  "Effect.shadow",
  (opts: Omit<ShadowEffect, "kind"> = {}): ShadowEffect => ({
    kind: "shadow",
    ...given(opts),
  })
);

/**
 * A Gaussian blur of the whole drawing.
 *
 * @param radius The standard deviation of the blur, in pixels.
 */
export function blur(radius: number): BlurEffect {
  return { kind: "blur", radius };
}

/**
 * Wobble the drawing's edges, as a hand or a photocopier would: each pixel
 * moves by a smooth noise.
 *
 * @param amount How far an edge moves at most, in pixels. Default 2.
 * @param scale How long a wobble is, in pixels. Default 12. A wobble much
 *   shorter than a letter tears small text.
 * @param seed The noise's seed, so a render is the same every time.
 *   Default 1.
 */
export const roughen = bareKind(
  "Effect.roughen",
  (opts: Omit<RoughenEffect, "kind"> = {}): RoughenEffect => ({
    kind: "roughen",
    ...given(opts),
  })
);

/**
 * Paper grain inside the drawing: dark specks of noise over its ink, none
 * outside it.
 *
 * @param amount How dark the grain is, from 0 to 1. Default 0.5.
 * @param scale How large a speck is, in pixels. Default 1.5.
 * @param seed The noise's seed. Default 1.
 */
export const grain = bareKind(
  "Effect.grain",
  (opts: Omit<GrainEffect, "kind"> = {}): GrainEffect => ({
    kind: "grain",
    ...given(opts),
  })
);

/**
 * Spread the ink, then cut it to ink or paper with nothing between: black
 * where the drawing's ink coverage (how dark times how opaque) passes
 * `level`, white elsewhere. It reads coverage, not alpha, so a white bar is
 * paper. It throws color away, so it belongs on a whole figure. Gray is
 * half ink, so thin gray lines and text sit near the cut, and dots or lines
 * closer than about 5 pixels run together.
 *
 * @param spread How far the ink spreads before the cut: a blur's standard
 *   deviation, in pixels. Default 0.5.
 * @param level The coverage above which a pixel is ink, from 0 to 1.
 *   Default 0.4.
 * @param jitter How much the level varies over the figure, from 0 to 1.
 *   Default 0.08.
 */
export const threshold = bareKind(
  "Effect.threshold",
  (opts: Omit<ThresholdEffect, "kind"> = {}): ThresholdEffect => ({
    kind: "threshold",
    ...given(opts),
  })
);

/**
 * Draw in grays, as CSS `grayscale(amount)` does.
 *
 * @param amount How far to gray, from 0 (unchanged) to 1 (all gray).
 *   Default 1.
 */
export const grayscale = bareKind(
  "Effect.grayscale",
  (opts: Omit<GrayscaleEffect, "kind"> = {}): GrayscaleEffect => ({
    kind: "grayscale",
    ...given(opts),
  })
);

/**
 * Make each pixel black, with an alpha of its luminance: white is opaque and
 * black is clear. A compositing operator (`intersect`, `subtract`, ...) that
 * reads the drawing as a shape then reads its luminance, as a luminance mask
 * does. Drawn as SVG `feColorMatrix type="luminanceToAlpha"`, in sRGB.
 */
export const luminanceToAlpha = bareKind(
  "Effect.luminanceToAlpha",
  (): LuminanceToAlphaEffect => ({ kind: "luminanceToAlpha" })
);
