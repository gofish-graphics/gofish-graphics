// Shared by the hero's two scene sets, countries.js and planets.js.
import {
  layer,
  rect,
  text,
} from "../../../packages/gofish-graphics/dist/index.js";

export const frame = { w: 560, h: 345 };
export const label = (value, cx, cy, size = 18) =>
  text({
    text: value,
    cx,
    cy,
    textAnchor: "middle",
    font: { size },
    fill: "#362d29",
  });
// Give every layer the same drawing area, including the margins for labels.
export const scene = (...marks) =>
  layer([rect({ x: 0, y: 0, ...frame, fill: "transparent" }), ...marks]).toSVG(
    frame
  );

// Split each scene into the marks the page animates and the static background.
// A scene draws its marks last, then one label for each mark.
export function toFrames(scenes) {
  const svg = scenes.map(
    (s) => new DOMParser().parseFromString(s, "image/svg+xml").documentElement
  );
  const count = svg[2].querySelectorAll("text").length;
  return svg.map((scene, i) => {
    const labels = [...scene.querySelectorAll("text")].slice(-count);
    const shapes = [
      ...scene.querySelectorAll(i ? "image,ellipse" : "rect"),
    ].slice(-count);
    if (shapes.length !== count || !count)
      throw Error("Expected one mark for each label");
    const marks = shapes.map((node, j) => {
      const label = labels[j],
        circle = node.tagName === "ellipse";
      const n = (k) => Number(node.getAttribute(k));
      const w = circle ? 2 * n("rx") : n("width"),
        h = circle ? 2 * n("ry") : n("height");
      node.remove();
      label.remove();
      return {
        name: label.textContent,
        x: circle ? n("cx") - w / 2 : n("x"),
        y: circle ? n("cy") - h / 2 : n("y"),
        w,
        h,
        tx: +label.getAttribute("x"),
        ty: +label.getAttribute("y"),
        fill: node.getAttribute("fill"),
        image: node.getAttribute("href"),
      };
    });
    return {
      marks,
      background: scene.innerHTML.replace(/(\d+\.\d{2})\d+/g, "$1"),
    };
  });
}
