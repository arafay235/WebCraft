import test from "node:test";
import assert from "node:assert/strict";
import { produce } from "immer";
import { fixture } from "./stressProject.mjs";
import { controller, initial, key } from "../src/editor/model.js";
import { saveEncoder } from "../src/editor/encodeSave.js";
import { projectStorage } from "../src/editor/autosave.js";

test("large saves match the entire project immediately after every edit and restore", () => {
  const project = fixture(12, 150, 500);
  let state = { project, selected: "b0-1" },
    raw = null;
  const storage = {
    getItem: () => raw,
    setItem(name, text) {
      assert.equal(name, key);
      raw = text;
    },
  };
  const store = {
    getState: () => state,
    setState: (patch) => Object.assign(state, patch),
  };
  const dispatch = controller(store, produce, projectStorage(storage));
  for (const action of [
    { type: "move", id: "b0-1", parent: "root0", index: 4 },
    { type: "setProp", id: "b0-1", key: "text", value: '🧱 "one"\nline two' },
    { type: "move", id: "b0-1", parent: "b0-10" },
    { type: "undo" },
    { type: "undo" },
    { type: "redo" },
    { type: "switchPage", id: "p11" },
    { type: "renamePage", name: "Last page" },
    { type: "delete", id: "b11-10" },
    { type: "undo" },
    { type: "navigation", value: false },
    { type: "switchPage", id: "p0" },
  ]) {
    dispatch(action);
    assert.equal(state.saved, true);
    assert.equal(raw, JSON.stringify(state.project), action.type);
  }
  assert.deepEqual(projectStorage(storage).project, state.project);
});

test("a fresh import with matching IDs cannot reuse the previous block contents", () => {
  const encode = saveEncoder();
  const a = fixture(2, 25, 75),
    b = fixture(2, 25, 75);
  b.nodes["b0-5"].props.text = "Changed on another device";
  for (const project of [a, b, a, initial(), b]) {
    assert.equal(encode(project), JSON.stringify(project));
  }
});

test("reorders preserve other pages and leave undo snapshots unchanged", () => {
  const project = fixture(12, 150, 500);
  const original = JSON.stringify(project);
  const state = { project, selected: "b0-1" };
  let saves = 0;
  const dispatch = controller(
    {
      getState: () => state,
      setState: (patch) => Object.assign(state, patch),
    },
    produce,
    { setItem: () => saves++ },
  );
  const move = (parent, index) =>
    dispatch({ type: "move", id: "b0-1", parent, index });
  move("root0", 1);
  move("root1", 2);
  assert.equal(saves, 0);
  assert.equal(state.project, project);
  move("root0", 4);
  const reordered = state.project;
  assert.equal(reordered.nodes.root0.children[3], "b0-1");
  assert.equal(reordered.nodes["b0-1"], project.nodes["b0-1"]);
  move("b0-10", 0);
  assert.equal(state.project.nodes["b0-1"].parent, "b0-10");
  assert.equal(state.project.nodes["b0-10"].children[0], "b0-1");
  assert.equal(state.project.nodes.root0.children.includes("b0-1"), false);
  assert.equal(state.project.nodes.root11, project.nodes.root11);
  assert.equal(state.project.nodes["b0-11"], project.nodes["b0-11"]);
  assert.equal(reordered.nodes["b0-1"].parent, "root0");
  dispatch({ type: "undo" });
  assert.equal(state.project, reordered);
  dispatch({ type: "undo" });
  assert.equal(state.project, project);
  assert.equal(JSON.stringify(project), original);
});
