import { movedBlock } from "./model.js";
import { belongs, pageNodes } from "./pages.js";

// Compare against the last message, since several edits can share one timer.
// Immer retains references for untouched nodes and child lists.
export function previewSender() {
  let last, active;
  return function update(project, ready = false) {
    const { root, nodes, pages, navigation } = project;
    const previous = last;
    last = project;
    const samePage = !ready && previous?.root === root;
    const sameTree = samePage && previous.nodes === nodes;
    if (
      samePage &&
      previous.pages === pages &&
      previous.navigation === navigation
    ) {
      if (sameTree) return { type: "selection" };
      const id = movedBlock(previous.nodes, nodes);
      if (id && belongs(project, id)) {
        const parent = nodes[id].parent;
        return {
          type: "move",
          id,
          parent,
          index: nodes[parent].children.indexOf(id),
        };
      }
      // A branch cannot enter or leave the page without changing a child list.
      // Only patch one non-structural edit. Imports and grouped edits
      // take the normal full-page path.
      let changed;
      for (const id of active) {
        if (nodes[id] === previous.nodes[id]) continue;
        if (
          changed ||
          nodes[id]?.children !== previous.nodes[id].children ||
          nodes[id].type !== previous.nodes[id].type ||
          nodes[id].parent !== previous.nodes[id].parent
        ) {
          changed = null;
          break;
        }
        changed = nodes[id];
      }
      if (changed) {
        return { type: "patch", node: changed };
      }
    }
    const visible = pageNodes(project);
    active = Object.keys(visible);
    return {
      type: "update",
      project: { root, nodes: visible, pages, navigation },
      reset: !sameTree,
    };
  };
}
