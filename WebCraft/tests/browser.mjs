import { openProject } from "./projectPicker.mjs";
import { editorUrl } from "./editorUrl.mjs";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const server = process.env.EDITOR_URL
  ? null
  : await preview({
      preview: { host: "127.0.0.1", port: 5290, strictPort: true },
    });
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const url of process.env.EDITOR_URL
    ? [editorUrl(process.env.EDITOR_URL)]
    : [
        editorUrl("http://127.0.0.1:5290"),
        pathToFileURL("offline.html").href,
      ]) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(15000);
    p.setDefaultNavigationTimeout(60000);
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    p.on("dialog", (d) => {
      if (d.type() === "prompt") return d.accept("My section");
      console.log(d.message());
      d.dismiss();
    });
    await p.goto(url);
    assert.ok(
      await p
        .locator(".brand img")
        .evaluateAll(
          (images) =>
            images.length === 2 && images.every((el) => el.naturalWidth > 0),
        ),
    );
    const frame = p.frameLocator("iframe");
    await frame.locator("[data-id=title]").waitFor();

    await p.locator("#slot-photo > .bar").hover();
    await frame.locator("[data-id=photo].linked").waitFor();
    await frame.locator("[data-id=copy]").hover();
    await p.locator("#slot-copy.linked").waitFor();
    await p.locator("#slot-title > .bar").dblclick();
    await p.locator("#field-text:focus").waitFor();
    if (process.env.EXPORTED) {
      const site = await browser.newPage();
      await site.goto(process.env.EXPORTED);
      await site.locator("main").waitFor();
      const sizes = await p.locator("iframe").boundingBox();
      await site.setViewportSize({
        width: Math.round(sizes.width),
        height: Math.round(sizes.height),
      });
      const measure = (el) =>
        [el, ...el.querySelectorAll("*")].map((n) => [
          n.tagName,
          n.textContent,
          n.offsetWidth,
          n.offsetHeight,
          getComputedStyle(n).color,
          getComputedStyle(n).fontSize,
        ]);
      assert.deepEqual(
        await site.locator("main").evaluate(measure),
        await frame.locator("main").evaluate(measure),
      );
      console.log("Export matches preview");
    }
    const tile = (k) => p.locator(".tile").filter({ hasText: k }).first();
    await tile("Card").hover();
    const target = await p.locator('[id="slot-intro:1"]').boundingBox();
    await p.mouse.down();
    await p.mouse.move(target.x + 40, target.y + 7, { steps: 25 });
    await p.waitForFunction(() =>
      document.querySelector("#hint")?.textContent.includes("Release"),
    );
    assert.match(await p.locator("#hint").innerText(), /Release/);
    await p.mouse.up();
    await p
      .locator(".selected strong")
      .filter({ hasText: "Card" })
      .first()
      .waitFor();
    assert.equal(
      await p.locator(".selected strong").first().innerText(),
      "Card",
    );
    await tile("Column").click();
    await p.locator(".search").fill("Heading");
    await tile("Heading").click();
    await p.locator("#field-text").fill("My test page");
    await frame.locator("h1").waitFor();
    await p.getByText("Blueprint", { exact: false }).first().click();
    await p.locator(".match").waitFor();
    assert.match(await p.locator(".match").innerText(), /heading-/);
    await p.locator("#field-text").fill("Edited test page");
    await p.waitForFunction(() =>
      document.querySelector(".code").textContent.includes("Edited test page"),
    );
    await p.locator(".search").fill("Border");
    await tile("Border").click();
    await p.locator("#field-thickness").fill("7");
    await frame.locator('h1[style*="7px"]').waitFor();
    assert.equal(
      await frame.locator("h1").evaluate((e) => e.style.borderWidth),
      "7px",
    );
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("Export ZIP").click(),
    ]);
    await p.getByLabel("Delete block").click();
    await openProject(p, {
      name: "demo.zip",
      mimeType: "application/zip",
      buffer: (await import("node:fs")).readFileSync(await file.path()),
    });
    await p.getByRole("button", { name: "Outline", exact: true }).click();
    await p.locator(".line.Style").waitFor();
    await p.reload();
    await frame.locator("h1").waitFor();
    assert.equal(await frame.locator("h1").innerText(), "Edited test page");

    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const title = frame.locator('[data-id="title"]');
    await title.dblclick();
    await p.keyboard.insertText("Inline change");
    await p.keyboard.press("Enter");
    await p.waitForFunction(
      () => document.querySelector("#field-text")?.value === "Inline change",
    );
    await title.dblclick();
    await p.keyboard.insertText("Never saved");
    await p.keyboard.press("Escape");
    assert.equal(await title.innerText(), "Inline change");
    await click("Outline");
    const introToggle = p
      .locator('.branch:has([data-node="intro"])')
      .getByLabel("Collapse Column");
    await introToggle.click();
    await frame.locator("[data-id=copy]").click();
    await introToggle.waitFor();
    await p.locator("#slot-intro > .bar").click();
    const count = await p.locator(".block").count();
    await click("Duplicate block");
    assert.equal(await p.locator(".block").count(), count * 2 - 2);
    await click("Undo");
    assert.ok(await p.locator("#slot-intro.selected").count());
    await click("Copy block");
    await p.locator("#slot-page > .bar").click();
    await click("Paste block");
    assert.equal(await p.locator(".block").count(), count * 2 - 2);
    await click("Save reusable block");
    await p.locator(".savedRow").waitFor();
    await p.reload();
    await click("Saved");
    await p.locator("#slot-page > .bar").click();
    await p.getByTitle("Insert My section").click();
    assert.equal(await p.locator(".block").count(), count * 3 - 4);
    for (const [name, width] of [
      ["Tablet", 768],
      ["Phone", 375],
      ["Desktop", 1280],
    ]) {
      await click(name + " · " + width + " px");
      await p.waitForFunction(
        (w) => document.querySelector("iframe").clientWidth === w,
        width,
      );
    }
    await click("Fit to panel");
    await p.keyboard.press("Control+k");
    // The editor focuses search on the frame after opening Inventory.
    await p.locator(".search:focus").waitFor({ timeout: 3000 });

    await click("Focus mode");
    assert.equal(await p.locator("aside").isVisible(), false);
    assert.equal(await p.locator("article").isVisible(), false);
    await p.keyboard.press("Escape");
    await p.locator("aside").waitFor();
    await click("Tinker panel");
    assert.equal(await p.locator(".inputs").isVisible(), false);
    await click("Tinker panel");
    await p.locator(".inputs").waitFor();
    await p.locator(".search").fill("");
    await p.locator(".category").filter({ hasText: "Media" }).click();
    await p.locator(".tile.Media").first().waitFor();
    assert.equal(await p.locator(".category[aria-expanded=true]").count(), 1);
    await p.setViewportSize({ width: 800, height: 850 });
    if (await p.locator("aside").isHidden()) await click("Toggle sidebar");
    await p.locator("aside").waitFor();
    await click("Toggle sidebar");
    await p.locator("article").waitFor();
    for (const width of [390, 320]) {
      await p.setViewportSize({ width, height: 780 });
      await click("Build");
      await p.locator("#slot-title > .bar").click();
      await click("Edit");
      assert.equal(
        await p.locator("#field-text").inputValue(),
        "Inline change",
      );
      await p.locator(".dimensions summary").click();
      await click("Align center");
      await p.locator(".dimensions summary").click();
      await click("View");
      await frame.locator("[data-id=title]").waitFor();
      await click("Blocks");
      await p.locator(".search").fill("Spacer");
      await p.locator(".tile strong").filter({ hasText: "Spacer" }).click();
      await p.locator(".canvas").waitFor();
      await click("Undo");
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
    assert.deepEqual(errors, []);
    console.log("Passed", url);
    await p.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
