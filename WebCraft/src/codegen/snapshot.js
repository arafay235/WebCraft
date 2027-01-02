export const MAX_PROJECT_BYTES = 16_000_000;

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
  const data = projectData(p);
  const formatted = JSON.stringify(data, null, 2);
  // Indentation on deeply nested blocks can push a valid site over the
  // import limit. Only measure UTF-8 bytes for potentially large files.
  return formatted.length > MAX_PROJECT_BYTES / 3 &&
    new Blob([formatted]).size > MAX_PROJECT_BYTES
    ? JSON.stringify(data)
    : formatted;
}
