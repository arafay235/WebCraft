// Original pixel landscape, embedded so it also works from file://.
function landscape() {
  let seed = 19;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 112" shape-rendering="crispEdges">';
  function rect(x, y, w, h, c) {
    svg +=
      '<rect x="' +
      Math.floor(x) +
      '" y="' +
      Math.floor(y) +
      '" width="' +
      w +
      '" height="' +
      h +
      '" fill="#' +
      c +
      '"/>';
  }
  ["50b7ce", "72d4d9", "a6e5d7", "f8e6ad", "ffcd81", "ffb775"].forEach((c, i) =>
    rect(0, i * 12, 240, 12, c),
  );
  for (let y = -12; y <= 12; y++) {
    const w = Math.round(Math.sqrt(150 - y * y));
    rect(149 - w, 38 + y, 2 * w, 1, "fff7bb");
  }
  for (let i = 0; i < 18; i++)
    rect(
      random() * 240,
      random() * 32,
      5 + Math.round(random() * 23),
      2,
      "fff1ca",
    );
  for (let x = 0; x < 240; x++) {
    const y = Math.floor(
      Math.min(
        56,
        14 + Math.abs(x - 62) * 0.84,
        32 + Math.abs(x - 106) * 0.63,
        21 + Math.abs(x - 205) * 0.71,
        27 + Math.abs(x - 18) * 0.58,
      ) +
        random() * 2,
    );
    rect(x, y, 1, 74 - y, x < 62 || (x > 170 && x < 205) ? "5587a5" : "39658b");
    if (y < 26 + random() * 6)
      rect(x, y, 1, Math.floor((33 - y) * random() + 1), "fff2ca");
    const z = Math.floor(
      60 - 14 * Math.sin(x / 28) - 7 * Math.cos(x / 14) + random() * 3,
    );
    rect(x, z, 1, Math.max(0, 74 - z), "207484");
  }
  rect(0, 70, 240, 42, "39adba");
  for (let i = 0; i < 370; i++) {
    const x = random() * 240,
      y = random() * 42;
    rect(
      x,
      70 + y,
      Math.floor(random() * 12 + 1),
      1,
      Math.abs(x - 146) < random() * 24
        ? "ffdd8d"
        : random() > 0.5
          ? "277f98"
          : "7edbd1",
    );
  }
  for (const side of [0, 1])
    for (let x = 0; x < 95; x++) {
      const u = side ? 239 - x : x,
        y = Math.floor(83 + x * 0.31 + Math.sin(x / 9) * 2);
      rect(u, y, 1, Math.max(0, 112 - y), "0b364e");
      if (random() < 0.17) {
        const h = Math.round((95 - x) * (0.32 + random() * 0.62));
        for (let j = 0; j < h; j++) {
          let w = Math.floor(j * 0.13 * (1 + (j % 6) / 9));
          rect(u - w, y - h + j, 2 * w + 1, 1, "0b364e");
        }
      }
    }
  return (
    "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg + "</svg>")
  );
}
export const lake = landscape();
