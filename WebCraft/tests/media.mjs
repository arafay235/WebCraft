import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { preview } from "vite";
import JSZip from "jszip";
import { readFile as readProject } from "../src/codegen/files.js";
import { key } from "../src/editor/model.js";

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
const server = process.env.EDITOR_URL
  ? null
  : await preview({
      preview: { host: "127.0.0.1", port: 5486, strictPort: true, open: false },
    });
const errors = [];
// The small, silent WebM is a locally recorded canvas alternating between two colors.
const photo = await readFile("screenshots/home-1440.png");
async function test(url) {
  const p = await browser.newPage({
    viewport: { width: 1400, height: 920 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(40000);

  p.on("pageerror", (e) => errors.push(e.message));
  const bar = (id) => p.locator("#slot-" + id + ">.bar");
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await p.goto(url, { timeout: 60000 });
  await bar("photo").waitFor();
  const frame = p.frameLocator("iframe");
  const image = frame.locator("img[data-id=photo]");
  await bar("photo").click();
  const tiles = p.locator(".tiles .tile");
  assert.equal(
    await tiles.evaluateAll(
      (nodes) => new Set(nodes.map((n) => n.offsetLeft)).size,
    ),
    1,
  );
  await tiles.nth(1).hover();
  const tip = tiles.nth(1).locator(".tip");
  await tip.waitFor();
  const t = await tip.boundingBox(),
    r = await tiles.nth(1).boundingBox();
  assert.ok(t.x >= r.x + r.width);
  await btn("Blueprint").click();
  await p.locator(".match").waitFor();
  const background = () =>
    p.locator(".code").evaluate((e) => getComputedStyle(e).backgroundColor);
  const night = await background();
  await btn("Switch to light theme").click();
  await p.waitForSelector('html[data-theme="day"]');
  assert.notEqual(await background(), night);
  await btn("styles.css").click();
  await btn("Switch to dark theme").click();
  assert.equal(await background(), night);
  await btn("Close code").click();
  const picker = p.locator(".mediaField input[type=file]");
  await picker.setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("damaged"),
  });
  await p.locator(".mediaField [role=alert]").waitFor();
  assert.equal(await image.getAttribute("alt"), "Mountain lake");
  await picker.setInputFiles({
    name: "large.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(7_000_001),
  });
  await p.getByText(/Keep embedded media under/).waitFor();
  const [chooser] = await Promise.all([
    p.waitForEvent("filechooser"),
    p.locator(".chooseMedia").click(),
  ]);
  await chooser.setFiles({
    name: "test-cover.png",
    mimeType: "image/png",
    buffer: photo,
  });
  await frame.locator('img[alt="test cover"]').waitFor();
  assert.equal(
    await image.evaluate((e) => e.decode().then(() => e.naturalWidth)),
    1440,
  );
  await p.reload();
  await frame.locator('img[alt="test cover"]').waitFor();
  assert.equal(
    await image.evaluate((e) => e.decode().then(() => e.naturalWidth)),
    1440,
  );
  console.log("Theme, inventory, validation, upload and reload passed", url);
  const dragFile = async (locator, video = false) => {
    const source = await readFile(
      video ? "tests/fixtures/colors.webm" : "resources/favicon.png",
    );
    const payload = await p.evaluateHandle(
      ({ video, source }) => {
        const dt = new DataTransfer();
        dt.items.add(
          new File(
            [Uint8Array.from(source)],
            video ? "clip.webm" : "poster.png",
            { type: video ? "video/webm" : "image/png" },
          ),
        );
        return dt;
      },
      { video, source: Array.from(source) },
    );
    await locator.dispatchEvent("dragover", { dataTransfer: payload });
    await locator.dispatchEvent("drop", { dataTransfer: payload });
    await payload.dispose();
  };
  await bar("photo").click();
  await dragFile(p.locator(".fileDrop"));
  await frame.locator('img[src^="data:image/png"][alt="test cover"]').waitFor();
  await p.waitForFunction(
    () =>
      document.querySelector(".fileDrop img")?.naturalWidth > 0 &&
      document.querySelector(".fileDrop img").naturalWidth !== 1440,
  );
  await btn("Undo").click();
  await frame.locator('img[alt="test cover"]').waitFor();
  await dragFile(p.locator(".canvas"), true);
  await frame.locator("video").waitFor();
  assert.match(
    await frame.locator("video").getAttribute("src"),
    /^data:video\/webm;base64,/,
  );
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    btn("Export ZIP").click(),
  ]);
  const bytes = await readFile(await file.path());
  const zip = await JSZip.loadAsync(bytes);
  const code = await zip.file("src/App.jsx").async("string");
  assert.match(code, /media1.png\?url/);
  assert.match(code, /media2.webm\?url/);
  assert.deepEqual(
    await zip.file("src/media/media1.png").async("nodebuffer"),
    photo,
  );
  const site = await readProject(new File([bytes], "site.zip"));
  assert.ok(
    Object.values(site.nodes).some(
      (n) => n.type === "Video" && n.props.src.startsWith("data:video/"),
    ),
  );
  console.log("File drops, video preview, ZIP assets and round trip passed");
  const parent = bar("intro");
  await parent.scrollIntoViewIfNeeded();
  const drag = async (el, cancel = false) => {
    const a = await el.boundingBox(),
      b = await p.locator(".inventory").boundingBox();
    await p.mouse.move(a.x + 30, a.y + 20);
    await p.mouse.down();
    await p.mouse.move(b.x + 60, b.y + 80, { steps: 12 });
    await p.locator(".deleting").waitFor();
    if (cancel) await p.keyboard.press("Escape");
    await p.mouse.up();
  };
  await drag(parent, true);
  await parent.waitFor();
  await drag(parent);
  await parent.waitFor({ state: "detached" });
  assert.equal(await p.locator("#slot-title").count(), 0);
  await btn("Undo").click();
  await bar("title").waitFor();
  assert.ok(
    await p.evaluate(
      (k) => JSON.parse(localStorage.getItem(k)).nodes.intro,
      key,
    ),
  );
  console.log("Inventory drop, cancellation and undo passed");
  await p.close();
}
try {
  for (const url of process.env.EDITOR_URL
    ? [process.env.EDITOR_URL]
    : [
        server.resolvedUrls.local[0] + "editor.html",
        pathToFileURL("offline.html").href,
      ])
    await test(url);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
