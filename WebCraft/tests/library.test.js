import test from "node:test";
import assert from "node:assert/strict";
import { produce } from "immer";
import { createStore } from "zustand/vanilla";
import { initial, change, controller } from "../src/editor/model.js";
import { place, capture } from "../src/editor/library.js";

test("duplicate a complete branch and restore both selections", () => {
  const p = initial();
  const store = createStore(() => ({ project: p, selected: "intro" }));
  const dispatch = controller(store, produce, { setItem() {} });
  dispatch(place(p, "intro", capture(p, "intro"), true));
  const { project, selected } = store.getState();
  assert.deepEqual(project.nodes.page.children, ["photo", "intro", selected]);
  const duplicate = project.nodes[selected];
  assert.equal(duplicate.children.length, 2);
  assert.equal(project.nodes[duplicate.children[0]].parent, selected);
  assert.notEqual(duplicate.children[0], "title");
  dispatch({ type: "undo" });
  assert.equal(store.getState().selected, "intro");
  assert.equal(store.getState().project, p);
  dispatch({ type: "redo" });
  assert.equal(store.getState().selected, selected);
  dispatch({ type: "delete", id: selected });
  dispatch({ type: "undo" });
  assert.equal(store.getState().selected, selected);
});
test("invalid nested paste cannot corrupt the page", () => {
  const p = initial();
  change(p, { type: "add", kind: "Repeat", id: "r", parent: "intro" });
  const original = structuredClone(p);
  assert.throws(() => place(p, "r", capture(p, "intro")));
  assert.deepEqual(p, original);
});
test("pasting a declaration chooses a unique name and copying a button preserves its event", () => {
  const p = initial();
  for (const [kind, parent] of [
    ["MakeVariable", "page"],
    ["Button", "page"],
    ["WhenClicked", "Button"],
    ["SetVariable", "WhenClicked"],
  ])
    change(p, { type: "add", id: kind, kind, parent });
  const copied = place(p, "MakeVariable", capture(p, "MakeVariable"), true);
  assert.equal(copied.project.nodes[copied.selected].props.variable, "likes2");
  const next = place(initial(), "page", capture(p, "Button"));
  assert.deepEqual(capture(next.project, next.selected), capture(p, "Button"));
});
