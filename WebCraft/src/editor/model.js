import { blockName } from "./fields.js";
import { saveEncoder } from "./encodeSave.js";
import {
  MAX_DEPTH,
  MAX_BLOCKS,
  pageNodes,
  belongs,
  changePages,
} from "./pages.js";
import { blocks } from "../blocks/blocks.js";
export const key = "webcraft.starter.v1";
export function initial() {
  const nodes = {};
  function add(id, type, parent, props) {
    nodes[id] = {
      id,
      type,
      parent,
      children: [],
      props: { ...blocks[type].defaults, ...props },
    };
    if (parent) nodes[parent].children.push(id);
  }
  add("page", "Page", null, { padding: 20, gap: 16 });
  add("photo", "Image", "page", {});
  add("intro", "Row", "page", { direction: "column", padding: 0, gap: 7 });
  add("title", "Text", "intro", {
    text: "A world of my own",
    size: 26,
    weight: 750,
  });
  add("copy", "Text", "intro", {
    text: "Welcome to my first website, built one block at a time.",
    size: 15,
    color: "#536b80",
    weight: 400,
  });
  return {
    version: 2,
    name: "My first site",
    root: "page",
    nodes,
    pages: [{ id: "home", name: "Home", root: "page" }],
    navigation: true,
  };
}
export function reason(project, id, parent, kind) {
  const { nodes, root } = project;
  if (id === root) return "The page stays at the top.";
  if (kind && project.pages && Object.keys(nodes).length >= MAX_BLOCKS)
    return "This project has reached the " + MAX_BLOCKS + " block limit.";
  const target = nodes[parent];
  if (
    !target ||
    !belongs(project, parent) ||
    (id && nodes[id] && !belongs(project, id))
  )
    return "Choose a block on the current page.";
  let depth = 0;
  for (let n = target; n; n = nodes[n.parent]) {
    if (n.id === id) return "A block cannot go inside itself.";
    depth++;
  }
  // A move must leave every descendant within the import depth limit.
  function exceedsLimit(key, level) {
    return (
      level > MAX_DEPTH ||
      nodes[key].children.some((child) => exceedsLimit(child, level + 1))
    );
  }
  if (depth > MAX_DEPTH || (!kind && nodes[id] && exceedsLimit(id, depth)))
    return "Keep nested blocks within " + MAX_DEPTH + " levels.";

  const type = kind || nodes[id]?.type,
    source = blocks[type];
  if (type === "MakeVariable")
    return parent === root ? "" : "Place variables on the page.";
  if (type === "SetVariable" || target.type === "WhenClicked")
    return type === "SetVariable" && target.type === "WhenClicked"
      ? ""
      : "Put Set Variable inside When Clicked.";
  if (type === "WhenClicked" && target.type !== "Button")
    return "Attach When Clicked to a Button.";
  const containsRepeat = (k) =>
    nodes[k].type === "Repeat" || nodes[k].children.some(containsRepeat);
  for (let t = target; t; t = nodes[t.parent])
    if (
      t.type === "Repeat" &&
      (type === "Repeat" || (nodes[id] && containsRepeat(id)))
    )
      return "Keep repeat lists separate.";

  if (!source || !blocks[target.type].accepts.includes(source.category))
    return target.type === "Button"
      ? "A Button accepts styles and When Clicked."
      : blockName(target) +
          " cannot contain " +
          (source ? blockName(type) : "this block") +
          ". Choose a container.";
  return "";
}
// Associate an exact pair of snapshots with its one changed location. Weak
// keys let undo history expire normally. A skipped edit cannot match a pair.
const moves = new WeakMap();
function rememberMove(from, to, id) {
  if (!moves.has(from)) moves.set(from, new WeakMap());
  moves.get(from).set(to, id);
}
export function movedBlock(from, to) {
  return moves.get(from)?.get(to);
}

