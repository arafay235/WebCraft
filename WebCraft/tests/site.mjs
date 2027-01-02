import { chromium, webkit, devices } from "playwright-core";
import { preview, createServer } from "vite";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { blocks } from "../src/blocks/blocks.js";
import { blockName } from "../src/editor/fields.js";
import { initial, key } from "../src/editor/model.js";

const useWebKit = process.argv.includes("--webkit");
const server = process.env.SITE_DEV
  ? await (
      await createServer({
        server: {
          host: "127.0.0.1",
          port: 5492,
          strictPort: true,
          open: false,
        },
      })
    ).listen()
  : await preview({
      preview: { host: "127.0.0.1", port: 5492, strictPort: true },
    });
const web = server.resolvedUrls.local[0];
const browser = useWebKit
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
const errors = [];
async function test(width, offline = false) {
  const base = offline ? pathToFileURL("index.html").href : web;
  const mobile = width < 780;
  const draft = initial();
  draft.nodes.title.props.text = "A project worth keeping";
  const saved = JSON.stringify(draft);
  const page = await browser.newPage({
    ...(mobile ? devices[useWebKit ? "iPhone 13" : "Pixel 7"] : {}),
    viewport: { width, height: mobile ? 844 : 900 },
    reducedMotion: "reduce",
    ...(offline
      ? {}
      : {
          storageState: {
            cookies: [],
            origins: [
              {
                origin: new URL(base).origin,
                localStorage: [{ name: key, value: saved }],
              },
            ],
          },
        }),
  });
  page.setDefaultTimeout(22000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url() + " " + r.status());
  });
  const open = async (path) =>
    page.goto(new URL(path, base).href, { timeout: 60000 });
  async function bounds() {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "No horizontal scrolling at " + width,
    );
  }
  const use = async (el) => (mobile ? el.tap() : el.click());
  const checkTheme = async (theme) =>
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
  await open("index.html");
  await page.waitForFunction(
    () => document.querySelector("#demo-image").naturalWidth > 0,
  );
  await page.locator(".title img").evaluate((el) => el.decode());
  await bounds();
  await checkTheme("night");
  await use(page.locator("#theme"));
  await checkTheme("day");
  await page.reload();
  await page.waitForFunction(() =>
    document.getElementById("theme").title.includes("dark"),
  );
  await checkTheme("day");
  await use(page.locator("#theme"));
  await checkTheme("night");
  assert.equal(await page.locator("iframe").count(), 0);
  assert.equal(
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((e) => e.name.includes("/editor-")),
    ),
    false,
  );
  const destinations = await page
    .locator("a[href]")
    .evaluateAll((links) => links.map((a) => a.href));

  for (const link of ["heading", "image", "colour", "button"]) {
    const tile = page.locator(".piece." + link);
    assert.ok(await tile.isVisible());
    assert.equal(await tile.getAttribute("href"), "./guide.html#block-" + link);
  }
  const show = async (id) => {
    await use(page.locator('.links [href="#' + id + '"]'));
    await page.locator("#" + id + "[open]").waitFor();
    await bounds();
    assert.ok(
      await page.getByRole("button", { name: "Back to home" }).isVisible(),
    );
    assert.ok(
      await page
        .locator("#" + id + " .sheet")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  };
  await show("how");
  await use(page.locator("#play"));
  await page.waitForFunction(
    () => document.querySelectorAll("[data-block]:checked").length === 4,
  );
  for (const layout of ["quiet", "banner", "card"]) {
    await use(page.locator('.layouts input[value="' + layout + '"]'));
    assert.equal(
      await page.locator(".sample").getAttribute("data-layout"),
      layout,
    );
  }
  await use(page.locator('[data-block="image"]'));
  assert.ok(await page.locator("#demo-image").isHidden());

  await page.locator("#headline").fill("My own mountain");
  await use(page.getByLabel("Purple"));
  assert.equal(
    await page.locator("#demo-heading").textContent(),
    "My own mountain",
  );
  await use(page.locator("#demo-button"));
  assert.match(await page.locator("#demo-button").innerText(), /1/);
  await use(page.locator("#jsx"));
  const code = await page.locator("#code").innerText();
  assert.match(code, /My own mountain/);
  assert.doesNotMatch(code, /<img/);
  await bounds();
  await use(page.getByRole("button", { name: "Reset demo" }));
  assert.equal(
    await page.locator("#demo-heading").innerText(),
    "Paper & Pixel",
  );

  await use(page.locator("#how .close"));
  await page.locator("#how").waitFor({ state: "hidden" });
  await show("features");
  assert.equal(await page.locator("#features .grid a").count(), 6);
  await page.keyboard.press("Escape");
  await page.locator("#features").waitFor({ state: "hidden" });
  await show("faq");
  await use(page.locator("summary").first());
  assert.ok(await page.locator("details[open]").count());

  await page.goBack();
  await page.locator("#faq").waitFor({ state: "hidden" });
  await use(page.locator(".piece.image"));
  await page.locator("#block-image").waitFor();
  await page.locator("#start progress").waitFor({ state: "attached" });
  assert.ok(page.url().endsWith("guide.html#block-image"));
  await bounds();
  const info = await page.evaluate(() => ({
    ids: [...document.querySelectorAll("[id]")].map((x) => x.id),
    blocks: [...document.querySelectorAll(".reference dt")].map((x) =>
      x.textContent.trim(),
    ),
    links: [...document.links].map((x) => x.href),
  }));
  assert.equal(new Set(info.ids).size, info.ids.length);
  assert.deepEqual(
    info.blocks.sort(),
    Object.keys(blocks).map(blockName).sort(),
  );
  for (const href of [...destinations, ...info.links]) {
    const u = new URL(href);
    if (u.pathname.endsWith("/guide.html") && u.hash)
      assert.ok(info.ids.includes(u.hash.slice(1)), u.href);
  }

  if (mobile) {
    await page.locator("#menu").focus();
    await page.keyboard.press("Enter");
    assert.ok(await page.locator("#nav a:focus").count());
    await page.keyboard.press("ArrowDown");
    assert.equal(
      await page.locator("#nav a:focus").getAttribute("href"),
      "./index.html#features",
    );
    await page.keyboard.press("Tab");
    assert.equal(
      await page.locator("#nav a:focus").getAttribute("href"),
      "./guide.html",
    );
    await page.keyboard.press("Escape");
    assert.ok(await page.locator("#menu:focus").count());
  }
  const mismatches = await page.evaluate(() => {
    const input = document.getElementById("find");
    return Array.from(document.querySelectorAll(".reference dt")).flatMap(
      (dt) => {
        input.value = dt.textContent.trim();
        input.dispatchEvent(new Event("input"));
        const match = document.querySelector("#results a")?.hash;
        return match === "#" + dt.id ? [] : [[dt.textContent, match]];
      },
    );
  });
  assert.deepEqual(mismatches, []);
  const search = page.locator("#find");
  await search.fill("no such topic 999");
  await page.getByText(/No matches/).waitFor();
  await search.fill("Set Variable");
  assert.equal(
    await page.locator("#results a").first().getAttribute("href"),
    "#block-set-variable",
  );
  await use(page.locator('#results a[href="#block-set-variable"]'));
  await page.waitForURL("**/guide.html#block-set-variable");
  await page.waitForFunction(
    () =>
      document.querySelector("#block-set-variable").getBoundingClientRect()
        .top > 100,
  );
  if (mobile) await use(page.locator(".chapters"));
  await use(page.locator('#toc [href="#export"]'));
  await page.waitForURL("**/guide.html#export");
  await bounds();
  if (!offline)
    assert.equal(
      await page.evaluate((k) => localStorage.getItem(k), key),
      saved,
    );
  await use(page.locator(".top .ink"));
  await page.locator(".canvas").waitFor();
  assert.ok(page.url().endsWith(offline ? "/offline.html" : "/editor.html"));
  if (!offline)
    assert.match(
      await page.locator("#slot-title").textContent(),
      /A project worth keeping/,
    );
  await use(page.locator(".project summary"));
  const guidePage = page.context().waitForEvent("page");
  await use(page.getByRole("button", { name: "User guide", exact: true }));
  const guide = await guidePage;
  await guide.locator("#toc").waitFor({ state: "attached" });
  assert.ok(guide.url().endsWith("/guide.html"));
  if (!offline) {
    await guide.locator("#start progress").waitFor({ state: "attached" });
    await use(guide.locator("#theme"));
    await page.locator('html[data-theme="day"]').waitFor();
    await use(guide.locator("#theme"));
    await page.locator('html[data-theme="night"]').waitFor();
  }
  await guide.close();
  await use(page.locator(".brand"));
  await page.getByRole("dialog", { name: "Save before going home?" }).waitFor();
  await use(page.getByRole("button", { name: "Cancel", exact: true }));
  await page.locator(".brand").waitFor();
  await use(page.locator(".brand"));
  await use(page.getByRole("button", { name: "Go home without downloading" }));

  await page.locator(".hero").waitFor();
  await open("index.html#how");
  await page.locator("#how[open]").waitFor();
  await use(page.locator("#how .close"));
  await page.locator("#how").waitFor({ state: "hidden" });
  await use(page.locator(".handbook"));
  await page.locator("#find").waitFor();
  const tasks = page.locator("#start .steps input");
  await tasks.first().waitFor();
  assert.equal(await tasks.count(), 5);
  await use(tasks.first());
  await page.reload();
  await tasks.first().waitFor();
  assert.equal(await tasks.first().isChecked(), true);
  assert.equal(await page.locator("progress").evaluate((el) => el.value), 1);
  if (!offline) await use(page.locator("#theme"));
  await use(page.locator(".top .wordmark"));
  if (!offline) await checkTheme("day");
  await use(page.locator(".start"));
  await page.locator(".canvas").waitFor();
  assert.ok(page.url().endsWith(offline ? "/offline.html" : "/editor.html"));
  if (!offline) await checkTheme("day");
  await use(page.locator(".project summary"));
  await use(page.getByRole("button", { name: "Back to home", exact: true }));
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    use(page.getByRole("button", { name: "Download & go home" })),
  ]);
  assert.match(file.suggestedFilename(), /\.webcraft\.json$/);
  assert.equal(await file.failure(), null);
  await page.locator(".hero").waitFor();
  await use(page.getByRole("link", { name: "Import project" }));
  await page.getByRole("dialog", { name: "Import project" }).waitFor();
  await bounds();
  await page.locator("#file").setInputFiles({
    name: file.suggestedFilename(),
    mimeType: "application/json",
    buffer: await readFile(await file.path()),
  });
  await page.getByText(/Compatible .* WebCraft v2/).waitFor();
  await bounds();
  await use(page.getByRole("button", { name: "Open project", exact: true }));
  await page.locator(".brand").waitFor();
  await page.close();
  console.log(
    width,
    offline ? "from disk" : "from server",
    "demo, 30 blocks, guide search, contents, links, saved draft and round trip passed",
  );
}
try {
  await test(1440);
  await test(390);
  if (!useWebKit) await test(1280, true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
