export function projectData(p) {
  function nested(id) {
    const { type, props, children } = p.nodes[id];
    return { id, type, props, children: children.map(nested) };
  }
  return {
    version: 2,
    name: p.name,
    active: p.pages?.find((page) => page.root === p.root)?.id ?? "home",
    navigation: p.navigation ?? true,
    pages: (p.pages ?? [{ id: "home", name: "Home", root: p.root }]).map(
      (page) => ({ ...page, root: nested(page.root) }),
    ),
    state: [],
  };
}
export function snapshot(p) {
  return JSON.stringify(projectData(p), null, 2);
}
