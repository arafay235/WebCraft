import { openProject } from "./projectPicker.mjs";
import { editorUrl } from "./editorUrl.mjs";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import JSZip from "jszip";
import { blocks } from "../src/blocks/blocks.js";
import { initial, change } from "../src/editor/model.js";
import { snapshot } from "../src/codegen/files.js";
import { serveExport } from "./exportFixture.mjs";

function example() {
  const p = initial();
  function add(kind, parent = p.root, props = {}, id = kind) {
    change(p, { type: "add", kind, id, parent });
    assert.ok(p.nodes[id], kind + " under " + parent);
    Object.assign(p.nodes[id].props, props);
  }
  p.name = "Studio & design";
  add("MakeVariable", p.root, { initial: 2 });
  add("Section");
  add("Heading", "Section", { level: 2, text: "Studio / 2026" });
  add("Grid", "Section");
  add("Card", "Grid");
  add("Paragraph", "Card", { text: 'Our work\n{design} <ideas> "detail"' });
  add("Column", "Grid");
  add("List", "Column", { items: "Print\nBranding\nIllustration" });
  add("Icon", "Column");
  add("Spacer");
  for (const style of [
    "Colour",
    "Font",
    "Spacing",
    "Size",
    "Border",
    "Shadow",
    "Hover",
  ])
    add(style, "title");
  add("Video");
  // No third party resources needed to run this test.
  add("EmbedMap", p.root, { src: "" });
  add("ShowVariable");
  add("Button", p.root, { text: "Add one" });
  add("WhenClicked", "Button");
  add("SetVariable", "WhenClicked");
  add("If", p.root, { threshold: 2 });
  add("Text", "If", { text: "Goal reached" }, "success");
  add("Repeat", p.root, { items: "Print\nWeb\nArt & design" });
  add("Text", "Repeat", { text: "{{item}} | {{item}}" }, "repeated");
  add("Link", p.root, { text: "View contact" });
  change(p, { type: "addPage", name: "Contact" });
  add("Button", p.root, { text: "Back to start", pageId: "home" }, "back");
  p.nodes.Link.props.pageId = "contact";
  change(p, { type: "switchPage", id: "home" });
  assert.deepEqual(
    new Set(Object.values(p.nodes).map((n) => n.type)),
    new Set(Object.keys(blocks)),
  );
  return p;
}

function measure(main) {
  const css = [
    "display",
    "padding",
    "margin",
    "gap",
    "color",
    "backgroundColor",
    "fontFamily",
    "fontWeight",
    "fontSize",
    "border",
    "borderRadius",
    "boxShadow",
    "textAlign",
    "gridTemplateColumns",
  ];
  return [main, ...main.querySelectorAll("*")].map((node) => {
    const style = getComputedStyle(node);
    return {
      tag: node.tagName,
      text: node.childElementCount ? null : node.textContent,
      href: node.getAttribute("href"),
      size: [node.offsetWidth, node.offsetHeight],
      style: Object.fromEntries(css.map((key) => [key, style[key]])),
    };
  });
}
async function compare(site, frame) {
  const actual = await site.locator("main").evaluate(measure);
  const expected = await frame.locator("main").evaluate(measure);
  assert.equal(actual.length, expected.length);
  for (const [index, node] of expected.entries())
    assert.deepEqual(actual[index], node);
  return actual.length;
}

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
console.log("Parity checks in", browser.version());
try {
  const errors = [];
  async function makePage() {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(15000);
    p.setDefaultNavigationTimeout(60000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (msg) => {
      if (msg.type() === "error")
        errors.push(
          msg.location().url.slice(0, 100) + " " + msg.text().slice(0, 240),
        );
    });
    return p;
  }
  const editor = await makePage();
  const frame = editor.frameLocator("iframe");
  const click = (name) =>
    editor.getByRole("button", { name, exact: true }).click();
  const exampleProject = example();
  await editor.goto(
    editorUrl(process.env.EDITOR_URL || pathToFileURL("offline.html").href),
  );
  await frame.locator("[data-id=title]").waitFor();
  const load = (buffer) =>
    openProject(editor, {
      name: "example.json",
      mimeType: "application/json",
      buffer: Buffer.from(buffer),
    });
  await load(snapshot(exampleProject));
  await frame
    .getByText("Art & design | Art & design", { exact: true })
    .waitFor();
  const [file] = await Promise.all([
    editor.waitForEvent("download"),
    click("Export ZIP"),
  ]);
  const bytes = await readFile(await file.path());
  if (process.env.PARITY_ZIP) await writeFile(process.env.PARITY_ZIP, bytes);
  const zip = await JSZip.loadAsync(bytes);
  assert.match(
    await zip.file("index.html").async("string"),
    /<link rel="icon" href="data:,">/,
  );
  const exported = await makePage();
  if (process.env.PARITY_URL) await exported.goto(process.env.PARITY_URL);
  else await serveExport(exported, zip);
  await exported.getByText("Print | Print", { exact: true }).waitFor();
  for (const [label, width] of [
    ["Desktop", 1280],
    ["Tablet", 768],
    ["Phone", 375],
  ]) {
    await click(label + " · " + width + " px");
    await editor.waitForFunction(
      (w) => document.querySelector("iframe").clientWidth === w,
      width,
    );
    const height = await editor
      .locator("iframe")
      .evaluate((el) => el.clientHeight);
    await exported.setViewportSize({ width, height });
    const count = await compare(exported, frame);
    console.log(
      width + "px, all 30 block types, " + count + " rendered elements match",
    );
  }
  for (const scope of [frame, exported]) {
    const title = scope.getByText("A world of my own", { exact: true });
    await title.hover();
    assert.equal(
      await title.evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(17, 94, 89)",
    );
    await scope.getByRole("button", { name: "Add one" }).click();
    await scope.getByText("Likes: 3").waitFor();
    await scope.getByText("Goal reached").waitFor();
  }
  await compare(exported, frame);
  for (const scope of [frame, exported]) {
    await scope.getByRole("link", { name: "View contact" }).click();
    await scope.getByRole("heading", { name: "Contact" }).waitFor();
    await scope.getByRole("button", { name: "Back to start" }).click();
    await scope.getByText("Likes: 2").waitFor();
    assert.equal(await scope.getByText("Goal reached").count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Hover, conditional content, counter reset, navigation and console passed",
  );
} finally {
  await browser.close();
}
