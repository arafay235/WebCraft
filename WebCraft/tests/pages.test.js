import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "zustand/vanilla";
import { produce } from "immer";
import { change, controller, initial, reason } from "../src/editor/model.js";
import { MAX_BLOCKS, pageNodes, currentPage } from "../src/editor/pages.js";
import {
  snapshot,
  parseProject,
  generate,
  archive,
  readFile,
} from "../src/codegen/files.js";
import { capture, place } from "../src/editor/library.js";
const add = (p, kind, id) =>
  change(p, { type: "add", parent: p.root, id, kind });
const newPage = (p, name = "About us") => change(p, { type: "addPage", name });
test("legacy projects migrate to a single page without changing the site", async () => {
  const p = initial();
  const data = JSON.parse(snapshot(p));
  const old = {
    version: 1,
    name: p.name,
    pages: [{ id: "home", root: data.pages[0].root }],
    state: [],
  };
  const restored = parseProject(old);
  assert.deepEqual(restored, p);
  assert.doesNotMatch((await generate(restored)).code, /hashchange|wc-nav/);
  const flat = { version: 1, name: p.name, nodes: p.nodes, root: p.root };
  assert.deepEqual(parseProject(JSON.parse(snapshot(flat))), p);
});
test("navigation does not erase undo or redo, and pages restore with their own selection", () => {
  const store = createStore(() => ({ project: initial(), selected: "title" }));
  const dispatch = controller(store, produce, { setItem() {} });
  dispatch({ type: "addPage", name: "About" });
  const about = store.getState().project.root;
  dispatch({ type: "add", kind: "Link", parent: about });
  const link = store.getState().selected;
  dispatch({ type: "switchPage", id: "home" });
  dispatch({ type: "select", value: link });
  assert.equal(store.getState().selected, "page");
  dispatch({ type: "undo" });
  assert.equal(store.getState().project.root, about);
  assert.equal(store.getState().project.nodes[link], undefined);
  dispatch({ type: "switchPage", id: "home" });
  dispatch({ type: "redo" });
  assert.ok(store.getState().project.nodes[link]);
  assert.equal(store.getState().selected, link);
  dispatch({ type: "switchPage", id: "about" });
  dispatch({ type: "makeHome" });
  assert.equal(store.getState().project.pages[0].id, "about");
});
test("page-local variables, block copies, renames and links survive a ZIP", async () => {
  const p = initial();
  add(p, "MakeVariable", "likes1");
  add(p, "Link", "link");
  newPage(p);
  add(p, "MakeVariable", "likes2");
  add(p, "Button", "return");
  p.nodes.return.props.pageId = "home";
  p.nodes.link.props.pageId = "about-us";
  change(p, { type: "setProp", id: "likes2", key: "variable", value: "votes" });
  assert.equal(p.nodes.likes1.props.variable, "likes");
  assert.ok(reason(p, "title", p.root));
  assert.ok(reason(p, "return", "intro"));
  assert.ok(!pageNodes(p).title);
  change(p, { type: "renamePage", name: "Who we are" });
  assert.equal(currentPage(p).id, "about-us");
  const pasted = place(p, p.root, capture(p, "return")).project;
  assert.equal(pasted.root, p.root);
  assert.equal(pasted.nodes.link.props.pageId, "about-us");
  const result = await readFile(new File([await archive(p)], "site.zip"));
  assert.deepEqual(result, p);
  const { code, names } = await generate(p);
  assert.match(code, /hashchange/);
  assert.match(code, /#\/about-us/);
  assert.notEqual(names.get("likes1"), names.get("likes2"));
});
test("duplicate pages are independent, deletion repairs links and the last page stays", () => {
  const p = initial();
  newPage(p, "About");
  const original = p.root;
  add(p, "Button", "loop");
  p.nodes.loop.props.pageId = "about";
  change(p, { type: "duplicatePage", name: "Copy" });
  const copy = p.nodes[p.root];
  assert.notEqual(p.root, original);
  assert.equal(p.nodes[copy.children.at(-1)].props.pageId, "copy");
  change(p, { type: "deletePage" });
  assert.ok(!p.nodes[copy.id]);
  add(p, "Link", "link");
  p.nodes.link.props.pageId = "about";
  change(p, { type: "switchPage", id: "about" });
  change(p, { type: "deletePage" });
  assert.equal(p.nodes.link.props.pageId, "home");
  change(p, { type: "deletePage" });
  assert.equal(p.pages.length, 1);
});
test("reject duplicate names, duplicate route IDs, invalid targets and cross-page block collisions", () => {
  const p = initial();
  newPage(p, "Home");
  newPage(p, " ");
  assert.equal(p.pages.length, 1);
  newPage(p);
  add(p, "Button", "go");
  for (const edit of [
    (d) => (d.pages[1].name = "HOME"),
    (d) => (d.pages[1].id = "home"),
    (d) => (d.active = "missing"),
    (d) => (d.pages[1].root.id = "title"),
    (d) => (d.pages[1].root.children[1].props.pageId = "gone"),
  ]) {
    const data = JSON.parse(snapshot(p));
    edit(data);
    assert.throws(() => parseProject(data));
  }
});

test("new pages and copies respect the same capacity as project import", () => {
  const p = initial();
  for (let i = Object.keys(p.nodes).length; i < MAX_BLOCKS - 1; i++) {
    const id = "item-" + i;
    p.nodes[id] = { ...p.nodes.copy, id, parent: p.root, children: [] };
    p.nodes[p.root].children.push(id);
  }
  change(p, { type: "duplicatePage", name: "Copy" });
  newPage(p);
  assert.equal(p.pages.length, 1);
  add(p, "Text", "last");
  add(p, "Text", "overflow");
  assert.ok(p.nodes.last);
  assert.ok(!p.nodes.overflow);
  assert.equal(
    Object.keys(parseProject(JSON.parse(snapshot(p))).nodes).length,
    MAX_BLOCKS,
  );
});
test("generated addresses are unique and importable for international page names", async () => {
  const p = initial();
  for (const name of [
    "Team!",
    "Team?",
    "\u0627\u0644\u062a\u0627\u0631\u064a\u062e",
    "\uFB03".repeat(60),
  ])
    newPage(p, name);
  assert.deepEqual(parseProject(JSON.parse(snapshot(p))).pages, p.pages);
  assert.deepEqual(
    p.pages.slice(1, 4).map((page) => page.id),
    ["team", "team-2", "page"],
  );
  change(p, { type: "navigation", value: false });
  const { code, styles } = await generate(p);
  assert.match(code, /hashchange/);
  assert.doesNotMatch(code + styles, /wc-nav/);
});
