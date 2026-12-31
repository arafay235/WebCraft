import test from "node:test";
import assert from "node:assert/strict";
import { produce } from "immer";
import { createStore } from "zustand/vanilla";
import { blocks } from "../src/blocks/blocks.js";
import { initial, key, change, controller } from "../src/editor/model.js";
import { copyName } from "../src/editor/pages.js";
import { projectStorage } from "../src/editor/autosave.js";
import {
  blockName,
  fieldLabel,
  showField,
  styleLabels,
  blockSummary,
} from "../src/editor/fields.js";
import { blockHelp, progress } from "../src/editor/learn.js";
import { generate } from "../src/codegen/files.js";

function add(p, kind, id = kind, parent = p.root) {
  change(p, { type: "add", kind, id, parent });
  return p.nodes[id];
}

test("every inventory block, setting and modifier has a readable label and matching help", () => {
  for (const [type, b] of Object.entries(blocks)) {
    const node = { type, props: b.defaults, children: [] };
    assert.ok(b.hint && blockName(node) && blockSummary(node), type);
    assert.doesNotMatch(blockName(node), /[a-z][A-Z]/);
    const { text, url } = blockHelp(node);
    assert.ok(text.endsWith(".") && url.startsWith("https://"), type);
    assert.ok(!text.includes(".."), type);
    for (const prop of Object.keys(b.defaults))
      assert.ok(fieldLabel(node, prop), type + " " + prop);
    if (b.category === "Style") {
      const { owners } = blocks.Text.describe({}, [{ ...node, id: "test" }]);
      for (const key of Object.keys(owners))
        assert.ok(styleLabels[key], type + " " + key);
    }
  }
  assert.match(blockHelp({ type: "EmbedMap" }).url, /iframe$/);
  assert.match(blockHelp({ type: "Video" }).url, /video$/);
  assert.match(blockHelp({ type: "Repeat" }).url, /rendering-lists$/);
  assert.match(blockHelp({ type: "Page" }).text, /current page/);
});

test("labels describe actual orientation, active operations, units and destinations", () => {
  const p = initial();
  assert.equal(blockName(p.nodes.intro), "Column");
  assert.equal(fieldLabel(p.nodes.intro, "alignItems"), "Horizontal alignment");
  change(p, { type: "setProp", id: "intro", key: "direction", value: "row" });
  assert.equal(blockName(p.nodes.intro), "Row");
  assert.equal(fieldLabel(p.nodes.intro, "alignItems"), "Vertical alignment");
  assert.match(fieldLabel(p.nodes.photo, "width"), /full width/);
  assert.match(fieldLabel(p.nodes.title, "width"), /auto/);
  const b = add(p, "Button");
  assert.equal(fieldLabel(b, "text"), "Button label");
  assert.equal(showField(b, "pageId", 1), false);
  assert.equal(showField(b, "pageId", 2), true);
  add(p, "WhenClicked", "event", b.id);
  const action = add(p, "SetVariable", "action", "event");
  assert.equal(fieldLabel(action, "amount"), "Amount to add");
  action.props.operation = "set";
  assert.equal(fieldLabel(action, "amount"), "New value");
  action.props.operation = "toggle";
  assert.equal(showField(action, "amount", 1), false);
  assert.equal(blockSummary(action), "Toggle likes");
});

test("an unrelated card cannot complete a profile task and a second click event can finish a counter", () => {
  const p = initial();
  add(p, "Card", "profile");
  add(p, "Heading", "heading", "profile").props.text = "Ada";
  add(p, "Paragraph", "para", "profile");
  add(p, "Card", "other");
  add(p, "Colour", "style", "other");
  add(p, "Image", "avatar", "other");
  assert.equal(progress(p)[1].parent, "profile");
  assert.equal(progress(p)[2].parent, "profile");
  add(p, "MakeVariable");
  add(p, "ShowVariable");
  add(p, "Button");
  add(p, "WhenClicked", "first", "Button");
  add(p, "WhenClicked", "second", "Button");
  add(p, "SetVariable", "increment", "second");
  assert.equal(progress(p)[3], null);
  add(p, "SetVariable", "reset", "second").props.operation = "set";
  assert.equal(progress(p)[3].edit, "reset");
});

