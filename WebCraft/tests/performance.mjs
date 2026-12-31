import { chromium } from "playwright-core";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import assert from "node:assert/strict";
import { blocks } from "../src/blocks/blocks.js";
import { key } from "../src/editor/model.js";

// Deterministic projects. All fixtures stay inside a throwaway browser profile.
function fixture(count, perPage, first) {
  const nodes = {},
    pages = [];
  for (let page = 0; page < count; page++) {
    const id = "p" + page;
    const name = "Screen " + page;
    const root = "root" + page;
    pages.push({ id, name, root });
    const total = page === 0 ? first : perPage;
    function add(id, type, parent, props = {}) {
      nodes[id] = {
        id,
        type,
        parent,
        children: [],
        props: { ...blocks[type].defaults, ...props },
      };
      if (parent) nodes[parent].children.push(id);
    }
    add(root, "Page", null);
    let group;
    for (let i = 1; i < total; i++) {
      const k = "b" + page + "-" + i;
      if (i % 10 === 0) {
        group = k;
        add(k, "Card", root);
      } else add(k, "Text", group || root, { text: name + " block " + i });
    }
  }
  return {
    version: 2,
    name: "Stress test",
    root: pages[0].root,
    nodes,
    pages,
    navigation: true,
  };
}
const median = (a) => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)];
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
const server = process.env.EDITOR_URL
  ? null
  : await preview({
      configFile: false,
      preview: { host: "127.0.0.1", port: 5397, strictPort: true },
      build: { outDir: process.env.PERF_BUILD || "dist" },
    });
