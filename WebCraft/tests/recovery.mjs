import { chooseProject } from "./projectPicker.mjs";
import { editorUrl } from "./editorUrl.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { key } from "../src/editor/model.js";
import { parseProject, snapshot } from "../src/codegen/files.js";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
const errors = [];
try {
  const url = editorUrl(
    process.env.EDITOR_URL || pathToFileURL("offline.html").href,
  );
  const open = async (options = {}, init) => {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(60000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error")
        errors.push(
          msg.location().url.slice(0, 100) + " " + msg.text().slice(0, 220),
        );
    });
    if (init) await page.addInitScript(init);
    await page.goto(url);
    await page.locator(".shell").waitFor();
    if (await page.locator(".compactNav").isVisible()) {
      await page.locator("#slot-title > .bar").waitFor();
    } else {
      await page.frameLocator("iframe").locator("[data-id=title]").waitFor();
    }
    return page;
  };
  const jsonDownload = async (p) => {
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      p.keyboard.press("Control+s"),
    ]);
    return parseProject(JSON.parse(await readFile(await file.path(), "utf8")));
  };
  const p = await open({ viewport: { width: 1366, height: 820 } });
  const button = (name) => p.getByRole("button", { name, exact: true });
  const frame = p.frameLocator("iframe");
  const field = p.locator("#field-text");
  const value = "Résumé | سيرة ذاتية | 旅";
  await field.fill(value);
  await frame.getByText(value, { exact: true }).waitFor();
  await field.press("Delete");
  await p.locator("#slot-title>.bar").click();
  const before = await jsonDownload(p);
  assert.equal(before.nodes.title.props.text, value);
  const original = await p.evaluate((k) => localStorage.getItem(k), key);
  for (const [name, data] of [
    ["broken.json", "{"],
    ["empty.zip", "bad"],
    ["invalid.json", JSON.stringify({ version: 999 })],
  ]) {
    await chooseProject(p, {
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(data),
    });
    await p.locator(".projectDialog [role=alert]").waitFor();
    assert.equal(await button("Open project").count(), 0);
    await button("Cancel").click();
    await button("Export ZIP").waitFor();
    assert.equal(
      await p.evaluate((k) => localStorage.getItem(k), key),
      original,
    );
    assert.equal(await field.inputValue(), value);
  }
  const other = {
    name: "next.webcraft.json",
    mimeType: "application/json",
    buffer: Buffer.from(snapshot({ ...before, name: "Another site" })),
  };
  await chooseProject(p, other);
  await button("Open project").waitFor();
  await p.keyboard.press("Delete");
  await p.keyboard.press("Escape");
  await p.locator(".projectDialog").waitFor({ state: "detached" });
  assert.equal(await p.evaluate((k) => localStorage.getItem(k), key), original);
  await chooseProject(p, other);
  await p.locator(".fileSummary").getByText("Another site").waitFor();
  const [backup] = await Promise.all([
    p.waitForEvent("download"),
    button("Download current project").click(),
  ]);
  assert.deepEqual(
    parseProject(JSON.parse(await readFile(await backup.path(), "utf8"))),
    before,
  );
  await button("Open project").click();
  assert.equal(await p.locator("#name").inputValue(), "Another site");
  await button("Undo").click();
  assert.deepEqual(await jsonDownload(p), before);
  await p.locator("#slot-title>.bar").click();
  console.log(
    "Cancelling a valid import, downloading the previous draft and undoing a replacement passed",
  );
  await p.keyboard.press("Control+d");
  assert.equal(await p.locator(".block").count(), 6);
  await p.keyboard.press("Control+z");
  assert.equal(await p.locator(".block").count(), 5);
  await p.keyboard.press("Control+y");
  assert.equal(await p.locator(".block").count(), 6);
  await p.keyboard.press("Delete");
  assert.equal(await p.locator(".block").count(), 5);
  await p.locator("#slot-title>.bar").click();
  await p.keyboard.press("Control+c");
  await p.locator("#slot-page>.bar").click();
  await p.keyboard.press("Control+v");
  assert.equal(await p.locator(".block").count(), 6);
  await p.keyboard.press("Control+z");
  await p.locator(".pages summary").focus();
  await p.keyboard.press("Enter");
  await button("New page").click();
  const input = p.getByRole("textbox", { name: "Page name" });
  await input.fill(" HOME ");
  assert.ok(await button("Create page").isDisabled());
  await p.getByRole("alert").waitFor();
  await input.fill("   ");
  assert.ok(await button("Create page").isDisabled());
  await input.fill("Projects");
  await input.press("Enter");
  await frame.getByRole("heading", { name: "Projects" }).waitFor();
  await p.reload();
  await frame.getByRole("heading", { name: "Projects" }).waitFor();
  const savedTitle = await p.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)).nodes.title?.props.text,
    key,
  );
  assert.equal(savedTitle, value);
  await frame.getByRole("link", { name: "Home" }).click();
  await p
    .locator(".pages summary")
    .getByText("Home", { exact: true })
    .waitFor();
  const restored = frame.locator("[data-id=title]");
  await restored.waitFor();
  assert.equal(await restored.textContent(), value);
  await p.locator(".pages summary").click();
  await p.keyboard.press("Escape");
  assert.ok(
    await p
      .locator(".pages summary")
      .evaluate((el) => el === document.activeElement),
  );
  console.log(
    "JSON download, failed imports, shortcuts, keyboard page form, duplicate names and reload passed",
  );
  await p.close();

  const noStorage = await open({}, () => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await noStorage.locator("#field-text").fill("Rescue");
  await noStorage.locator(".saved.error").waitFor();
  assert.equal(
    (await jsonDownload(noStorage)).nodes.title.props.text,
    "Rescue",
  );
  await noStorage.locator(".brand").click();
  await noStorage.locator(".fileWarning").waitFor();
  const [rescue] = await Promise.all([
    noStorage.waitForEvent("download"),
    noStorage.getByRole("button", { name: "Download & go home" }).click(),
  ]);
  await noStorage.locator(".hero").waitFor();
  const restoredDraft = parseProject(
    JSON.parse(await readFile(await rescue.path(), "utf8")),
  );
  assert.equal(restoredDraft.nodes.title.props.text, "Rescue");
  await noStorage.close();
  console.log(
    "Unavailable storage shows Unsaved and still downloads the edited project",
  );

  const phone = await open({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 640 },
    reducedMotion: "reduce",
  });
  const tap = (name) => phone.getByRole("button", { name, exact: true }).tap();
  await tap("Blocks");
  await phone.locator(".tile.newPage").tap();
  await phone
    .getByLabel("Page name", { exact: true })
    .fill("A long page name with enough words to test a phone");
  await tap("Create page");
  await tap("View");
  const preview = phone.frameLocator("iframe");
  await preview.getByRole("link", { name: "Home" }).tap();
  await preview.locator("[data-id=title]").waitFor();
  await tap("Build");
  await phone.locator(".pages summary").tap();
  for (const [width, height] of [
    [320, 640],
    [360, 740],
    [390, 844],
    [412, 915],
    [640, 320],
    [740, 360],
    [768, 1024],
    [820, 1180],
    [1024, 768],
    [1280, 720],
    [1440, 900],
  ]) {
    await phone.setViewportSize({ width, height });
    await phone.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    const data = await phone.evaluate(() => {
      const box = document.querySelector(".pageMenu").getBoundingClientRect();
      const header = document.querySelector("header");
      return {
        left: box.left,
        right: box.right,
        bottom: box.bottom,
        header: header.scrollWidth,
        body: document.documentElement.scrollWidth,
      };
    });
    assert.ok(
      data.left >= 0 &&
        data.right <= width + 1 &&
        data.bottom <= height + 1 &&
        data.header <= width &&
        data.body <= width,
      JSON.stringify({ width, height, ...data }),
    );
  }
  console.log(
    "Touch editing, preview navigation, reduced motion and 11 viewport sizes passed",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
