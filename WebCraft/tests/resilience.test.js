import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "zustand/vanilla";
import { produce } from "immer";
import JSZip from "jszip";
import { change, controller, initial, reason } from "../src/editor/model.js";
import { belongs, pageNodes } from "../src/editor/pages.js";
import { capture, place } from "../src/editor/library.js";
import {
  snapshot,
  parseProject,
  archive,
  readFile,
  inspectProjectFile,
} from "../src/codegen/files.js";
import { blocks } from "../src/blocks/blocks.js";

const roundTrip = (p) => parseProject(JSON.parse(snapshot(p)));
const add = (p, kind, id, parent = p.root) =>
  change(p, { type: "add", kind, id, parent });

test("the deepest valid project can reopen after adding, moving or pasting a group", () => {
  const p = initial();
  let parent = p.root;
  for (let i = 1; i <= 100; i++) {
    add(p, "Column", "level" + i, parent);
    parent = "level" + i;
  }
  assert.deepEqual(roundTrip(p), p);
  assert.match(reason(p, undefined, parent, "Text"), /nest|level/i);
  add(p, "Text", "tooDeep", parent);
  assert.ok(!p.nodes.tooDeep);
  assert.match(reason(p, "intro", "level99"), /nest|level/i);
  change(p, { type: "move", id: "intro", parent: "level99" });
  assert.equal(p.nodes.intro.parent, p.root);
  assert.throws(() => place(p, "level99", capture(p, "intro")));
  assert.equal(reason(p, "intro", "level98"), "");
  change(p, { type: "move", id: "intro", parent: "level98" });
  assert.equal(p.nodes.intro.parent, "level98");
  assert.deepEqual(roundTrip(p), p);
  const raw = JSON.parse(snapshot(p));
  let leaf = raw.pages[0].root.children.find((n) => n.id === "level1");
  for (let i = 2; i <= 100; i++) leaf = leaf.children[0];
  leaf.children.push({ id: "invalid", type: "Text", props: {}, children: [] });
  assert.throws(() => parseProject(raw), /deep|level/i);
});

test("bad JSON, incorrectly packaged ZIPs and oversized files are rejected", async () => {
  const data = snapshot(initial());
  await assert.rejects(readFile(new File(["{"], "bad.json")), SyntaxError);
  await assert.rejects(readFile(new File(["not a zip"], "bad.zip")));
  await assert.rejects(readFile({ size: 16_000_001 }), /16 MB/);
  const zip = new JSZip();
  const file = async () =>
    new File([await zip.generateAsync({ type: "uint8array" })], "Demo.ZIP");
  zip.file("README.md", "A site");
  await assert.rejects(readFile(await file()), /one webcraft/);
  zip.file("Demo/webcraft.json", data);
  assert.deepEqual(await readFile(await file()), initial());
  zip.file("webcraft.json", data);
  await assert.rejects(readFile(await file()), /one webcraft/);
});

test("compatibility checks use editable content and report the original format", async () => {
  const data = snapshot(initial());
  const valid = (text, name = "project.webcraft.json") =>
    inspectProjectFile(new File([text], name));
  await assert.rejects(valid(data, "valid.txt"), /WebCraft/);
  await assert.rejects(valid('{"name":"package"}'), /No WebCraft/);
  await assert.rejects(valid('{"version":3}'), /Unsupported/);
  await assert.rejects(valid('{"version":2,"pages":[]}'));
  const project = JSON.parse(data);
  const v1 = {
    version: 1,
    name: project.name,
    pages: [{ id: "home", root: project.pages[0].root }],
  };
  assert.deepEqual(await valid(JSON.stringify(v1), "legacy.JSON"), {
    version: 1,
    zip: false,
    project: initial(),
  });
  const zip = new JSZip();
  zip.file("webcraft.json", data);
  zip.file("src/App.jsx", "unrelated edits");
  const archive = () =>
    zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  assert.deepEqual(await valid(await archive(), "site.webcraft.zip"), {
    version: 2,
    zip: true,
    project: initial(),
  });
  zip.file("webcraft.json", data + " ".repeat(16_000_000));
  await assert.rejects(valid(await archive(), "large.zip"), /16 MB/);
});

