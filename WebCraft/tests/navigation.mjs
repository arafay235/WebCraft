import { openProject } from "./projectPicker.mjs";
import { editorUrl } from "./editorUrl.mjs";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { serveExport } from "./exportFixture.mjs";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];
try {
  const editor = await browser.newPage({
    viewport: { width: 1366, height: 820 },
  });
  editor.setDefaultTimeout(15000);
  editor.setDefaultNavigationTimeout(60000);
  editor.on("pageerror", (e) => errors.push(e.message));
  editor.on("dialog", (d) => {
    errors.push(d.message());
    d.dismiss();
  });
  await editor.goto(
    editorUrl(process.env.EDITOR_URL || pathToFileURL("offline.html").href),
  );
  const frame = editor.frameLocator("iframe");
  const click = (name) =>
    editor.getByRole("button", { name, exact: true }).click();
  const picker = editor.locator(".pages summary");
  const switchTo = async (name) => {
    await picker.click();
    await editor.locator(".pageList").getByText(name, { exact: true }).click();
  };
  const pageName = editor.getByLabel("Page name", { exact: true });
  const target = editor.getByLabel("Destination", { exact: true });
  const nav = (scope) => scope.getByRole("navigation", { name: "Pages" });
  const link = (scope, name) => scope.getByRole("link", { name, exact: true });
  async function add(kind) {
    await editor.locator(".search").fill(kind);

    await editor
      .locator(".tile")
      .filter({
        has: editor.locator("strong", {
          hasText: new RegExp("^" + kind + "$"),
        }),
      })
      .click();
  }
  await frame.locator("[data-id=title]").waitFor();
  assert.equal(await nav(frame).count(), 0);
  await picker.click();
  await click("New page");
  await pageName.fill("About");
  await click("Create page");
  await frame.getByRole("heading", { name: "About" }).waitFor();
  await add("Button");
  await editor.locator("#field-text").fill("Go back");
  await target.selectOption("home");
  await frame.getByRole("button", { name: "Go back" }).click();
  await frame.locator("[data-id=title]").waitFor();
  await add("Link");
  await editor.locator("#field-text").fill("Read more");
  await target.selectOption("about");
  await link(frame, "Read more").click();
  await frame.getByRole("heading", { name: "About" }).waitFor();
  await picker.click();
  await click("Rename page");
  await pageName.fill("Our team");
  await click("Rename");
  await link(frame, "Our team").waitFor();
  await picker.click();
  await click("Set as home page");
  await editor.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("webcraft.starter.v1")).pages[0].id ===
      "about",
  );
  await switchTo("Home");
  await picker.click();
  await click("Set as home page");
  await click("Preview");
  await link(frame, "Our team").click();
  await frame.getByRole("heading", { name: "About" }).waitFor();
  await click("Close preview");
  await picker.click();
  await editor.getByLabel("Show navigation on site").uncheck();
  await nav(frame).waitFor({ state: "detached" });
  await picker.click();
  await frame.getByRole("button", { name: "Go back" }).click();
  await link(frame, "Read more").click();
  await frame.getByRole("heading", { name: "About" }).waitFor();
  await picker.click();
  await editor.getByLabel("Show navigation on site").check();
  await picker.click();
  await nav(frame).waitFor();
  await editor.reload();
  await frame.getByRole("heading", { name: "About" }).waitFor();
  const [download] = await Promise.all([
    editor.waitForEvent("download"),
    click("Export ZIP"),
  ]);
  const bytes = await readFile(await download.path());
  if (process.env.SAMPLE_ZIP) await writeFile(process.env.SAMPLE_ZIP, bytes);
  const zip = await JSZip.loadAsync(bytes);
  const out = await browser.newPage();
  out.setDefaultTimeout(15000);
  out.setDefaultNavigationTimeout(60000);
  out.on("pageerror", (e) => errors.push(e.message));
  await serveExport(out, zip);
  await out.getByText("A world of my own", { exact: true }).waitFor();
  await link(out, "Read more").click();
  await out.getByRole("heading", { name: "About" }).waitFor();
  assert.equal(new URL(out.url()).hash, "#/about");
  await out.reload();
  await out.getByRole("heading", { name: "About" }).waitFor();
  await out.getByRole("button", { name: "Go back" }).click();
  await link(out, "Read more").waitFor();
  await out.goBack();
  await out.getByRole("heading", { name: "About" }).waitFor();
  await out.goForward();
  await link(out, "Read more").waitFor();
  await link(out, "Our team").click();
  await out.getByRole("heading", { name: "About" }).waitFor();
  await out.goto("http://webcraft.test/#/unknown");
  await link(out, "Read more").waitFor();
  console.log(
    "Export passed links, buttons, navigation, direct reload, history and fallback",
  );
  await picker.click();
  await click("Delete page");
  await click("Delete");
  await nav(frame).waitFor({ state: "detached" });
  await click("Undo");
  await frame.getByRole("heading", { name: "About" }).waitFor();
  await click("Redo");
  await nav(frame).waitFor({ state: "detached" });
  await openProject(editor, {
    name: "site.zip",
    mimeType: "application/zip",
    buffer: bytes,
  });
  await link(frame, "Our team").waitFor();
  await editor.setViewportSize({ width: 320, height: 730 });
  await picker.click();
  const box = await editor.locator(".pageMenu").boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 320);
  await click("Duplicate page");
  await pageName.fill("Our long page name to check on mobile");
  await click("Duplicate");
  assert.equal(await editor.evaluate(() => document.body.scrollWidth), 320);
  await click("View");
  await link(frame, "Our long page name to check on mobile").waitFor();
  await link(frame, "Home").click();
  await link(frame, "Read more").waitFor();
  await click("Blocks");
  await add("Page");
  await pageName.waitFor();
  await editor.keyboard.press("Escape");
  for (let i = 0; i < 7; i++) {
    await picker.click();
    await click("New page");
    await pageName.fill("Extra section " + i);
    await click("Create page");
  }
  await click("View");
  const checkLongMenu = async (scope) => {
    await scope.getByRole("heading", { name: "Extra section 6" }).waitFor();
    assert.ok(
      await nav(scope).evaluate((menu) => {
        const active = menu
          .querySelector("[aria-current]")
          .getBoundingClientRect();
        const bounds = menu.getBoundingClientRect();
        return (
          bounds.height <= 121 &&
          menu.scrollHeight > menu.clientHeight &&
          active.top >= bounds.top - 1 &&
          active.bottom <= bounds.bottom + 1
        );
      }),
    );
  };
  await checkLongMenu(frame);
  const [large] = await Promise.all([
    editor.waitForEvent("download"),
    click("Export ZIP"),
  ]);
  const mobile = await browser.newPage({
    viewport: { width: 320, height: 730 },
  });
  mobile.setDefaultTimeout(15000);
  mobile.setDefaultNavigationTimeout(60000);
  mobile.on("pageerror", (e) => errors.push(e.message));
  await serveExport(
    mobile,
    await JSZip.loadAsync(await readFile(await large.path())),
  );
  await link(mobile, "Extra section 6").click();
  await checkLongMenu(mobile);
  await link(mobile, "Home").click();
  await link(mobile, "Read more").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Pages passed management, preview, autosave, re-import, undo and mobile checks",
  );
} finally {
  await browser.close();
}
