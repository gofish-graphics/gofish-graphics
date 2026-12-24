import { ChartBuilder } from "../lib";
import type { LayerBuilder } from "./marks/chartBuilder";
import { GoFishAST } from "./_ast";
import type { LayerContext } from "./marks/markResult";
import type { FirstFit } from "./choice/firstFit";

/** A row as a spec's function is given it: read-only. `any` stays `any`. */
export type ReadonlyRow<T> = 0 extends 1 & T ? T : Readonly<T>;

/**
 * Rows as a spec's function is given them: a read-only list of read-only
 * rows. `any` stays `any`, as does data that is no list.
 *
 * A function that takes them is typed as a method, `{ f(rows): U }["f"]`:
 * TypeScript compares a method's parameters in both directions, so a function
 * whose parameter is written `(rows: Sale[]) =>` still fits.
 */
export type ReadonlyRows<T> = 0 extends 1 & T
  ? T
  : T extends readonly (infer Row)[]
    ? readonly ReadonlyRow<Row>[]
    : T;

/** Optional third argument: when provided by ChartBuilder.resolve(), named marks register each produced node/datum here. */
export type Mark<T> = (
  d: T,
  key?: string | number,
  layerContext?: LayerContext
) =>
  | GoFishAST
  | Promise<GoFishAST>
  | (() => GoFishAST | Promise<GoFishAST>)
  | ChartBuilder<any, any>;

/**
 * One child of a combinator (`spread(opts, [...])`, `layer([...])`,
 * `intersect([a, b])`, ...) or the body a `createMark` component returns: a
 * mark, or anything a mark can produce (a built node such as `ref(...)`, a
 * promise of one, a chart or layer builder). Every such child is reified by
 * the one `resolveMarkResult` path.
 */
export type MarkChild =
  | Mark<any>
  | ReturnType<Mark<any>>
  | PromiseLike<GoFishAST>
  | LayerBuilder
  // A choice among marks: the alternative the straightline spec gives it.
  | FirstFit<MarkChild>;

export type Operator<T, U> = (_: Mark<U>) => Promise<Mark<T>>;
