import { blocks } from "../blocks/blocks.js";

export const MAX_BLOCKS = 3000;
export const MAX_DEPTH = 100;
export function pageCapacityError(project, action) {
  if (action !== "addPage" && action !== "duplicatePage") return "";
  const needed =
    action === "addPage" ? 2 : Object.keys(pageNodes(project)).length;
  return Object.keys(project.nodes).length + needed > MAX_BLOCKS
    ? "This would exceed the " +
        MAX_BLOCKS +
        " block limit. Remove some blocks first."
    : "";
}

// Nodes have project-wide IDs. Editing, variables and quests operate on one tree.
export function pageNodes({ nodes, root }) {
  const result = {};
  function visit(id) {
    const node = nodes[id];
    result[id] = node;
    node.children.forEach(visit);
  }
  visit(root);
  return result;
}
export function belongs({ nodes, root }, id) {
  if (typeof id !== "string" || !Object.hasOwn(nodes, id)) return false;
  let n = nodes[id];
  while (n.parent) n = nodes[n.parent];
  return n.id === root;
}
export function currentPage(project) {
  return project.pages.find((page) => page.root === project.root);
}
export function nameError(p, name, except) {
  if (!name.trim()) return "Give this page a name.";
  if (name.trim().length > 60) return "Use at most 60 characters.";
  if (
    p.pages.some(
      (page) =>
        page.id !== except &&
        page.name.toLowerCase() === name.trim().toLowerCase(),
    )
  )
    return "That name is already in use.";
  return "";
}
export function copyName(project, source) {
  const used = new Set(project.pages.map((p) => p.name.toLowerCase()));
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? " copy" : " copy " + i;
    const prefix = source
      .slice(0, 60 - suffix.length)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trimEnd();
    const name = prefix + suffix;
    if (!used.has(name.toLowerCase())) return name;
  }
}
export function pageSlug(p, name) {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 90)
      .replace(/^-|-$/g, "") || "page";
  let id = base;
  for (let i = 2; p.pages.some((page) => page.id === id); i++)
    id = base + "-" + i;
  return id;
}
function duplicateTree(p, source, target) {
  function copy(id, parent) {
    const node = p.nodes[id],
      next = crypto.randomUUID();
    const props = { ...node.props };
    if (props.pageId === source.id) props.pageId = target;
    p.nodes[next] = {
      id: next,
      parent,
      type: node.type,
      props,
      children: node.children.map((child) => copy(child, next)),
    };
    return next;
  }
  return copy(source.root, null);
}
export function changePages(p, a) {
  const active = currentPage(p);
  switch (a.type) {
    case "switchPage": {
      const page = p.pages.find((x) => x.id === a.id);
      if (page) p.root = page.root;
      return;
    }
    case "addPage":
    case "duplicatePage": {
      if (nameError(p, a.name) || pageCapacityError(p, a.type)) return;
      const name = a.name.trim(),
        id = pageSlug(p, name);
      let root;
      if (a.type === "duplicatePage") root = duplicateTree(p, active, id);
      else {
        root = crypto.randomUUID();
        const heading = crypto.randomUUID();
        p.nodes[root] = {
          id: root,
          type: "Page",
          parent: null,
          props: { ...blocks.Page.defaults, padding: 20, gap: 16 },
          children: [heading],
        };
        p.nodes[heading] = {
          id: heading,
          type: "Heading",
          parent: root,
          props: { ...blocks.Heading.defaults, text: name },
          children: [],
        };
      }
      p.pages.push({ id, name, root });
      p.root = root;
      return;
    }
    case "renamePage":
      if (!nameError(p, a.name, active.id)) active.name = a.name.trim();
      return;
    case "makeHome": {
      const index = p.pages.findIndex((page) => page.root === p.root);
      if (index > 0) p.pages.unshift(...p.pages.splice(index, 1));
      return;
    }
    case "deletePage": {
      if (p.pages.length <= 1) return;
      for (const id of Object.keys(pageNodes(p))) delete p.nodes[id];
      p.pages = p.pages.filter((x) => x.id !== active.id);
      p.root = p.pages[0].root;
      for (const n of Object.values(p.nodes))
        if (n.props.pageId === active.id) n.props.pageId = p.pages[0].id;
      return;
    }
    case "navigation":
      p.navigation = a.value;
  }
}
