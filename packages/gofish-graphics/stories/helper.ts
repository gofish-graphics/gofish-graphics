export const initializeContainer = () => {
  const container = document.createElement("div");
  container.style.margin = "20px";
  document.body.appendChild(container);

  return container;
};

/** Show in `container` the message GoFish refuses `spec` with, `w` px wide.
 *  It lays the spec out (`toDisplayList`) and does not mount it: a mounted
 *  chart is laid out after `render` resolves, so an error of the layout is
 *  not in `render`'s promise. */
export const renderRefused = (
  container: HTMLElement,
  spec: { toDisplayList(options: object): Promise<unknown> },
  w: number
) => {
  spec.toDisplayList({}).then(
    () => console.error("The spec was expected to throw"),
    (err: unknown) => {
      const box = document.createElement("pre");
      box.style.cssText =
        `width: ${w}px; box-sizing: border-box; margin: 0; ` +
        "padding: 12px 16px; white-space: pre-wrap; " +
        "font: 14px/1.4 monospace; color: #8a1c1c; background: #fdecec; " +
        "border: 1px solid #e3a0a0; border-radius: 4px;";
      box.textContent = err instanceof Error ? err.message : String(err);
      container.replaceChildren(box);
    }
  );
};