const errors = [];
async function open(site) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(60000);
  p.on("pageerror", (e) => errors.push(e.message));
  if (site)
    await p.addInitScript(
      ({ site, key }) => {
        if (
          window === top &&
          ["http:", "https:"].includes(location.protocol) &&
          !localStorage.getItem(key)
        )
          localStorage.setItem(key, JSON.stringify(site));
      },
      { site, key },
    );
  await p.goto(process.env.EDITOR_URL || server.resolvedUrls.local[0]);
  await p.frameLocator("iframe").locator("main").waitFor();
  await p.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll(".brand img")].map((el) => el.decode()),
    ),
  );
  return p;
}
// A separate cold-start sample for phones. The opening status can paint
// before the actual workbench. Report both to avoid mixing those timings.
async function mobileLoad() {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
    viewport: { width: 390, height: 844 },
  });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 80,
    downloadThroughput: 500000,
    uploadThroughput: 200000,
  });
  await p.addInitScript(() => {
    if (self !== top) return;
    const observer = new MutationObserver(() => {
      if (!document.querySelector("#slot-title > .bar")) return;
      observer.disconnect();
      performance.mark("workbenchMounted");
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await p.goto(process.env.EDITOR_URL || server.resolvedUrls.local[0], {
    timeout: 60000,
  });
  await p.locator("#slot-title > .bar").waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(
    () => performance.getEntriesByName("first-contentful-paint").length > 0,
  );
  const sample = await p.evaluate(() => {
    const resources = performance
      .getEntriesByType("resource")
      .filter((e) => e.name.startsWith(location.origin));
    const navigation = performance.getEntriesByType("navigation")[0];
    return {
      load: Math.round(navigation.loadEventEnd),
      firstPaint: Math.round(
        performance.getEntriesByName("first-contentful-paint")[0].startTime,
      ),
      workbenchMounted: Math.round(
        performance.getEntriesByName("workbenchMounted")[0].startTime,
      ),
      transfer: resources.reduce(
        (sum, e) => sum + e.transferSize,
        navigation.transferSize,
      ),
      branding: resources
        .filter((e) => e.name.includes("brand-"))
        .map((e) => e.decodedBodySize),
    };
  });
  await p.close();
  return sample;
}
try {
  if (process.env.PERF_PHONE) {
    const samples = [];
    for (let i = 0; i < 3; i++) samples.push(await mobileLoad());
    console.log(
      "Phone simulation, 4x CPU slowdown, 4 Mbps, 80 ms latency",
      JSON.stringify(samples),
    );
  }
  const runs = [];
  for (let run = 0; run < 3; run++) {
    const p = await open();
    runs.push(
      await p.evaluate(() => {
        const resources = performance
          .getEntriesByType("resource")
          .filter((r) => r.name.startsWith(location.origin));
        return {
          transfer: resources.reduce(
            (n, r) => n + r.transferSize,
            performance.getEntriesByType("navigation")[0].transferSize,
          ),
          load: Math.round(
            performance.getEntriesByType("navigation")[0].loadEventEnd,
          ),
          bytes: resources.reduce(
            (n, r) => n + r.decodedBodySize,
            performance.getEntriesByType("navigation")[0].decodedBodySize,
          ),
          js: resources
            .filter((r) => r.name.endsWith(".js"))
            .reduce((n, r) => n + r.decodedBodySize, 0),
        };
      }),
    );
    await p.close();
  }
  console.log(
    "Cold page loads, ms and uncompressed bytes",
    JSON.stringify(runs),
  );
  const count = Number(process.env.PERF_PAGES || 12),
    per = Number(process.env.PERF_BLOCKS || 150),
    first = Number(process.env.PERF_FIRST || 500);
  const site = fixture(count, per, first);
  const total = Object.keys(site.nodes).length;
  assert.ok(
    [count, per, first].every(Number.isInteger) &&
      total <= 3000 &&
      count >= 2 &&
      per >= 2 &&
      first >= 3,
  );
  const p = await open(site);
  const frame = p.frameLocator("iframe");
  await frame.getByText("Screen 0 block 1", { exact: true }).waitFor();
  console.log(
    "Project",
    count,
    "pages",
    total,
    "blocks",
    first,
    "on current page",
  );
  await p.locator("#slot-b0-1 > .bar").waitFor();
  const timings = await p.evaluate(async () => {
    const next = () => new Promise((res) => requestAnimationFrame(res));
    const edit = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    ).set;
    const select = [],
      input = [],
      frames = [];
    const start = performance.now();
    for (let t = 0; t < 9; t++) {
      await next();
      const a = performance.now();
      document.querySelector("#slot-b0-" + ((t % 2) + 1) + " > .bar").click();
      await Promise.resolve();
      const field = document.querySelector("#field-text");
      void field.offsetWidth;
      select.push(performance.now() - a);
      await next();
      const b = performance.now();
      edit.call(field, "Edited " + t);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      await Promise.resolve();
      void document.querySelector(".selected .summary").offsetWidth;
      input.push(performance.now() - b);
      await next();
      frames.push(performance.now() - b);
    }
    return {
      select,
      input,
      frames,
      elapsed: Math.round(performance.now() - start),
    };
  });
  await frame.getByText("Edited 8", { exact: true }).waitFor();
  console.log(
    "Median ms, select / input through layout / input to next frame",
    ...["select", "input", "frames"].map((k) => +median(timings[k]).toFixed(1)),
    "interaction loop",
    timings.elapsed,
  );
  const switches = [];
  for (const i of [1, 0, 1, 0]) {
    await p.locator(".pages summary").click();
    const t = performance.now();
    await p.locator(".pageList button").nth(i).click();
    await frame
      .getByText(i ? "Screen 1 block 1" : "Edited 8", { exact: true })
      .waitFor();
    switches.push(Math.round(performance.now() - t));
  }
  console.log("Page switches including automation, ms", switches);
  await p.reload();
  await frame.getByText("Edited 8", { exact: true }).waitFor();
  const saved = await p.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)),
    key,
  );
  assert.equal(Object.keys(saved.nodes).length, total);
  assert.equal(saved.nodes["b0-1"].props.text, "Edited 8");
  assert.equal(saved.nodes["b0-2"].props.text, "Edited 7");
  if (!process.env.PERF_BUILD) {
    assert.ok(
      runs.every((r) => r.js > 0 && r.js < 500000),
      "editor must defer code and ZIP modules",
    );
    if (first >= 200) {
      await p.locator("#slot-b0-1 > .bar").waitFor();
      const mounted = await p.locator(".canvas .block").count();
      assert.ok(
        mounted < first / 2,
        "workbench should only mount nearby groups",
      );
      console.log("Initially mounted workbench blocks", mounted);
      const lastText = (first - 1) % 10 === 0 ? first - 2 : first - 1;
      const tail = "b0-" + lastText;
      const input = p.locator("#field-text");
      const original = frame.locator('[data-id="b0-1"]');
      await original.evaluate((e) => (e.dataset.kept = "yes"));
      await frame
        .locator('[data-id="' + tail + '"]')
        .evaluate((el) => el.click());
      await p.locator("#slot-" + tail + ".selected > .bar").waitFor();
      await p.waitForFunction((id) => {
        const r = document
          .querySelector("#slot-" + id + " > .bar")
          .getBoundingClientRect();
        const view = document.querySelector(".canvas").getBoundingClientRect();
        return r.top >= view.top - 1 && r.bottom <= view.bottom + 1;
      }, tail);
      await input.fill("Far end");
      await frame.getByText("Far end", { exact: true }).waitFor();
      assert.equal(
        await original.getAttribute("data-kept"),
        "yes",
        "an edit preserves unrelated preview elements",
      );
      await p.getByRole("button", { name: "Undo", exact: true }).click();
      await frame
        .getByText("Screen 0 block " + lastText, { exact: true })
        .waitFor();
      // Scroll to an unmounted section, drag a block into a later gap, then undo.
      const middle = Math.floor(first / 20) * 10;
      await p
        .locator(".canvas")
        .evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
      const bar = p.locator("#slot-b0-" + (middle + 1) + " > .bar");
      const gap = p.locator('[id="slot-b0-' + middle + ':3"]');
      await gap.scrollIntoViewIfNeeded();
      await bar.hover();
      const bounds = await gap.boundingBox();
      await p.mouse.down();
      await p.mouse.move(bounds.x + 40, bounds.y + bounds.height / 2, {
        steps: 18,
      });
      await p.waitForFunction(() => document.querySelector(".gap.valid"));
      await p.mouse.up();
      const reordered = await p.evaluate(
        ({ key, middle }) =>
          JSON.parse(localStorage.getItem(key)).nodes["b0-" + middle].children,
        { key, middle },
      );
      assert.equal(reordered[2], "b0-" + (middle + 1));
      await p.getByRole("button", { name: "Undo", exact: true }).click();
      await p.getByRole("button", { name: "Outline", exact: true }).click();
      await p.locator('[data-node="' + tail + '"]').click();
      await p.locator("#slot-" + tail + ".selected > .bar").waitFor();
      await p.getByRole("button", { name: "Inventory", exact: true }).click();
      console.log(
        "Distant preview selection, scrolling, drag, undo and outline verified",
      );
      await p.locator(".canvas").evaluate((el) => el.scrollTo(0, 0));
      await p.locator("#slot-b0-2 > .bar").click();
      await input.fill("Ready for export");
      await frame.getByText("Ready for export", { exact: true }).waitFor();
      if (process.env.PERF_EXPORT) {
        const pending = p.waitForEvent("download", { timeout: 120000 });
        await p.getByTitle("Export ZIP", { exact: true }).click();
        await input.fill("Edited during export");
        await frame
          .getByText("Edited during export", { exact: true })
          .waitFor();
        const file = await pending;
        const zip = await JSZip.loadAsync(await readFile(await file.path()));
        const data = JSON.parse(
          await zip.file("webcraft.json").async("string"),
        );
        assert.equal(data.pages.length, count);
        assert.equal(
          data.pages[0].root.children[1].props.text,
          "Ready for export",
        );
        assert.ok(
          (await zip.file("src/App.jsx").async("string")).includes(
            "Ready for export",
          ),
        );
        await p.reload();
        await frame
          .getByText("Edited during export", { exact: true })
          .waitFor();
        console.log("Export snapshot and simultaneous edits verified");
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log("Navigation, preview and saved edits verified.");
} finally {
  await browser.close();
  await server?.close();
}
