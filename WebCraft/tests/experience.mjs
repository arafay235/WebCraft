import { editorUrl } from "./editorUrl.mjs";
import { chromium, devices, webkit } from "playwright-core";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { initial, key } from "../src/editor/model.js";

// Use temporary browser profiles so even tests against the published URL
// cannot overwrite a real project. Test the production chunks, including failures.
const server = process.env.EDITOR_URL
  ? null
  : await preview({
      configFile: false,
      preview: { host: "127.0.0.1", port: 5401, strictPort: true },
    });
const url = editorUrl(process.env.EDITOR_URL || server.resolvedUrls.local[0]);
// Match Chromium's device scale to the emulated display. Changing just the
// page scale leaves out-of-process frames at the machine's original scale.
const useWebKit = process.argv.includes("--webkit");
const browser = useWebKit
  ? await webkit.launch()
  : await chromium.launch({
      args: ["--force-device-scale-factor=2"],
      channel: process.env.BROWSER_CHANNEL || "msedge",
    });
const errors = [];
const phone = {
  ...devices[useWebKit ? "iPhone 13" : "Pixel 7"],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: useWebKit ? 3 : 2,
  reducedMotion: "reduce",
};
async function open(options, seed) {
  const page = await browser.newPage({ deviceScaleFactor: 2, ...options });
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.url().startsWith(url) && r.status() >= 400)
      errors.push(r.status() + " " + r.url());
  });
  if (seed)
    await page.addInitScript(
      ({ key, seed }) => {
        if (window === top && !localStorage.getItem(key))
          localStorage.setItem(key, JSON.stringify(seed));
      },
      { key, seed },
    );
  const response = await page.goto(url);
  assert.equal(response.status(), 200);
  await page.locator(".canvas").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const button = (p, name) => p.getByRole("button", { name, exact: true });