// Moves only change the source and destination lists and, when crossing
// containers, the moved block. Validate against the current snapshot and
// copy those records directly to keep drag/drop independent of other pages.
function moveChanges(p, { id, parent, index }) {
  if (!belongs(p, id) || reason(p, id, parent)) return null;
  const node = p.nodes[id],
    from = p.nodes[node.parent],
    to = p.nodes[parent];
  const at = from.children.indexOf(id);
  index = Math.max(
    0,
    Math.min(index ?? to.children.length, to.children.length),
  );
  if (from === to) {
    // Either gap touching the original block leaves it in place.
    if (at < index) index--;
    if (at === index) return null;
  }
  const before = from.children.slice();
  before.splice(at, 1);
  const after = from === to ? before : to.children.slice();
  after.splice(index, 0, id);
  const changes = { [from.id]: { ...from, children: before } };
  if (from !== to) {
    changes[to.id] = { ...to, children: after };
    changes[id] = { ...node, parent };
  }
  return changes;
}
export function change(p, a) {
  if (a.type === "move") {
    Object.assign(p.nodes, moveChanges(p, a));
    return;
  }
  if (
    [
      "switchPage",
      "addPage",
      "duplicatePage",
      "renamePage",
      "deletePage",
      "makeHome",
      "navigation",
    ].includes(a.type)
  )
    return changePages(p, a);
  if (a.type === "add" && (!a.id || a.id in p.nodes)) return;
  if (["setProp", "delete"].includes(a.type) && !belongs(p, a.id)) return;
  const nodes = p.nodes,
    n = nodes[a.id];
  if (a.type === "rename") {
    p.name = a.value;
    return;
  }
  if (a.type === "setMedia") {
    if (!belongs(p, a.id) || n.type !== a.kind) return;
    n.props.src = a.src;
    if (n.type === "Image" && n.props.alt === "Mountain lake")
      n.props.alt = a.alt;
    return;
  }
  if (a.type === "setProp") {
    if (!Object.hasOwn(n.props, a.key)) return;
    if (n.type === "MakeVariable" && a.key === "variable") {
      if (
        Object.values(pageNodes(p)).some(
          (x) =>
            x !== n &&
            x.type === "MakeVariable" &&
            x.props.variable === a.value,
        )
      )
        return;
      const previous = n.props.variable;
      for (const x of Object.values(pageNodes(p)))
        if (x.props.variable === previous) x.props.variable = a.value;
    }
    if (a.key === "pageId" && a.value && !p.pages.some((x) => x.id === a.value))
      return;
    n.props[a.key] = a.value;
    return;
  }
  if (a.type === "delete") {
    if (!n || !n.parent) return;
    const siblings = nodes[n.parent].children;
    siblings.splice(siblings.indexOf(n.id), 1);
    function remove(id) {
      nodes[id].children.forEach(remove);
      delete nodes[id];
    }
    remove(a.id);
    return;
  }
  if (reason(p, a.id, a.parent, a.kind)) return;
  const list = nodes[a.parent].children;
  const index = a.index ?? list.length;
  if (a.type === "add") {
    nodes[a.id] = {
      id: a.id,
      type: a.kind,
      parent: a.parent,
      children: [],
      props: { ...blocks[a.kind].defaults },
    };

    const props = nodes[a.id].props;
    if (a.src && (a.kind === "Image" || a.kind === "Video")) {
      props.src = a.src;
      if (a.kind === "Image") props.alt = a.alt;
    }
    const vars = nodes[p.root].children
      .map((k) => nodes[k])
      .filter((x) => x.type === "MakeVariable")
      .map((x) => x.props.variable);
    if (a.kind === "MakeVariable") {
      let i = 2;
      while (vars.includes(props.variable)) props.variable = "count" + i++;
    } else if ("variable" in props && vars.length) props.variable = vars.at(-1);
  } else return;
  list.splice(index, 0, a.id);
}
export function controller(store, produce, storage) {
  const encodeSave = saveEncoder(store.getState().project.nodes);
  let past = [],
    future = [],
    last = "",
    time = 0;
  function dispatch(action) {
    const a = { ...action };
    let { project, selected } = store.getState();
    if (a.type === "select") {
      if (belongs(project, a.value)) store.setState({ selected: a.value });
      return;
    }
    if (a.type === "undo" || a.type === "redo") {
      const back = a.type === "undo",
        from = back ? past : future;
      if (!from.length) return;
      const entry = from.pop();
      (back ? future : past).push(entry);
      ({ project, selected } = back ? entry.before : entry.after);
      last = "";
    } else {
      if (a.type === "add") a.id = crypto.randomUUID();

      let next;
      if (a.type === "move") {
        const changes = moveChanges(project, a);
        if (!changes) return;
        next = { ...project, nodes: { ...project.nodes, ...changes } };
        rememberMove(project.nodes, next.nodes, a.id);
        rememberMove(next.nodes, project.nodes, a.id);
      } else if (a.type === "import") next = a.project;
      else next = produce(project, (draft) => change(draft, a));
      if (
        project === next ||
        (a.type === "import" &&
          JSON.stringify(project) === JSON.stringify(next))
      )
        return;
      const group =
        a.type === "setProp"
          ? a.id + ":" + a.key
          : a.type === "rename"
            ? "name"
            : "";
      if (
        a.type !== "switchPage" &&
        (!group || last !== group || Date.now() - time > 650)
      )
        past.push({ before: { project, selected } });
      time = Date.now();
      last = group;
      if (past.length > 60) past.shift();
      if (a.type !== "switchPage") future = [];
      if (a.type === "import") selected = a.selected ?? a.project.root;
      if (a.type === "add" || a.type === "move" || a.type === "setMedia")
        selected = a.id;
      if (a.type === "delete") selected = project.nodes[a.id].parent;
      project = next;
      if (!belongs(project, selected)) selected = project.root;
      if (a.type !== "switchPage") past.at(-1).after = { project, selected };
    }
    let saveIssue = "";
    try {
      storage.setItem(key, encodeSave(project));
    } catch {
      saveIssue = storage?.issue || "unavailable";
    }
    store.setState({
      project,
      selected: belongs(project, selected) ? selected : project.root,
      undo: !!past.length,
      redo: !!future.length,
      saved: !saveIssue,
      saveIssue,
    });
  }
  return dispatch;
}
