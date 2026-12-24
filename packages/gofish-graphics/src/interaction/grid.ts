// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Reactivity — /internals/frontend/reactivity
// </gofish-wiki>

/**
 * Boxes looked up by place. The chart is cut into square cells, and each cell
 * lists the boxes that reach into it, so what is near a pointer is found
 * without reading the rest.
 */

/** A box in the chart's pixels. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

export class BoxGrid {
  private readonly columns: number;
  private readonly rows: number;
  /** The lists, one after another: cell `c` has those from `ends[c]` up to
   *  `ends[c + 1]`. */
  private readonly ends: Uint32Array;
  private readonly lists: Uint32Array;
  private readonly box: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };

  /**
   * The boxes 0 up to `count`, where `bounds` writes box `i` to `out`, over a
   * chart of `width` by `height`. A box past the chart's edge is in the cells
   * along it, and one with no place is in none. `cell` is the smallest side of
   * a cell, in pixels.
   */
  constructor(
    count: number,
    private readonly bounds: (i: number, out: Box) => void,
    width: number,
    height: number,
    private readonly cell: number
  ) {
    const cells = (size: number) =>
      Math.max(1, Math.floor(size / this.cell) + 1);
    // The cells grow until the lists hold a few entries per box, so that large
    // boxes do not fill them.
    for (;;) {
      this.columns = cells(width);
      this.rows = cells(height);
      let entries = 0;
      this.eachBox(count, (_, c0, c1, r0, r1) => {
        entries += (c1 - c0 + 1) * (r1 - r0 + 1);
      });
      if (entries <= 8 * count + 4096) break;
      this.cell *= 2;
    }
    const { columns, rows } = this;
    const ends = new Uint32Array(columns * rows + 1);
    this.eachBox(count, (_, c0, c1, r0, r1) => {
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) ends[r * columns + c + 1]++;
    });
    for (let c = 1; c < ends.length; c++) ends[c] += ends[c - 1];
    const lists = new Uint32Array(ends[ends.length - 1]);
    const next = ends.slice();
    this.eachBox(count, (i, c0, c1, r0, r1) => {
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) lists[next[r * columns + c]++] = i;
    });
    this.ends = ends;
    this.lists = lists;
  }

  /** The boxes of the cell the point is in, in their order. */
  at(x: number, y: number): Uint32Array {
    const c = this.row(y) * this.columns + this.column(x);
    return this.lists.subarray(this.ends[c], this.ends[c + 1]);
  }

  /** Call `f` with each box that touches the box `by` px around a point, once
   *  each, in no order. */
  near(x: number, y: number, by: number, f: (i: number) => void): void {
    const { box, columns, ends, lists } = this;
    const [x0, x1, y0, y1] = [x - by, x + by, y - by, y + by];
    const [c0, c1] = [this.column(x0), this.column(x1)];
    const [r0, r1] = [this.row(y0), this.row(y1)];
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const cell = r * columns + c;
        for (let at = ends[cell]; at < ends[cell + 1]; at++) {
          this.bounds(lists[at], box);
          if (box.x1 < x0 || box.x0 > x1 || box.y1 < y0 || box.y0 > y1)
            continue;
          // A box in several cells is met in the first of them.
          if (Math.max(c0, this.column(box.x0)) !== c) continue;
          if (Math.max(r0, this.row(box.y0)) !== r) continue;
          f(lists[at]);
        }
      }
  }

  private column(x: number): number {
    return clamp(Math.floor(x / this.cell), this.columns - 1);
  }

  private row(y: number): number {
    return clamp(Math.floor(y / this.cell), this.rows - 1);
  }

  /** Call `f` with each box, in order, and the columns and the rows of cells it
   *  touches. */
  private eachBox(
    count: number,
    f: (i: number, c0: number, c1: number, r0: number, r1: number) => void
  ): void {
    const { box } = this;
    for (let i = 0; i < count; i++) {
      this.bounds(i, box);
      const { x0, y0, x1, y1 } = box;
      if (!(x1 >= x0 && y1 >= y0)) continue;
      f(i, this.column(x0), this.column(x1), this.row(y0), this.row(y1));
    }
  }
}

const clamp = (v: number, max: number): number => Math.max(0, Math.min(max, v));
