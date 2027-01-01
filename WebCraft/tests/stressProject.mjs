import { blocks } from "../src/blocks/blocks.js";

// Deterministic projects. All fixtures stay inside a throwaway browser profile.
export function fixture(count, perPage, first) {
  const nodes = {},
    pages = [];
  for (let page = 0; page < count; page++) {
    const id = "p" + page;
    const name = "Screen " + page;
    const root = "root" + page;
    pages.push({ id, name, root });
    const total = page === 0 ? first : perPage;
    function add(id, type, parent, props = {}) {
      nodes[id] = {
        id,
        type,
        parent,
        children: [],
        props: { ...blocks[type].defaults, ...props },
      };
      if (parent) nodes[parent].children.push(id);
    }
    add(root, "Page", null);
    let group;
    for (let i = 1; i < total; i++) {
      const k = "b" + page + "-" + i;
      if (i % 10 === 0) {
        group = k;
        add(k, "Card", root);
      } else add(k, "Text", group || root, { text: name + " block " + i });
    }
  }
  return {
    version: 2,
    name: "Stress test",
    root: pages[0].root,
    nodes,
    pages,
    navigation: true,
  };
}
