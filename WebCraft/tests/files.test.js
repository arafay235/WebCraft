import test from "node:test";
import assert from "node:assert/strict";
import { blocks } from "../src/blocks/blocks.js";
import { initial, change } from "../src/editor/model.js";
import {
  snapshot,
  parseProject,
  archive,
  generate,
  readFile,
} from "../src/codegen/files.js";

test("all block types survive nested JSON and ZIP round trips", async () => {
  const p = initial();
  for (const [kind, b] of Object.entries(blocks)) {
    change(p, {
      type: "add",
      id: "demo" + kind,
      kind,
      parent:
        kind === "SetVariable"
          ? "demoWhenClicked"
          : kind === "WhenClicked"
            ? "demoButton"
            : b.category === "Style"
              ? "title"
              : "page",
    });
  }
  assert.equal(Object.keys(p.nodes).length, 5 + Object.keys(blocks).length);
  assert.deepEqual(parseProject(JSON.parse(snapshot(p))), p);
  assert.deepEqual(await readFile(new File([await archive(p)], "all.zip")), p);
  const { code, styles, names } = await generate(p);
  assert.equal(names.get("title"), names.get("demoBorder"));
  assert.match(code, /<iframe/);
  assert.match(styles, /:hover/);
  assert.match(styles, /grid-template-columns/);
});
test("reject unsupported versions, invalid props, duplicate ids and children of leaves", () => {
  for (const edit of [
    (d) => d.version++,
    (_, r) => (r.props.position = "bad"),
    (_, r) => (r.children[0].id = r.id),
    (_, r) => r.children[0].children.push(r.children.pop()),
  ]) {
    const data = JSON.parse(snapshot(initial()));
    edit(data, data.pages[0].root);
    assert.throws(() => parseProject(data));
  }
});
test("last modifier wins, text stays literal and unsupported link schemes are omitted", async () => {
  const p = initial();
  for (const id of ["one", "two"])
    change(p, { type: "add", id, kind: "Colour", parent: "title" });
  p.nodes.two.props.background = "#123456";
  change(p, { type: "add", id: "site", kind: "Link", parent: "page" });
  p.nodes.site.props.href = "javascript:bad()";
  p.nodes.site.props.text = "<button>{1+1}</button>";
  const { code, styles } = await generate(p);
  assert.match(styles, /#123456/);
  assert.doesNotMatch(styles, /#e2f4ff/);
  assert.doesNotMatch(code, /javascript:/);
  assert.match(code, /\{"<button>\{1\+1\}<\/button>"\}/);
});
