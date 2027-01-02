import { editorUrl } from "./editorUrl.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { key } from "../src/editor/model.js";
import { fixture } from "./stressProject.mjs";

// Stress the editor and the visible preview together. Each project opens in
// its own temporary profile, including when run against a published release.
const server = process.env.EDITOR_URL
  ? null
  : await preview({
      configFile: false,
      preview: { host: "127.0.0.1", port: 5467, strictPort: true },
      build: { outDir: process.env.PERF_BUILD || "dist" },
    });
const url = editorUrl(process.env.EDITOR_URL || server.resolvedUrls.local[0]);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
const errors = [];
const rate = Number(process.env.PERF_CPU || 2);
const rounded = (n) => Math.round(n * 10) / 10;
async function run(site) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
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
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(45000);
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate });
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 40,
    downloadThroughput: 1250000,
    uploadThroughput: 500000,
  });
  await page.addInitScript(() => {
    if (window !== top) return;
    const observer = new MutationObserver(() => {
      if (!document.querySelector(".block .inside .bar")) return;
      observer.disconnect();
      requestAnimationFrame(() => performance.mark("workbench"));
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  const frame = page.frameLocator("iframe");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const first = page.locator("#slot-b0-1>.bar");
  assert.equal((await page.goto(url, { timeout: 90000 })).status(), 200);
  await frame.locator("main").waitFor();
  await page.evaluate(() =>
    Promise.all([
      document.fonts.ready,
      ...[...document.querySelectorAll(".brand img")].map((i) => i.decode()),
    ]),
  );
  await page.waitForFunction(
    () => performance.getEntriesByName("workbench").length,
  );
  console.log(
    site
      ? [
          site.pages.length + " pages",
          Object.keys(site.nodes).length + " blocks",
        ]
      : "Starter",
    await page.evaluate(() => ({
      readyMs: Math.round(
        performance.getEntriesByName("workbench")[0].startTime,
      ),
      transferKB: Math.round(
        performance
          .getEntriesByType("resource")
          .reduce(
            (sum, e) => sum + e.transferSize,
            performance.getEntriesByType("navigation")[0].transferSize,
          ) / 1000,
      ),
      mounted: document.querySelectorAll(".canvas .block").length,
      logos: [...document.querySelectorAll(".brand img")].map((i) => [
        i.naturalWidth,
        i.naturalHeight,
      ]),
    })),
  );
  if (!site) {
    await page.close();
    return;
  }
  const sample = async (moving) => {
    const times = await page.evaluate(async (moving) => {
      const next = () => new Promise((res) => requestAnimationFrame(res));
      const timings = [];
      for (let i = 0; i < 10; i++) {
        const id = "b0-" + (1 + (i % 2));
        const control = document.querySelector(
          moving
            ? '.moves button[aria-label="Move ' + (i % 2 ? "up" : "down") + '"]'
            : "#slot-" + id + ">.bar",
        );
        if (!control || control.disabled) throw Error("Control unavailable");
        await next();
        const start = performance.now();
        control.click();
        await Promise.resolve();
        const selected = document.querySelector(".block.selected");
        if (selected?.id !== "slot-" + (moving ? "b0-1" : id))
          throw Error("Selection lost");
        if (
          moving &&
          document.querySelector("#slot-root0 .inside .block").id !==
            "slot-b0-" + (i % 2 ? 1 : 2)
        )
          throw Error("Incorrect block order");
        void selected.offsetHeight;
        const layout = performance.now() - start;
        await next();
        timings.push([layout, performance.now() - start]);
        // Allow the preview to process each action before sampling again.
        await new Promise((res) => setTimeout(res, 85));
      }
      return timings;
    }, moving);
    console.log(
      moving ? "Outline move" : "Select",
      "median to layout / next frame (ms)",
      [0, 1].map((i) =>
        rounded(
          times
            .slice(1)
            .map((t) => t[i])
            .sort((a, b) => a - b)[4],
        ),
      ),
      "worst frame",
      rounded(Math.max(...times.map((t) => t[1]))),
    );
  };
  await first.waitFor();
  await sample(false);
  await first.click();
  const savedOrder = async (id) =>
    page.waitForFunction(
      ([key, id]) =>
        JSON.parse(localStorage.getItem(key)).nodes.root0.children[3] === id,
      [key, id],
    );
  const checkPreview = async (index) =>
    frame
      .locator('[data-id="root0"] > [data-id="b0-1"]:nth-child(' + index + ")")
      .waitFor();
  const gap = page.locator('[id="slot-root0:4"]');
  const original = frame.locator('[data-id="b0-2"]');
  await original.evaluate((el) => (el.dataset.kept = "yes"));
  const end = await gap.boundingBox();
  await first.hover();
  const start = performance.now();
  await page.mouse.down();
  await page.mouse.move(end.x + 40, end.y + end.height / 2, { steps: 18 });
  await page.locator('[id="slot-root0:4"].valid').waitFor();
  await page.mouse.up();
  await savedOrder("b0-1");
  const dropped = performance.now();
  await checkPreview(4);
  console.log(
    "18 mouse steps to saved drop / preview with automation (ms)",
    Math.round(dropped - start),
    Math.round(performance.now() - start),
  );
  await click("Undo");
  await checkPreview(1);
  await savedOrder("b0-4");
  // Cancelling a pointer drag must leave no target, duplicate or edit.
  await first.hover();
  await page.mouse.down();
  await page.mouse.move(end.x + 40, end.y + end.height / 2, { steps: 4 });
  await page.locator('[id="slot-root0:4"].valid').waitFor();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page
    .locator(".ghost, .gap.valid")
    .first()
    .waitFor({ state: "detached" });
  await savedOrder("b0-4");
  await click("Outline");
  await sample(true);
  await checkPreview(1);
  if (!process.env.PERF_BUILD) {
    assert.ok(
      (await page.locator(".outline .line").count()) < 150,
      "only nearby outline rows should mount",
    );
    await page.getByLabel("Move into block").selectOption("b0-10");
    await frame
      .locator('[data-id="b0-10"] > [data-id="b0-1"]:last-child')
      .waitFor();
    await click("Undo");
    await checkPreview(1);
    assert.equal(
      await original.getAttribute("data-kept"),
      "yes",
      "unrelated preview elements survive moves and undo",
    );
  }
  await page.locator(".pages summary").click();
  await page.locator(".pageList button").last().click();
  const other = "b" + (site.pages.length - 1) + "-1";
  await frame.locator('[data-id="' + other + '"]').waitFor();
  await page.reload({ timeout: 90000 });
  await page.locator("#slot-" + other + ">.bar").waitFor();
  await savedOrder("b0-4");
  await page.close();
  console.log("Drag, preview, undo, outline, page switching and reload passed");
}
try {
  console.log("Desktop CPU slowdown", rate, "10 Mbps / 40 ms");
  await run(null);
  await run(fixture(12, 150, 500));
  if (process.env.PERF_LIMIT) {
    await run(fixture(3, 100, 2800));
    await run(fixture(100, 25, 525));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
