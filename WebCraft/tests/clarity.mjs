import { openProject } from "./projectPicker.mjs";
import { editorUrl } from "./editorUrl.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { initial, change, key } from "../src/editor/model.js";
import { blocks } from "../src/blocks/blocks.js";
import { snapshot } from "../src/codegen/files.js";
import { blockName, fieldLabel, showField } from "../src/editor/fields.js";
import { blockHelp } from "../src/editor/learn.js";

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
const url = editorUrl(
  process.env.EDITOR_URL || pathToFileURL("offline.html").href,
);
const errors = [];
const makeContext = async () => {
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 840 },
  });
  ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  ctx.setDefaultTimeout(15000);
  ctx.setDefaultNavigationTimeout(60000);
  return ctx;
};
const open = async (ctx) => {
  const page = await ctx.newPage();
  await page.goto(url);
  await page.locator("#field-text").waitFor();
  return page;
};
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
try {
  const ctx = await makeContext();
  const first = await open(ctx),
    second = await open(ctx);
  await first.locator("#field-text").fill("Tab one edit");
  await second.locator(".saved.error").waitFor();
  await second.locator("#name").fill("Other tab");
  const disk = () =>
    first.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  assert.equal((await disk()).nodes.title.props.text, "Tab one edit");
  await second.locator(".saved.error").click();
  await second
    .getByText("Another tab changed the saved project. Autosave paused.", {
      exact: true,
    })
    .last()
    .waitFor();
  second.once("dialog", (d) => d.dismiss());
  await click(second, "Save this version");
  assert.equal((await disk()).name, "My first site");
  await second.locator(".saved.error").click();
  await click(second, "Open saved version");
  await second
    .frameLocator("iframe")
    .getByText("Tab one edit", { exact: true })
    .waitFor();
  await second.locator(".saved:not(.error)").waitFor();
  await second.locator("#name").fill("Changed in tab two");
  await first.locator(".saved.error").waitFor();
  await first.locator("#name").fill("My chosen title");
  await first.locator(".saved.error").click();
  first.once("dialog", (d) => d.accept());
  await click(first, "Save this version");
  assert.equal((await disk()).name, "My chosen title");
  console.log(
    "Two tabs preserved newer edits, cancelled replacement, opened saved version and confirmed replacement",
  );
  await ctx.close();

  const rescue = await makeContext();
  await rescue.addInitScript(
    ({ key, url }) => {
      if (window === window.top && location.href === url)
        localStorage.setItem(key, "{damaged");
    },
    { key, url },
  );
  const damaged = await open(rescue);
  await damaged.setViewportSize({ width: 320, height: 660 });
  await click(damaged, "Build");
  await damaged.locator("#name").fill("Recovery");
  await damaged.locator(".saved.error").click();
  const recoveryMenu = await damaged
    .locator(".project .menuItems")
    .boundingBox();
  assert.ok(recoveryMenu.x >= 0 && recoveryMenu.x + recoveryMenu.width <= 320);
  const [file] = await Promise.all([
    damaged.waitForEvent("download"),
    click(damaged, "Download original save"),
  ]);
  assert.equal(await readFile(await file.path(), "utf8"), "{damaged");
  assert.equal(
    await damaged.evaluate((k) => localStorage.getItem(k), key),
    "{damaged",
  );
  assert.ok(
    await damaged.evaluate(
      () => document.querySelector("header").scrollWidth <= innerWidth,
    ),
  );
  await rescue.close();
  console.log(
    "An unreadable save stayed intact and could be downloaded on a narrow screen",
  );

  const site = initial();
  function add(kind, parent = site.root, id = kind) {
    change(site, { type: "add", kind, parent, id });
    return site.nodes[id];
  }
  for (const [kind, def] of Object.entries(blocks)) {
    if (kind === "Page") continue;
    const parent =
      kind === "WhenClicked"
        ? "Button"
        : kind === "SetVariable"
          ? "WhenClicked"
          : def.category === "Style"
            ? "title"
            : site.root;
    const node = add(kind, parent);
    if (kind === "EmbedMap") node.props.src = "";
  }
  const condition = site.nodes.If;
  const order = site.nodes[site.root].children;
  order.splice(order.indexOf(condition.id), 1);
  order.splice(order.indexOf("Button"), 0, condition.id);
  add("Button", condition.id, "extra").props.text = "Now visible";
  change(site, { type: "addPage", name: "Second" });
  change(site, { type: "switchPage", id: "home" });
  const editor = await open(await makeContext());
  await openProject(editor, {
    name: "demo.json",
    mimeType: "application/json",
    buffer: Buffer.from(snapshot(site)),
  });
  await editor.locator("#slot-Repeat").waitFor();
  await click(editor, "Outline");
  let checks = 0;
  for (const kind of Object.keys(blocks)) {
    const id = kind === "Page" ? site.root : kind;
    const node = site.nodes[id],
      name = blockName(node);
    const line = editor.locator('.line[data-node="' + id + '"]');
    await line.click();
    assert.ok((await line.innerText()).startsWith(name + " · "), kind);
    assert.equal(
      await editor.locator(".selected>.bar strong").textContent(),
      name,
    );
    assert.equal(
      await editor.locator(".trail button").last().textContent(),
      name,
    );
    assert.equal(await editor.locator(".props .tag").textContent(), name);
    assert.equal(
      await editor.locator(".concept summary").textContent(),
      "Learn about " + name,
    );
    assert.equal(
      await editor.locator(".concept a").getAttribute("href"),
      blockHelp(node).url,
    );
    const dimensions = editor.locator(".dimensions");
    if (await dimensions.count()) {
      await dimensions.locator("summary").click();
      await dimensions.locator(".field").first().waitFor();
    }
    const shown = await editor
      .locator(".inputs .field")
      .evaluateAll((fields) =>
        Object.fromEntries(
          fields.map((f) => [
            [...f.classList].find((s) => s.startsWith("field-")).slice(6),
            f.querySelector("label,span")?.textContent,
          ]),
        ),
      );
    const expected = Object.fromEntries(
      Object.keys(node.props)
        .filter((k) => showField(node, k, 2))
        .map((k) => [k, fieldLabel(node, k)]),
    );
    assert.deepEqual(shown, expected);
    checks += Object.keys(shown).length;
  }
  console.log(
    Object.keys(blocks).length +
      " blocks matched across Outline, Workbench, path, Tinker and help, " +
      checks +
      " field labels checked",
  );
  const frame = editor.frameLocator("iframe");
  const trigger = frame.getByRole("button", { name: "Get started" });
  await trigger.click();
  await frame.getByRole("button", { name: "Now visible" }).waitFor();
  assert.ok(await trigger.evaluate((e) => e === document.activeElement));
  await editor.locator("#name").fill("Metadata edit");
  await editor.locator(".pages summary").click();
  await editor.getByLabel("Show navigation on site").uncheck();
  await frame.getByRole("navigation").waitFor({ state: "detached" });
  await frame.getByText("Likes: 1").waitFor();
  await editor.keyboard.press("Escape");
  await editor.locator('.line[data-node="SetVariable"]').click();
  await editor.locator("#field-operation").selectOption("toggle");
  assert.equal(await editor.locator("#field-amount").count(), 0);
  await editor.locator("#field-operation").selectOption("set");
  await editor.getByLabel("New value", { exact: true }).waitFor();
  await editor.locator('.line[data-node="Row"]').click();
  await editor.locator("#field-direction").selectOption("column");
  assert.equal(await editor.locator(".props .tag").textContent(), "Column");
  await editor.locator('.line[data-node="Link"]').click();
  const href = editor.getByLabel("Link URL", { exact: true });
  await href.fill("example.com");
  await editor.locator("#field-href-hint").waitFor();
  await href.fill("https://example.com");
  assert.equal(await editor.locator("#field-href-hint").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Conditional focus, counter persistence and live field descriptions passed",
  );
} finally {
  await browser.close();
}