test("an unchanged drop or stale field edit preserves redo and selection", () => {
  const store = createStore(() => ({ project: initial(), selected: "title" }));
  const dispatch = controller(store, produce, { setItem() {} });
  dispatch({ type: "delete", id: "copy" });
  dispatch({ type: "undo" });
  const before = store.getState();
  for (const index of [0, 1])
    dispatch({ type: "move", id: "title", parent: "intro", index });
  dispatch({ type: "setProp", id: "missing", key: "text", value: "late" });
  assert.equal(store.getState(), before);
  dispatch({ type: "redo" });
  assert.equal(store.getState().project.nodes.copy, undefined);
});

test("repeated link text never replaces its identical URL in generated JSX", async () => {
  const p = initial();
  add(p, "Repeat");
  const link = add(p, "Link", "url", "Repeat");
  link.props.text = link.props.href = "https://example.com/{{item}}";
  const { code } = await generate(p);
  assert.ok(code.includes('href={"https://example.com/{{item}}"}'));
  assert.match(code, /\{item\}/);
});

test("the last saved copy is protected from stale tabs even if their storage event hasn't arrived", () => {
  const storage = new Map();
  const local = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
  };
  const a = projectStorage(local),
    b = projectStorage(local);
  const first = initial();
  first.name = "First";
  a.setItem(key, JSON.stringify(first));
  assert.throws(() => b.setItem(key, JSON.stringify(b.project)), /changed/);
  assert.equal(
    b.replace(b.project, () => false),
    false,
  );
  assert.equal(b.read().name, "First");
  assert.equal(
    b.replace(b.project, () => {
      a.setItem(key, JSON.stringify(initial()));
      return true;
    }),
    false,
  );
  assert.equal(b.issue, "changed");
  assert.equal(
    b.replace(first, () => true),
    true,
  );
  assert.equal(a.read().name, "First");
});

test("viewing another page alone does not lock a project, but an invalid autosave stays untouched", () => {
  const p = initial();
  change(p, { type: "addPage", name: "Contact" });
  let raw = JSON.stringify(p);
  const storage = {
    getItem: () => raw,
    setItem: (_, v) => {
      raw = v;
    },
  };
  const a = projectStorage(storage),
    b = projectStorage(storage);
  change(p, { type: "switchPage", id: "home" });
  a.setItem(key, JSON.stringify(p));
  assert.equal(b.check(), "");
  for (const damaged of [
    "{",
    JSON.stringify({ ...p, version: 99 }),
    JSON.stringify({ ...p, nodes: { ...p.nodes, orphan: p.nodes.title } }),
  ]) {
    raw = damaged;
    const broken = projectStorage(storage);
    assert.equal(broken.issue, "unreadable");
    assert.throws(() => broken.setItem(key, JSON.stringify(initial())));
    assert.equal(broken.original(), damaged);
    assert.equal(
      broken.replace(initial(), () => false),
      false,
    );
    assert.equal(raw, damaged);
  }
});

test("copy names stay usable and unique even with a long page title", () => {
  const p = initial();
  change(p, { type: "duplicatePage", name: "Home copy" });
  assert.equal(copyName(p, "Home"), "Home copy 2");
  const name = copyName(p, "A".repeat(54) + "🌲");
  assert.equal(name, "A".repeat(54) + " copy");
});
test("link and media settings only accept destinations they can use", () => {
  const attrs = (type, props) => blocks[type].describe(props).attrs;
  assert.equal(attrs("Link", { href: " tel:123 " }).href, "tel:123");
  assert.equal(
    attrs("EmbedMap", { src: "mailto:someone@example.com" }).src,
    undefined,
  );
  assert.equal(attrs("Video", { src: "https://" }).src, undefined);
  assert.equal(
    attrs("Image", { src: " https://example.org/photo.jpg " }).src,
    "https://example.org/photo.jpg",
  );
});
