// The tutorial introduces the sort in step two. The gallery's ordinary
// stacked chart deliberately leaves species in the original order.
import {
  chart,
  spread,
  stack,
  field,
  rect,
} from "../../../packages/gofish-graphics/dist/index.js";
import { seafood } from "../../../packages/gofish-graphics/src/data/catch";
window.render = async () => ({
  "sorted.svg": await chart(seafood, { w: 400, h: 400 })
    .flow(
      spread({ by: "lake", dir: "x" }),
      stack({ by: field("species").sort("count"), dir: "y" })
    )
    .mark(rect({ h: "count", fill: "species" }))
    .toSVG(),
});
