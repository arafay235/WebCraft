import test from "node:test";
import assert from "node:assert/strict";
import { initial, change, reason } from "../src/editor/model.js";
import { progress, level, quests } from "../src/editor/learn.js";
import { generate, snapshot, parseProject } from "../src/codegen/files.js";
import { produce } from "immer";

function add(p, kind, parent = "page", id = kind) {
  change(p, { type: "add", kind, id, parent });
  return p.nodes[id];
}
test("a variable rename follows actions, displays and conditions through export", async () => {
  let p = initial();
  add(p, "MakeVariable").props.initial = 12;
  add(p, "ShowVariable");
  add(p, "If");
  add(p, "Button");
  add(p, "WhenClicked", "Button");
  add(p, "SetVariable", "WhenClicked");
  assert.equal(progress(p)[3], null);
  p = produce(p, (draft) =>
    change(draft, {
      type: "setProp",
      id: "MakeVariable",
      key: "variable",
      value: "total likes",
    }),
  );
  for (const id of ["If", "ShowVariable", "SetVariable"])
    assert.equal(p.nodes[id].props.variable, "total likes");
  assert.deepEqual(parseProject(JSON.parse(snapshot(p))), p);
  const { code } = await generate(p);
  assert.match(code, /useState\(12\)/);
  assert.match(code, /old \+ 1/);
  assert.match(code, /value1 > 0/);
  assert.equal(progress(p)[3], null);
});
test("actions require a click event and bad imports leave the source intact", () => {
  const p = initial();
  add(p, "Button");
  assert.ok(reason(p, undefined, "Button", "SetVariable"));
  assert.ok(reason(p, undefined, "intro", "WhenClicked"));
  add(p, "WhenClicked", "Button");
  assert.ok(reason(p, undefined, "WhenClicked", "Text"));
  const raw = JSON.parse(snapshot(p));
  raw.pages[0].root.children.at(-1).type = "Column";
  assert.throws(() => parseProject(raw));
  assert.equal(p.nodes.Button.type, "Button");
});
test("repeat accepts new children but not a nested repeat moved inside a group", async () => {
  const p = initial();
  add(p, "Repeat");
  add(p, "Text", "Repeat").props.text = "Item {{item}}";
  add(p, "Column");
  add(p, "Repeat", "Column", "other");
  assert.ok(reason(p, "Column", "Repeat"));
  assert.ok(reason(p, undefined, "Repeat", "Repeat"));
  assert.match((await generate(p)).code, /\{item\}/);
});
test("a profile quest requires a custom heading and paragraph in the same card", () => {
  const p = initial();
  add(p, "Card");
  add(p, "Heading", "Card").props.text = "Amina";
  add(p, "Paragraph");
  assert.equal(progress(p)[0].kind, "Paragraph");
  change(p, { type: "move", id: "Paragraph", parent: "Card" });
  assert.equal(progress(p)[0], null);
  assert.equal(level([quests[2]]), 0);
  assert.equal(level(quests.slice(0, 3)), 3);
});
test("independent numeric variables use separate setters and support toggle", async () => {
  const p = initial();
  add(p, "MakeVariable");
  add(p, "MakeVariable", "page", "other");
  add(p, "Button");
  add(p, "WhenClicked", "Button");
  add(p, "SetVariable", "WhenClicked").props.operation = "toggle";
  assert.equal(p.nodes.SetVariable.props.variable, "count2");
  const { code } = await generate(p);
  assert.match(code, /setValue2\(.*old.*\? 0 : 1/);
});