test("formatting a large editable project never pushes it over the import limit", () => {
  const p = initial();
  const text = p.nodes.copy.props;
  text.text = "";
  const base = JSON.stringify(JSON.parse(snapshot(p)));
  text.text = "x".repeat(16_000_000 - Buffer.byteLength(base));
  assert.equal(Buffer.byteLength(snapshot(p)), 16_000_000);
});

test("multilingual text, emoji and line breaks survive large ZIP entries", async () => {
  const p = initial();
  p.name = "موقعي • 旅行";
  p.nodes.copy.props.text = "Travel ⛵\nこんにちは 👨‍👩‍👧‍👦 café\n".repeat(800);
  change(p, { type: "addPage", name: "نبذة عني" });
  const zip = await archive(p);
  assert.deepEqual(await readFile(new File([zip], "site.zip")), p);
});

test("unavailable storage and recovery preserve edits, undo and redo", () => {
  let persisted;
  const store = createStore(() => ({ project: initial(), selected: "title" }));
  let full = true;
  const dispatch = controller(store, produce, {
    setItem(_, s) {
      if (full) throw new Error("Storage full");
      persisted = JSON.parse(s);
    },
  });
  dispatch({
    type: "setProp",
    key: "text",
    id: "title",
    value: "Unsaved work",
  });
  assert.equal(store.getState().saved, false);
  assert.equal(
    roundTrip(store.getState().project).nodes.title.props.text,
    "Unsaved work",
  );
  full = false;
  dispatch({ type: "undo" });
  assert.equal(store.getState().saved, true);
  assert.deepEqual(persisted, initial());
  dispatch({ type: "redo" });
  assert.equal(persisted.nodes.title.props.text, "Unsaved work");
});

test("mixed edits keep a consistent, reloadable project and 60 undo steps", () => {
  const store = createStore(() => ({ project: initial(), selected: "title" }));
  let saved;
  const dispatch = controller(store, produce, {
    setItem(_, s) {
      saved = s;
    },
  });
  let seed = 123456;
  const pick = (xs) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return xs[Math.floor((seed / 2 ** 32) * xs.length)];
  };
  const kinds = Object.keys(blocks).filter((k) => k !== "Page");
  for (let i = 0; i < 500; i++) {
    const { project: p } = store.getState();
    const ids = Object.keys(pageNodes(p));
    const id = pick(ids),
      parent = pick(ids);
    const type = pick([
      "add",
      "add",
      "move",
      "select",
      "delete",
      "undo",
      "redo",
      "addPage",
      "duplicatePage",
      "deletePage",
      "makeHome",
      "switchPage",
      "renamePage",
      "navigation",
      "setProp",
    ]);
    const action = { type, id, parent };
    if (type === "add") {
      action.kind = pick(kinds);
      action.parent = pick([parent, p.root]);
    }
    if (type === "select") action.value = id;
    if (type === "setProp") {
      if (p.nodes[id].type !== "Link" && p.nodes[id].type !== "Button")
        continue;
      action.key = "pageId";
      action.value = pick(p.pages).id;
    }
    if (type === "switchPage") action.id = pick(p.pages).id;
    if (type === "navigation") action.value = pick([true, false]);
    if (["addPage", "duplicatePage", "renamePage"].includes(type)) {
      if (
        type !== "renamePage" &&
        (p.pages.length >= 9 || Object.keys(p.nodes).length > 90)
      )
        continue;
      action.name = "Page " + i;
    }
    dispatch(action);
    const state = store.getState();
    assert.ok(belongs(state.project, state.selected));
    if (saved) assert.deepEqual(JSON.parse(saved), state.project);
    if (i % 10 === 0) assert.deepEqual(roundTrip(state.project), state.project);
  }
  assert.deepEqual(
    roundTrip(store.getState().project),
    store.getState().project,
  );
  for (let i = 0; i < 65; i++)
    dispatch({
      type: "add",
      kind: "Text",
      parent: store.getState().project.root,
    });
  const after = store.getState().project;
  for (let i = 0; i < 60; i++) dispatch({ type: "undo" });
  assert.equal(store.getState().undo, false);
  for (let i = 0; i < 60; i++) dispatch({ type: "redo" });
  assert.deepEqual(store.getState().project, after);
  assert.equal(store.getState().redo, false);
});
