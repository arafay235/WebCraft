import { chromium, webkit } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { initial, key } from "../src/editor/model.js";

const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 5473, strictPort: true },
});
const url = server.resolvedUrls.local[0] + "editor.html";
const useWebKit = process.argv.includes("--webkit");
const browser = useWebKit
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
const errors = [];
async function check(width, height, phone = false) {
  const site = initial();
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: "reduce",
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(url).origin,
          localStorage: [{ name: key, value: JSON.stringify(site) }],
        },
      ],
    },
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(13000);
  await p.goto(url);
  const bar = (id) => p.locator("#slot-" + id + ">.bar");
  const button = (name) => p.getByRole("button", { name, exact: true });
  const saved = () =>
    p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  const idle = () =>
    p.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
  await bar("title").waitFor();
  await p.evaluate(() => document.fonts.ready);
  assert.equal(await bar("intro").locator("small").innerText(), "2 blocks");
  assert.equal(await bar("page").locator("small").innerText(), "2 blocks");
  const aligned = await p.locator(".inside .block").evaluateAll((blocks) =>
    blocks.every((block) => {
      const bar = block.querySelector(".bar"),
        glyph = bar.querySelector(".glyph").getBoundingClientRect();
      const center = glyph.x + glyph.width / 2;
      return [
        [bar, "::before"],
        [block, "::after"],
      ].every(([el, pseudo]) => {
        const style = getComputedStyle(el, pseudo);
        const left =
          el.getBoundingClientRect().left +
          el.clientLeft +
          parseFloat(style.left);
        return (
          Math.abs(
            left +
              new DOMMatrix(style.transform).m41 +
              parseFloat(style.width) / 2 -
              center,
          ) < 1
        );
      });
    }),
  );
  assert.equal(
    aligned,
    true,
    "Both connectors align with the block icon at " + width,
  );
  const canvas = await p.locator(".canvas").boundingBox();
  const geom = async (id) => bar(id).boundingBox();
  const loose = p.locator(".loose");
  assert.ok((await geom("title")).width < (await geom("copy")).width);
  assert.ok((await geom("intro")).width > (await geom("copy")).width);
  const cdp = phone ? await p.context().newCDPSession(p) : null;
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y }] : [],
    });
  const grab = async (id, dx = 36) => {
    const rect = await geom(id),
      x = rect.x + dx,
      y = rect.y + rect.height / 2;
    if (phone) await touch("touchStart", x, y);
    else {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + 7, y);
    }
    await p.locator(".ghost.held").waitFor();
    assert.equal(await p.locator(".ghost [id]").count(), 0);
    return { x, y };
  };
  async function move(x, y) {
    if (phone) await touch("touchMove", x, y);
    else await p.mouse.move(x, y, { steps: 5 });
    await idle();
  }
  async function release() {
    if (phone) await touch("touchEnd");
    else await p.mouse.up();
    await idle();
    assert.equal(await p.locator(".ghost,.valid,.invalid,.holding").count(), 0);
  }
  const before = await saved();
  const oldPage = await geom("page");
  const first = await grab("page");
  await move(first.x + 18, first.y + 24);
  await release();
  assert.ok(Math.abs((await geom("page")).x - oldPage.x - 18) < 3);
  await button("Tidy workbench").click();
  await idle();
  assert.ok(Math.abs((await geom("page")).y - oldPage.y) < 2);
  // On short, wide phones the free space is to the right of the starter stack.
  const placeX =
    height < 600
      ? oldPage.x + oldPage.width + 28
      : canvas.x + canvas.width * 0.23;
  const placeY = canvas.y + canvas.height - 98;
  await grab("title");
  await move(placeX, placeY);
  assert.ok(
    (await p.locator(".ghost.held").innerText()).includes("A world of my own"),
  );
  await release();
  assert.equal(await loose.count(), 1);
  const placed = await geom("title");
  assert.ok(Math.abs(placed.x - placeX + 36) < 4);
  assert.ok(Math.abs(placed.y + placed.height / 2 - placeY) < 4);
  assert.deepEqual(await saved(), before);
  await p.reload();
  await p.locator(".loose #slot-title").waitFor();
  await p.evaluate(() => document.fonts.ready);
  assert.ok(Math.abs((await geom("title")).x - placed.x) < 3);
  await p.locator(".returnBlock").click();
  await p.locator("#slot-intro #slot-title").waitFor();
  if (!phone) {
    await bar("title").click();
    await p.locator("#field-text").fill("Hi");
    const short = (await geom("title")).width;
    await p.locator("#field-text").fill("A much longer title on my page");
    await idle();
    assert.ok((await geom("title")).width > short + 50);
    await p.locator("#field-text").fill(site.nodes.title.props.text);
    await button("Zoom in").click();
    await idle();
    await grab("title");
    await move(placeX, placeY);
    await release();
    const zoomed = await geom("title");
    assert.ok(Math.abs(zoomed.x - placeX + 36) < 5);
    await p.locator(".pages summary").click();
    await button("New page").click();
    await p.getByLabel("Page name", { exact: true }).fill("Another page");
    await button("Create page").click();
    await bar("title").waitFor({ state: "detached" });
    assert.equal(await loose.count(), 0);
    await p.locator(".pages summary").click();
    await p
      .locator(".pageList button")
      .filter({ hasText: "Home" })
      .first()
      .click();
    await p.locator(".loose #slot-title").waitFor();
    await button("Tidy workbench").click();
    await p.locator('[title="Reset zoom"]').click();
    await idle();
  }
  // A misplaced block can snap into an actual insertion gap, with undo.
  await grab("title");
  await move(placeX, placeY);
  await release();
  await p.locator(".loose #slot-title").waitFor();
  const gap = await p.locator('[id="slot-page:0"]').boundingBox();
  await grab("title");
  await move(gap.x + 40, gap.y + gap.height / 2);
  await p.locator('[id="slot-page:0"].valid').waitFor();
  await release();
  assert.equal(await loose.count(), 0);
  assert.equal((await saved()).nodes.page.children[0], "title");
  await button("Undo").click();
  await p.locator("#slot-intro #slot-title").waitFor();
  assert.deepEqual(
    (await saved()).nodes.intro.children,
    site.nodes.intro.children,
  );
  if (!phone) {
    await grab("intro");
    await move(canvas.x + canvas.width - 115, placeY);
    await p.keyboard.press("Escape");
    await release();
    assert.equal(await loose.count(), 0);
    await grab("intro");
    await move(placeX, placeY);
    await release();
    assert.equal(await p.locator(".loose #slot-intro .block").count(), 2);
    await button("Tidy workbench").click();
    assert.equal(await p.locator("#slot-page #slot-intro .block").count(), 2);
    // A block from inventory can start on the free canvas and keep its page slot.
    await p.locator(".tile[data-source='+Card']").hover();
    await p.mouse.down();
    await move(placeX, placeY);
    await release();
    const card = p.locator(".loose .bar").first();
    await card.waitFor();
    assert.equal(await card.locator("strong").textContent(), "Card");
    const added = await saved();
    const id = added.nodes.page.children.at(-1);
    assert.equal(added.nodes[id].type, "Card");
    await button("Undo").click();
    assert.equal(await loose.count(), 0);
    await button("Redo").click();
    await card.waitFor();
    await button("Tidy workbench").click();
    assert.equal(await loose.count(), 0);
  }
  console.log(
    width,
    "content sizing, free positioning, returning, snapping and undo passed",
  );
  await p.close();
}
try {
  await check(1440, 900);
  if (!useWebKit) {
    await check(699, 589, true);
    await check(390, 844, true);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
