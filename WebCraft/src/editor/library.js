import { blockName } from "./fields.js";
import { MAX_DEPTH, MAX_BLOCKS, pageNodes } from "./pages.js";
import { blocks } from "../blocks/blocks.js";
import { reason } from "./model.js";
import { parseProject, projectData } from "../codegen/files.js";

const storageKey = "webcraft.library.v1";
export function capture(project, id) {
  const n = project.nodes[id];
  return {
    type: n.type,
    props: { ...n.props },
    children: n.children.map((child) => capture(project, child)),
  };
}

// Build a separate candidate so a rejected paste never changes the active tree.
export function place(project, selected, entry, duplicate = false) {
  const { nodes, root } = project;
  const source = nodes[selected];
  const type = entry.type;
  let target = source;
  if (duplicate) target = nodes[source.parent];
  else if (type === "MakeVariable") target = nodes[root];
  else if (reason(project, undefined, selected, type))
    target = nodes[source.parent];
  const problem = reason(project, undefined, target?.id, type);
  if (problem) throw Error(problem);
  const map = { ...nodes };
  let count = Object.keys(map).length;
  function clone(item, parent, depth) {
    if (++count > MAX_BLOCKS || depth > MAX_DEPTH)
      throw Error("This would exceed the project size limit.");
    const id = crypto.randomUUID();
    const n = (map[id] = {
      id,
      parent,
      type: item.type,
      props: { ...item.props },
      children: [],
    });
    if (
      n.props.pageId &&
      !project.pages.some((page) => page.id === n.props.pageId)
    )
      throw Error("This block links to a page missing from this project.");
    if (item.type === "MakeVariable") {
      const names = new Set(
        Object.values(pageNodes(project))
          .filter((c) => c.type === "MakeVariable")
          .map((c) => c.props.variable),
      );
      let i = 2;
      while (names.has(n.props.variable))
        n.props.variable = item.props.variable + i++;
    }
    n.children = item.children.map((c) => clone(c, id, depth + 1));
    return id;
  }
  const id = clone(entry, target.id, 0);
  const children = [...target.children];
  const index =
    target.id === source.parent
      ? children.indexOf(selected) + 1
      : children.length;
  children.splice(index, 0, id);
  map[target.id] = { ...target, children };
  const result = parseProject(projectData({ ...project, nodes: map }));
  return { type: "import", project: result, selected: id };
}

export function library(store, dispatch, storage, notice) {
  let saved = [];
  try {
    const data = JSON.parse(storage?.getItem(storageKey) || "[]");
    if (Array.isArray(data))
      saved = data.filter(
        (v) =>
          typeof v?.name === "string" && Object.hasOwn(blocks, v?.entry?.type),
      );
  } catch {
    notice("Could not read saved blocks.");
  }
  const ui = (patch) => store.setState(patch);
  ui({ library: saved, clipboard: null, folded: [] });
  function save(list) {
    try {
      storage.setItem(storageKey, JSON.stringify(list));
    } catch {
      notice("Storage is full or unavailable. Saved blocks are unchanged.");
      return false;
    }
    ui({ library: list });
    return true;
  }
  return function command(action, item) {
    const { project, selected, library, clipboard } = store.getState();
    if (action === "remove") {
      if (confirm("Remove " + item.name + " from Saved blocks?"))
        save(library.filter((x) => x !== item));
      return;
    }
    if (action === "paste" || action === "reuse" || action === "duplicate") {
      const entry =
        action === "duplicate"
          ? capture(project, selected)
          : item?.entry || clipboard;
      if (!entry) return;
      try {
        dispatch(place(project, selected, entry, action === "duplicate"));
        notice(
          blockName(entry) +
            (action === "duplicate" ? " duplicated" : " inserted") +
            " · Undo available",
        );
      } catch (e) {
        notice(e.name === "ZodError" ? "Invalid saved block." : e.message);
      }
      return;
    }
    if (selected === project.root)
      return notice("Select a block inside the page first.");
    const entry = capture(project, selected);
    if (action === "copy") {
      ui({ clipboard: entry });
      notice(blockName(entry) + " copied. Select a destination and paste.");
    }
    if (action === "save") {
      const name = prompt(
        "Name this reusable block",
        (entry.props.text || entry.props.alt || blockName(entry)).slice(0, 50),
      )?.trim();
      if (name && save([{ name: name.slice(0, 60), entry }, ...library])) {
        ui({
          category: "Saved",
          query: "",
          side: "inventory",
          pane: "blocks",
          focus: false,
        });
        notice("Saved to this browser.");
      }
    }
  };
}
