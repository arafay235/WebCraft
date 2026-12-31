import { createElement as h } from "react";

// Small, raised layout diagrams inspired by the shapes of the blocks.
const layouts = {
  Page: [[9, 2, 22, 28]],
  Section: [
    [3, 4, 34, 8],
    [3, 15, 34, 12],
  ],
  Row: [
    [2, 7, 10, 18],
    [15, 7, 10, 18],
    [28, 7, 10, 18],
  ],
  Column: [
    [7, 2, 26, 7],
    [7, 12, 26, 7],
    [7, 22, 26, 7],
  ],
  Grid: [
    [4, 3, 14, 11],
    [21, 3, 14, 11],
    [4, 17, 14, 11],
    [21, 17, 14, 11],
  ],
  Card: [[4, 3, 32, 25]],
};
export function BlockArt({ kind }) {
  const rect = (x, y, width, height, fill, rx = 2) =>
    h("rect", { x, y, width, height, rx, fill });
  return h(
    "svg",
    {
      "aria-hidden": true,
      viewBox: "0 0 40 34",
      width: 40,
      height: 34,
      fill: "none",
    },
    ...(layouts[kind] || []).map(([x, y, w, l], i) =>
      h(
        "g",
        { key: i },
        rect(x, y + 2, w, l, "var(--rim)", 3),
        rect(x, y, w, l, "var(--paint)", 3),
        rect(x + 1, y + 1, w - 2, l - 2, "var(--shine)", 2),
        rect(x + 1, y + 3, w - 2, l - 4, "var(--paint)", 1.5),
      ),
    ),
    kind === "Page" &&
      h(
        "g",
        {},
        rect(13, 8, 14, 7, "var(--paper)", 1),
        rect(13, 18, 14, 2, "var(--paper)"),
        rect(13, 22, 9, 2, "var(--paper)"),
      ),
    kind === "Card" &&
      h(
        "g",
        {},
        rect(8, 7, 24, 10, "var(--paper)", 1),
        rect(8, 20, 14, 2, "var(--paper)"),
        h("path", { d: "M9 17L16 10L20 14L23 12L29 17", fill: "var(--shine)" }),
      ),
    kind === "Spacer" &&
      h(
        "g",
        {
          stroke: "var(--paint)",
          strokeWidth: 2.5,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        },
        h("path", {
          d: "M5 4H35M5 29H35M20 9V24M16 13L20 9L24 13M16 20L20 24L24 20",
        }),
      ),
  );
}
