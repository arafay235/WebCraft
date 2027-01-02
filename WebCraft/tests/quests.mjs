import { openProject } from "./projectPicker.mjs";
import { editorUrl } from "./editorUrl.mjs";
import { chromium } from "playwright-core";
import { serveExport } from "./exportFixture.mjs";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 800 } });
  p.setDefaultTimeout(15000);
  p.setDefaultNavigationTimeout(60000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("dialog", (d) => {
    errors.push(d.message());
    d.dismiss();
  });
  await p.goto(
    editorUrl(process.env.EDITOR_URL || pathToFileURL("offline.html").href),
  );
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  // Begin without any example content.
  await click("Outline");
  await p.locator(".line.Media").first().click();
  await click("Delete block");
  await p.locator(".line.Layout").last().click();
  await click("Delete block");
  assert.equal(await p.locator(".line").count(), 1);
  await p.locator(".project .menu summary").click();
  await click("Day theme");
  await p.locator(".project .menu summary").click();
  await click("Enable sounds");
  await click("Quests");
  await p.locator(".guide input").uncheck();
  assert.equal(await p.locator(".tile.locked").count(), 0);
  await p.locator(".search").fill("Border");
  assert.equal(await p.locator(".tile.locked").count(), 1);
  async function add() {
    await p.locator(".guide button.on").click();
    await p.locator(".tile.goal").click();
  }
  await add();
  await add();
  await click("Edit block");
  await p.locator("#field-text").fill("Amina");
  await add();
  await click("Next quest →");
  await add();
  await click("Next quest →");
  await add();
  await click("Next quest →");
  await add();
  await add();
  await add();
  await p.locator("#field-text").fill("Like");
  await add();
  await add();
  await click("Finish");
  await click("Outline");
  await p.locator(".line.State").first().click();
  await p.locator("#field-variable").fill("score");
  await click("Preview");
  await p.frameLocator("iframe").getByText("Likes: 0").click();
  await p.keyboard.press("Escape");
  await p.locator(".world.full").waitFor({ state: "detached" });
  console.log("All four quests passed");
  const frame = p.frameLocator("iframe");
  async function counter(scope) {
    await scope.getByText("Likes: 0", { exact: true }).waitFor();
    for (let i = 1; i <= 3; i++) {
      await scope.getByRole("button", { name: "Like", exact: true }).click();
      await scope.getByText("Likes: " + i, { exact: true }).waitFor();
    }
  }
  await counter(frame);
  await click("Inventory");
  const tile = async (name) => {
    await p.locator(".search").fill(name);
    await p
      .locator(".tile strong")
      .filter({ hasText: new RegExp("^" + name + "$") })
      .click();
  };
  await tile("If");
  await tile("Text");
  await p.locator("#field-text").fill("Thanks!");
  await click("Outline");
  await p.locator(".line").first().click();
  await click("Inventory");
  await tile("Repeat");
  await tile("Text");
  await p.locator("#field-text").fill("Try {{item}}");
  await frame.getByText("Try Design").waitFor();
  assert.equal(await frame.getByText("Thanks!").count(), 0);
  await counter(frame);
  await frame.getByText("Thanks!").waitFor();
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("Export ZIP"),
  ]);
  const bytes = await readFile(await download.path());
  const zip = await JSZip.loadAsync(bytes);
  const source = await zip.file("src/App.jsx").async("string");
  assert.match(source, /useState/);
  const exported = await browser.newPage();
  exported.setDefaultTimeout(15000);
  exported.setDefaultNavigationTimeout(60000);
  await serveExport(exported, zip);
  await exported.getByText("Try Code").waitFor();
  await counter(exported);
  await exported.getByText("Thanks!").waitFor();
  console.log("Exported React counter, conditional and list passed");
  await click("Outline");
  await p.locator(".line").first().click();
  await click("Inventory");
  // Both projects start at Likes: 0. Wait for the ZIP to replace the saved
  // preview before clicking, so a click cannot go to the previous counter.
  await tile("Text");
  await p.locator("#field-text").fill("Local draft");
  const draft = frame.getByText("Local draft", { exact: true });
  await draft.waitFor();
  await p.reload();
  await draft.waitFor();
  await p.locator(".project .menu summary").click();
  await p.getByLabel("Night theme").waitFor();
  await click("Mute sounds");
  await openProject(p, {
    name: "counter.zip",
    mimeType: "application/zip",
    buffer: bytes,
  });
  await draft.waitFor({ state: "detached" });
  await counter(frame);
  console.log("Saved draft replaced and imported ZIP counter passed");
  for (const width of [1280, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    if (width < 760) await click("View");
    const result = await p.evaluate(() => [
      document.body.scrollWidth,
      document.querySelector("header").scrollWidth,
      document.querySelector(".frame").clientHeight,
    ]);
    console.log(width, result);
    assert.ok(result[0] <= width && result[1] <= width && result[2] > 140);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