const tap = (p, name) => button(p, name).tap();
const saved = (p) =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
async function resize(p, width, height) {
  await p.setViewportSize({ width, height });
  await p.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
}
async function touchGestures() {
  const site = initial();
  for (let i = 0; i < 50; i++) {
    const id = "t" + i;
    site.nodes[id] = {
      ...site.nodes.copy,
      parent: "page",
      id,
      props: { ...site.nodes.copy.props, text: "Sample " + i },
    };
    site.nodes.page.children.push(id);
  }
  const p = await open(phone, site);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y }],
    });
  const bar = p.locator("#slot-t0 > .bar");
  const y = (await bar.boundingBox()).y + 24;
  await touch("touchStart", 190, y);
  for (let i = 1; i <= 12; i++) await touch("touchMove", 190, y - 22 * i);
  await touch("touchEnd");
  await p.waitForFunction(
    () => document.querySelector(".canvas").scrollTop > 80,
  );
  assert.deepEqual(
    (await saved(p)).nodes.page.children,
    site.nodes.page.children,
  );
  await p.reload();
  await bar.waitFor();
  await p.evaluate(() => document.fonts.ready);
  // Start in the middle so a long press cannot cross an auto-scroll edge.
  await bar.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const start = await bar.boundingBox();
  const gap = await p.locator('[id="slot-page:4"]').boundingBox();
  await touch("touchStart", 150, start.y + 20);
  await p.locator(".ghost").waitFor();
  await touch("touchMove", 150, gap.y + gap.height / 2);
  await p.locator('[id="slot-page:4"].valid').waitFor();
  await touch("touchEnd");
  await p.waitForFunction(
    (k) => JSON.parse(localStorage.getItem(k)).nodes.page.children[3] === "t0",
    key,
  );
  await tap(p, "Undo");
  assert.deepEqual(
    (await saved(p)).nodes.page.children,
    site.nodes.page.children,
  );
  await bar.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await touch("touchStart", 150, (await bar.boundingBox()).y + 20);
  await p.locator(".ghost").waitFor();
  await touch("touchMove", 150, gap.y + gap.height / 2);
  await p.locator('[id="slot-page:4"].valid').waitFor();
  await touch("touchCancel");
  await p.locator(".ghost").waitFor({ state: "detached" });
  assert.deepEqual(
    (await saved(p)).nodes.page.children,
    site.nodes.page.children,
  );
  console.log("Swipe scroll, long-press drag, undo and cancelled drop passed");
  await p.close();
}
async function mobile() {
  const p = await open(phone);
  const frame = p.frameLocator("iframe");
  assert.equal(
    await p.locator("iframe").count(),
    0,
    "a hidden phone preview should not load media",
  );
  assert.equal(
    await p.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((e) => /brand-(name|mark)-/.test(e.name)),
    ),
    false,
  );
  await p
    .locator(".brand img")
    .first()
    .evaluate((img) => img.decode());
  await tap(p, "Zoom in");
  await p.getByTitle("Reset zoom").tap();
  await tap(p, "Blocks");
  await p.locator(".tile.newPage").tap();
  await p.getByLabel("Page name", { exact: true }).fill("Team");
  await tap(p, "Create page");
  await p.locator(".block.Text > .bar").first().tap();
  await tap(p, "Edit");
  await p.locator("#field-text").fill("Our team");
  await tap(p, "View");
  await frame.getByRole("heading", { name: "Our team" }).waitFor();
  const menu = frame.locator("nav");
  await menu.evaluate((el) => (el.dataset.testRetained = "yes"));
  await tap(p, "Preview");
  await frame.locator("body:not(.editing)").waitFor();
  assert.equal(await menu.getAttribute("data-test-retained"), "yes");
  const viewport = await p.locator("iframe").evaluate((el) => el.clientWidth);
  assert.ok(
    Math.abs((await menu.evaluate(() => innerWidth)) - viewport) <= 1,
    "preview should fill the frame",
  );
  await frame.getByRole("link", { name: "Home" }).tap();
  await frame.locator("[data-id=title]").waitFor();
  await tap(p, "Close preview");
  await frame.getByRole("link", { name: "Team" }).tap();
  await frame.getByRole("heading", { name: "Our team" }).waitFor();
  await tap(p, "Build");
  assert.equal(
    await p.locator("iframe").count(),
    1,
    "keep the preview after first display",
  );
  await tap(p, "Blueprint");
  await p.locator(".match").waitFor();
  await tap(p, "styles.css");
  await p.locator(".match").waitFor();
  await tap(p, "Close code");
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    tap(p, "Export ZIP"),
  ]);
  const zip = await JSZip.loadAsync(await readFile(await file.path()));
  const exported = JSON.parse(await zip.file("webcraft.json").async("string"));
  assert.equal(exported.pages.length, 2);
  assert.match(await zip.file("src/App.jsx").async("string"), /Our team/);
  await p.reload();
  await tap(p, "View");
  await frame.getByRole("heading", { name: "Our team" }).waitFor();
  console.log(
    "Touch editing, zoom, full preview, multiple pages, Blueprint, ZIP and reload passed",
  );
  await tap(p, "Build");
  await tap(p, "Quests");
  const sizes = [
    [320, 568],
    [360, 640],
    [390, 450],
    [412, 915],
    [540, 360],
    [640, 320],
    [667, 375],
    [740, 360],
    [759, 385],
    [760, 360],
    [844, 390],
    [915, 412],
    [960, 540],
    [961, 540],
    [1024, 600],
    [1280, 720],
    [1440, 900],
  ];
  for (const [w, h] of sizes) {
    await resize(p, w, h);
    const problems = await p.evaluate(() => {
      const failures = [];
      const bounds = (s) => document.querySelector(s).getBoundingClientRect();
      const guide = bounds(".guide"),
        nav = bounds(".compactNav"),
        side = bounds("aside");
      if (guide.bottom > side.bottom + 1 || guide.top < side.top - 1)
        failures.push("clipped guide");
      if (nav.height && guide.bottom > nav.top)
        failures.push("navigation covered");
      for (const selector of [
        "header",
        "section>h2",
        ".compactNav",
        ".benchFooter",
        ".guide",
        ".panels",
        ".world h2",
      ]) {
        const e = document.querySelector(selector);
        if (e.clientWidth && e.scrollWidth > e.clientWidth + 1)
          failures.push(selector + " overflow");
      }
      if (
        document.documentElement.scrollHeight > innerHeight + 1 ||
        document.documentElement.scrollWidth > innerWidth + 1
      )
        failures.push("page overflow");
      return failures;
    });
    assert.deepEqual(problems, [], w + "x" + h + " " + problems);
  }
  await p.locator(".brand .wordmark").evaluate((e) => e.decode());
  await resize(p, 667, 320);
  await tap(p, "Close quests");
  await tap(p, "Build");
  for (const [w, h] of sizes) {
    await resize(p, w, h);
    const issues = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const zoom = box(".zoom"),
        canvas = box(".canvas"),
        tools = box("section>h2"),
        picker = box(".pages summary");
      const errors = [];
      if (
        zoom.bottom > canvas.top + 1 ||
        zoom.left < picker.right - 1 ||
        box(".blueprintToggle").right > tools.right + 1
      )
        errors.push("toolbar overlap");
      if (picker.width < 44 || canvas.height < 100)
        errors.push("workbench too small");
      return errors;
    });
    assert.deepEqual(issues, [], w + "x" + h + " " + issues);
  }
  console.log("Quest and workbench bounds passed at", sizes.length, "sizes");
  await p.close();
}
async function phoneWorkspace() {
  const p = await open(phone);
  const frame = p.frameLocator("iframe");
  const field = p.locator("#field-text");
  const category = (name) =>
    p.locator(".categories").getByRole("button", { name, exact: true }).tap();
  const insert = (name) =>
    p.locator(".phoneCatalog .tile").getByText(name, { exact: true }).tap();
  const checkBounds = async (...selectors) => {
    const clipped = await p.evaluate(
      (list) =>
        list.filter((s) => {
          const el = document.querySelector(s);
          const box = el.getBoundingClientRect();
          return (
            !box.width ||
            box.left < -1 ||
            box.right > innerWidth + 1 ||
            box.bottom > innerHeight + 1 ||
            el.scrollWidth > el.clientWidth + 1
          );
        }),
      selectors,
    );
    assert.deepEqual(clipped, []);
  };
  await tap(p, "Move down");
  assert.deepEqual((await saved(p)).nodes.intro.children, ["copy", "title"]);
  await tap(p, "Move up");
  assert.deepEqual((await saved(p)).nodes.intro.children, ["title", "copy"]);
  await p.locator(".actions summary").tap();
  await tap(p, "Duplicate block");
  assert.equal((await saved(p)).nodes.intro.children.length, 3);
  await tap(p, "Undo");
  await tap(p, "Blocks");
  assert.equal(await p.locator(".categories button").count(), 8);
  await category("Media");
  await p.locator(".phoneCatalog .tile.Media").first().waitFor();
  await category("Layout");
  await insert("Card");
  await tap(p, "Add block");
  await insert("Heading");
  await tap(p, "Edit");
  await field.fill("Design on the go");
  const heading = frame.getByRole("heading", { name: "Design on the go" });
  await heading.waitFor();
  assert.ok(
    await heading.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      return bounds.top >= -1 && bounds.bottom <= innerHeight + 1;
    }),
    "live properties should reveal the selected block",
  );
  await tap(p, "Expand properties");
  assert.ok(await p.locator(".world").isHidden());
  await tap(p, "Show live preview");
  await heading.waitFor();
  await tap(p, "Done");
  await p.locator(".canvas").waitFor();
  await tap(p, "View");
  await frame.locator("[data-id=title]").tap();
  await field.waitFor();
  assert.equal(await field.inputValue(), "A world of my own");
  await field.fill("Studio");
  await frame.getByText("Studio", { exact: true }).waitFor();
  await frame.locator("[data-id=copy]").tap();
  await p.waitForFunction(() =>
    document.querySelector("#field-text")?.value.startsWith("Welcome"),
  );
  for (const [w, h] of [
    [320, 568],
    [390, 412],
    [667, 320],
    [844, 390],
    [915, 412],
    [390, 844],
  ]) {
    await resize(p, w, h);
    await checkBounds("header", ".props h2", ".compactNav", ".props");
    const frameBox = await p.locator(".frame").boundingBox();
    const fields = await p.locator(".props").boundingBox();
    if (w < 540 && h <= 480) assert.equal(frameBox, null);
    else if (w < 540) assert.ok(frameBox.y + frameBox.height <= fields.y + 1);
    else assert.ok(frameBox.x + frameBox.width <= fields.x + 1);
  }
  await tap(p, "Done");
  await p.locator('.shell[data-pane="world"]').waitFor();
  await tap(p, "Build");
  await resize(p, 320, 568);
  await p.locator(".pages summary").tap();
  await tap(p, "Duplicate page");
  await p.getByLabel("Page name", { exact: true }).fill("Second page");
  await tap(p, "Duplicate");
  await p.locator(".pages summary").tap();
  await p.locator(".pageActions").waitFor();
  await checkBounds(".pageActions", ".pageList", ".pageMenu");
  await tap(p, "Rename page");
  await p.getByLabel("Page name", { exact: true }).fill("Team");
  await tap(p, "Rename");
  assert.equal((await saved(p)).pages[1].name, "Team");
  await p.locator(".pages summary").tap();
  await tap(p, "Delete page");
  await tap(p, "Delete");
  assert.equal((await saved(p)).pages.length, 1);
  await tap(p, "Undo");
  assert.equal((await saved(p)).pages[1].name, "Team");
  await p.close();
  console.log(
    "Phone inventory, add, reorder, preview editing, rotation, page actions and undo passed",
  );
}
async function mobileFields() {
  const p = await open(phone);
  await tap(p, "Blocks");
  await tap(p, "Outline");
  await p.locator('.line[data-node="title"]').tap();
  await tap(p, "Edit");
  assert.equal(await p.locator(".line").count(), 0);
  const size = p.locator("#field-size");
  await size.fill("");
  await size.pressSequentially("24");
  assert.equal(await size.inputValue(), "24");
  assert.equal((await saved(p)).nodes.title.props.size, 24);
  await size.fill("");
  await size.blur();
  assert.equal(await size.inputValue(), "24");
  const slider = p.locator('.range input[type="range"]').first();
  const box = await slider.boundingBox();
  assert.ok(box.height >= 40);
  await p.touchscreen.tap(box.x + box.width / 2, box.y + 10);
  assert.notEqual(await size.inputValue(), "24");
  const hex = p.locator(".colourField input").last();
  await hex.fill("#2266aa");
  await hex.blur();
  assert.equal((await saved(p)).nodes.title.props.color, "#2266aa");
  assert.equal(
    await p
      .locator(".colourField input[type=color], .colourField .swatch")
      .count(),
    1,
  );
  await tap(p, "Blocks");
  await p.locator('.line.picked[data-node="title"]').waitFor();
  await tap(p, "Inventory");
  await resize(p, 740, 190);
  await p.locator(".search").fill("Heading");
  const result = p.locator(".tile").getByText("Heading", { exact: true });
  const bounds = await result.boundingBox();
  const nav = await p.locator(".compactNav").boundingBox();
  assert.ok(
    bounds.y >= 0 && bounds.y + bounds.height <= nav.y,
    "search result visible with short keyboard viewport",
  );
  await result.tap();
  await resize(p, 390, 664);
  await p.locator(".pages summary").tap();
  await tap(p, "New page");
  const input = p.getByLabel("Page name", { exact: true });
  await input.fill("Notes");
  // Also cover keyboards that shrink only the visual viewport. Playwright's
  // full viewport resize on its own cannot reproduce that geometry.
  await p.evaluate(() => {
    Object.defineProperty(visualViewport, "height", {
      configurable: true,
      value: 290,
    });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  async function checkForm(height) {
    const [menu, field, action] = await Promise.all([
      p.locator(".pageMenu").boundingBox(),
      input.boundingBox(),
      button(p, "Create page").boundingBox(),
    ]);
    for (const el of [field, action]) {
      assert.ok(
        el.y >= menu.y &&
          el.y + el.height <= Math.min(height, menu.y + menu.height) + 1,
        "page form clipped at " + height + "px",
      );
    }
  }
  await checkForm(290);
  await p.evaluate(() => {
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await resize(p, 740, 190);
  await checkForm(190);
  await tap(p, "Create page");
  await resize(p, 390, 844);
  await p.locator(".pages summary").getByText("Notes").waitFor();
  await p.reload();
  await p.locator(".pages summary").getByText("Notes").waitFor();
  await p.close();
  console.log(
    "Number replacement, slider touch area, colour, outline, short search and keyboard page form passed",
  );
}
async function keyboard() {
  const p = await open({ viewport: { width: 1366, height: 768 } });
  const copy = p.locator("#slot-copy > .bar");
  await copy.press("Enter");
  await p.locator("#slot-copy.selected").waitFor();
  const count = await p.locator(".block").count();
  await p.locator(".tile").filter({ hasText: "Card" }).first().press("Enter");
  assert.equal(await p.locator(".block").count(), count + 1);
  await copy.press("Space");
  await p.locator(".ghost").waitFor();
  // The keyboard sensor registers its listener in the task after pickup.
  await p.evaluate(() => new Promise((done) => setTimeout(done, 0)));
  await p.keyboard.press("Escape");
  await p.locator(".ghost").waitFor({ state: "hidden" });
  const show = button(p, "Preview");
  await show.press("Enter");
  await p.locator("button[title='Close preview']:focus").waitFor();
  await p.keyboard.press("Escape");
  await p.locator("button[title='Preview']:focus").waitFor();
  await p.keyboard.press("Control+k");
  await p.locator(".search:focus").waitFor();
  await p.close();
  console.log(
    "Enter to select and add, keyboard drag, cancellation, focus restoration and search passed",
  );
}
async function failedStartup() {
  const page = await browser.newPage(phone);
  const app = "**/assets/editor-*.js";
  await page.route(app, (route) => route.abort());
  await page.goto(url, { timeout: 60000 });
  const reload = page.getByRole("link", { name: "Reload editor" });
  await reload.waitFor();
  await page.unroute(app);
  await reload.tap();
  await page.locator(".canvas").waitFor();
  await page.close();
  console.log("Opening screen and recovery from a failed main script passed");
}
async function failedDownload() {
  const p = await open({ viewport: { width: 1366, height: 768 } });
  const field = p.locator("#field-text");
  await field.fill("Before failure");
  await p.route("**/assets/Blueprint-*.js", (route) => route.abort());
  await button(p, "Blueprint").click();
  await p.locator('.blueprint[role="alert"]').waitFor();
  await button(p, "Close code").click();
  assert.equal(await field.inputValue(), "Before failure");
  await field.fill("Still editable");
  await p.unroute("**/assets/Blueprint-*.js");
  await p.reload();
  assert.equal(await field.inputValue(), "Still editable");
  await button(p, "Blueprint").click();
  await p.locator(".match").waitFor();
  await p.close();
  console.log(
    "Interrupted Blueprint download, continued editing and reconnect passed",
  );
}
try {
  // Continuous touch streams use Chromium's CDP. WebKit runs the tap flows.
  if (!useWebKit) await touchGestures();
  await mobile();
  await phoneWorkspace();
  await mobileFields();
  await keyboard();
  await failedStartup();
  await failedDownload();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
