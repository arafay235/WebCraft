import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  change,
  reason,
  controller,
  key,
} from "../src/editor/model.js";
import { toCode } from "../src/codegen/tree.js";
test("reject cycles, root moves and leaf targets", () => {
  const p = initial();
  for (const [id, parent] of [
    ["intro", "intro"],
    ["page", "intro"],
    ["copy", "title"],
    ["title", "photo"],
  ])
    assert.ok(reason(p, id, parent));
  change(p, { type: "add", kind: "Row", id: "inner", parent: "intro" });
  assert.ok(reason(p, "intro", "inner"));
});
test("reorder, nest, remove subtree and undo", () => {
  let state = { project: initial(), selected: "page" };
  const store = {
    getState: () => state,
    setState: (patch) => Object.assign(state, patch),
  };
  const data = {};
  const dispatch = controller(
    store,
    (p, f) => {
      const draft = structuredClone(p);
      f(draft);
      return draft;
    },
    { setItem: (k, v) => (data[k] = v) },
  );
  dispatch({ type: "move", id: "photo", parent: "page", index: 2 });
  assert.deepEqual(state.project.nodes.page.children, ["intro", "photo"]);
  dispatch({ type: "add", kind: "Row", parent: "intro" });
  const nested = state.selected;
  dispatch({ type: "move", id: "title", parent: nested });
  assert.equal(state.project.nodes.title.parent, nested);
  dispatch({ type: "delete", id: "intro" });
  assert.equal(state.project.nodes.title, undefined);
  dispatch({ type: "undo" });
  assert.equal(state.project.nodes.title.parent, nested);
  assert.deepEqual(JSON.parse(data[key]), state.project);
  dispatch({ type: "redo" });
  assert.equal(state.project.nodes[nested], undefined);
});
test("JSX preserves literal text", () => {
  const p = initial();
  change(p, {
    type: "setProp",
    id: "title",
    key: "text",
    value: '{"hi"} <ok>',
  });
  assert.ok(toCode(p, "title").includes(JSON.stringify('{"hi"} <ok>')));
});
