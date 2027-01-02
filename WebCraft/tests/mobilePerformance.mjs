import { editorUrl } from "./editorUrl.mjs";
import { chromium, devices } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { key } from "../src/editor/model.js";
import { fixture } from "./stressProject.mjs";

// Every run uses a fresh browser profile. CPU and connection settings are
// reproducible stress conditions, not a prediction for a specific phone.
const server = process.env.EDITOR_URL
  ? null
  : await preview({
      configFile: false,
      preview: { host: "127.0.0.1", port: 5452, strictPort: true },
      build: { outDir: process.env.PERF_BUILD || "dist" },
    });
const url = editorUrl(process.env.EDITOR_URL || server.resolvedUrls.local[0]);
const rate = Number(process.env.PERF_CPU || 4);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--force-device-scale-factor=2"],
});
const errors = [];
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const ms = (n) => Math.round(n * 10) / 10;
async function exercise(site, label) {
  const p = await browser.newPage({
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    storageState: {
      cookies: [],
      origins: site
        ? [
            {
              origin: new URL(url).origin,
              localStorage: [{ name: key, value: JSON.stringify(site) }],
            },
          ]
        : [],
    },
  });
  p.setDefaultTimeout(45000);
  p.on("pageerror", (e) => errors.push(e.message));
  const tap = (name) => p.getByRole("button", { name, exact: true }).tap();
  const session = await p.context().newCDPSession(p);
  await session.send("Emulation.setCPUThrottlingRate", { rate });
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 80,
    downloadThroughput: 500000,
    uploadThroughput: 200000,
  });
  await p.addInitScript(() => {
    if (window !== top) return;
    const watch = new MutationObserver(() => {
      if (!document.querySelector(".block .inside .bar")) return;
      watch.disconnect();
      requestAnimationFrame(() => performance.mark("blocksReady"));
    });
    watch.observe(document, { subtree: true, childList: true });
  });
  assert.equal((await p.goto(url, { timeout: 90000 })).status(), 200);
  await p.waitForFunction(
    () => performance.getEntriesByName("blocksReady").length,
  );
  await p.evaluate(() => document.fonts.ready);
  const startup = await p.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    return {
      readyMs: Math.round(
        performance.getEntriesByName("blocksReady")[0].startTime,
      ),
      transferKB: Math.round(
        performance
          .getEntriesByType("resource")
          .reduce((a, r) => a + r.transferSize, nav.transferSize) / 1000,
      ),
      mounted: document.querySelectorAll(".block").length,
    };
  });
  console.log(label, "cold start", startup);
  if (!site) {
    await p.close();
    return;
  }
  const frame = p.frameLocator("iframe");
  const first = p.locator("#slot-b0-1>.bar");
  await first.waitFor();
  const sample = async (name, move) => {
    const timings = await p.evaluate(async (moving) => {
      const next = () =>
        new Promise((resolve) => requestAnimationFrame(resolve));
      const results = [];
      for (let i = 0; i < 10; i++) {
        const id = "b0-" + (1 + (i % 2));
        const selector = moving
          ? '.actions > button[aria-label="Move ' +
            (i % 2 ? "up" : "down") +
            '"]'
          : "#slot-" + id + ">.bar";
        const button = document.querySelector(selector);
        if (!button || button.disabled)
          throw Error("Control not available: " + selector);
        await next();
        const t = performance.now();
        button.click();
        await Promise.resolve();
        const selected = document.querySelector(".selected");
        if (selected?.id !== "slot-" + (moving ? "b0-1" : id))
          throw Error("Selection lost");
        if (
          moving &&
          document.querySelector("#slot-root0 .inside .block").id !==
            "slot-b0-" + (i % 2 ? 1 : 2)
        )
          throw Error("Order mismatch");
        void selected.offsetHeight;
        const layout = performance.now() - t;
        await next();
        results.push([layout, performance.now() - t]);
        await next();
      }
      return results;
    }, move);
    const stats = timings[0].map((_, i) =>
      ms(median(timings.slice(1).map((t) => t[i]))),
    );
    console.log(
      name,
      "median to layout / next frame in ms",
      stats,
      "worst frame",
      ms(Math.max(...timings.map((x) => x[1]))),
    );
  };
  await sample("Selection", false);
  await first.tap();
  await sample("Move", true);
  await tap("View");
  await frame.locator("[data-id=b0-1]").waitFor();
  await tap("Build");
  await sample("Move after preview", true);
  const pos = await first.boundingBox();
  const gap = p.locator('[id="slot-root0:4"]');
  const end = await gap.boundingBox();
  const touch = (type, y) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: y ? [{ x: 142, y }] : [],
    });
  await touch("touchStart", pos.y + 20);
  await p.locator(".ghost").waitFor();
  const start = performance.now();
  for (let i = 1; i <= 10; i++)
    await touch(
      "touchMove",
      pos.y + 20 + ((end.y + end.height / 2 - pos.y - 20) * i) / 10,
    );
  await p.locator('[id="slot-root0:4"].valid').waitFor();
  await touch("touchEnd");
  const order = async (expected) =>
    p.waitForFunction(
      ([k, id]) =>
        JSON.parse(localStorage.getItem(k)).nodes.root0.children[3] === id,
      [key, expected],
    );
  await order("b0-1");
  console.log(
    "Ten touch updates through durable drop including automation, ms",
    Math.round(performance.now() - start),
  );
  await tap("View");
  await frame
    .locator("[data-id=root0] > [data-id=b0-1]:nth-child(4)")
    .waitFor();
  await tap("Build");
  await tap("Undo");
  await order("b0-4");
  await p.locator(".pages summary").tap();
  await p.locator(".pageList button").last().tap();
  const other = site.pages.length - 1;
  await p.locator("#slot-b" + other + "-1").waitFor();
  await tap("View");
  await frame.locator("[data-id=b" + other + "-1]").waitFor();
  await p.reload({ timeout: 90000 });
  await p.locator("#slot-b" + other + "-1").waitFor();
  await order("b0-4");
  console.log("Drag, preview order, undo, page change and reload passed");
  await p.close();
}
try {
  console.log("CPU slowdown", rate, "4 Mbps / 80 ms");
  await exercise(null, "Starter");
  await exercise(fixture(12, 150, 500), "2,150 blocks / 12 pages");
  if (process.env.PERF_LIMIT) {
    await exercise(fixture(3, 100, 2800), "3,000 blocks / 3 pages");
    await exercise(fixture(100, 25, 525), "3,000 blocks / 100 pages");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
