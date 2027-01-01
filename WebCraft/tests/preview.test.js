import test from "node:test";
import assert from "node:assert/strict";
import { produce } from "immer";
import { initial, change, controller } from "../src/editor/model.js";
import { previewSender } from "../src/editor/preview.js";

const edit = (site, id, value) =>
  produce(site, (draft) =>
    change(draft, { type: "setProp", id, key: "text", value }),
  );
test("preview sends selection alone and patches only a single changed block", () => {
  const send = previewSender();
  const first = initial();
  const full = send(first);
  assert.equal(full.type, "update");
  assert.deepEqual(send(first), { type: "selection" });
  const changed = edit(edit(first, "title", "Test"), "title", "Final text");
  assert.deepEqual(send(changed), { type: "patch", node: changed.nodes.title });
  assert.equal(
    full.project.nodes.title.props.text,
    first.nodes.title.props.text,
  );
  assert.equal(
    send(changed, true).type,
    "update",
    "a reloaded frame needs all blocks",
  );
  assert.equal(send({ ...changed, name: "Renamed" }).type, "selection");
});
test("preview resynchronizes after coalesced edits, moves, undo, and page switches", () => {
  const send = previewSender();
  const site = initial();
  send(site);
  const batch = edit(edit(site, "copy", "A"), "title", "B");
  assert.equal(send(batch).type, "update");
  const moved = produce(batch, (d) =>
    change(d, { type: "move", id: "copy", parent: "page" }),
  );
  assert.equal(send(moved).type, "update");
  assert.equal(send(batch).type, "update");
  const next = produce(batch, (d) =>
    change(d, { type: "addPage", name: "About" }),
  );
  const message = send(next);
  assert.equal(message.type, "update");
  assert.equal(message.project.root, next.root);
  assert.equal(message.project.nodes.title, undefined);
  const home = produce(next, (d) =>
    change(d, { type: "switchPage", id: "home" }),
  );
  assert.equal(send(home).project.nodes.title.props.text, "B");
  const menu = send({ ...home, navigation: false });
  assert.equal(menu.type, "update");
  assert.equal(menu.reset, false, "menu changes preserve counters");
});

test("single moves, undo and redo send exact positions while skipped edits resync", () => {
  const project = initial();
  const state = { project, selected: "copy" };
  const dispatch = controller(
    { getState: () => state, setState: (patch) => Object.assign(state, patch) },
    produce,
    { setItem() {} },
  );
  const send = previewSender();
  const originalIndex = project.nodes.intro.children.indexOf("copy");
  send(state.project);
  const move = { type: "move", id: "copy", parent: "page", index: 0 };
  dispatch(move);
  assert.deepEqual(send(state.project), move);
  dispatch({ type: "undo" });
  assert.deepEqual(send(state.project), {
    type: "move",
    id: "copy",
    parent: "intro",
    index: originalIndex,
  });
  dispatch({ type: "redo" });
  assert.deepEqual(send(state.project), move);
  dispatch({ ...move, index: 2 });
  assert.deepEqual(send(state.project), { ...move, index: 1 });
  dispatch({
    type: "setProp",
    id: "copy",
    key: "text",
    value: "Change before moving",
  });
  dispatch(move);
  const update = send(state.project);
  assert.equal(update.type, "update");
  assert.equal(update.project.nodes.copy.props.text, "Change before moving");
  assert.equal(update.project.nodes.page.children[0], "copy");
  assert.equal(send(state.project, true).type, "update");
});
