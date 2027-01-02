import { encodeDraft, storedNode } from "./mediaCache.js";
// The controller replaces edited nodes rather than mutating them. Reuse the
// exact JSON of unchanged nodes across edits, page changes, undo and redo.
// Every write remains a complete synchronous snapshot with references for cached uploads.
export function saveEncoder(initialNodes) {
  const entries = new WeakMap();
  let previous, encoded;
  function entry(id, node) {
    let text = entries.get(node);
    if (!text) {
      text = JSON.stringify(id) + ":" + JSON.stringify(storedNode(node));
      entries.set(node, text);
    }
    return text;
  }
  // Prepare part of the first snapshot during idle time. The first save can
  // interrupt at any point and fill in any missing entries synchronously.
  if (initialNodes && typeof requestIdleCallback === "function") {
    let ids,
      index = 0;
    function prepare(deadline) {
      if (previous) return;
      ids ??= Object.keys(initialNodes);
      if (ids.length < 100) return;
      const end = Math.min(index + 120, ids.length);
      while (index < end && deadline.timeRemaining() > 1) {
        const id = ids[index++];
        entry(id, initialNodes[id]);
      }
      if (index < ids.length) requestIdleCallback(prepare);
    }
    requestIdleCallback(prepare);
  }
  return (project) => {
    const { nodes } = project;
    if (nodes !== previous) {
      const ids = Object.keys(nodes);
      if (ids.length < 100) {
        previous = encoded = undefined;
        return encodeDraft(project);
      }
      encoded = "{" + ids.map((id) => entry(id, nodes[id])).join(",") + "}";
      previous = nodes;
    }
    return (
      "{" +
      Object.keys(project)
        .map(
          (key) =>
            JSON.stringify(key) +
            ":" +
            (key === "nodes" ? encoded : JSON.stringify(project[key])),
        )
        .join(",") +
      "}"
    );
  };
}
