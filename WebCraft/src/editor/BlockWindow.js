import { createElement as h, useLayoutEffect, useRef, useState } from "react";

// Groups share the bar, border and spacing measurements used by the workbench.
// Each child includes its following gap. Containers also include the first gap.
export function measureBranch(children, row = null) {
  const size = {
    leaves: Number(row === false),
    rows: Number(row === true && children.length > 0),
    empty: Number(row === true && !children.length),
  };
  for (const child of children) {
    size.leaves += child.size.leaves;
    size.rows += child.size.rows;
    size.empty += child.size.empty;
  }
  return size;
}
function count({ leaves, rows, empty }) {
  return leaves + rows + empty;
}

function BlockWindow({ height, selected, children }) {
  const host = useRef(null);
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  useLayoutEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      {
        root: host.current.closest(".canvas"),
        rootMargin: "1100px 0px",
      },
    );
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const show = selected || focused || visible;
  return h(
    "div",
    {
      ref: host,
      className: "blockWindow",
      style: show ? undefined : { height },
      onFocus: () => setFocused(true),
      onBlur: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      },
    },
    show ? children : null,
  );
}

export function blockGroups(children, gaps, size) {
  const elements = (group, start) =>
    group.flatMap((c, i) => [c.element, gaps[start + i + 1]]);
  if (count(size) < 80 || children.length < 2) return elements(children, 0);
  const groups = [];
  let start = 0;
  while (start < children.length) {
    let end = start,
      length = 0;
    while (end < children.length && length < 24) {
      const next = count(children[end].size);
      if (next >= 24 && length) break;
      length += next;
      end++;
    }
    const group = children.slice(start, end);
    const content = elements(group, start);
    if (length >= 80) {
      // A large single subtree handles its own groups.
      groups.push(...content);
    } else {
      const { leaves, rows, empty } = measureBranch(group);
      const height =
        "calc(" +
        leaves +
        " * var(--leaf-size) + " +
        rows +
        " * var(--row-size) + " +
        empty +
        " * var(--empty-size))";
      groups.push(
        h(
          BlockWindow,
          {
            key: "window:" + start,
            height,
            selected: group.some((c) => c.containsSelection),
          },
          ...content,
        ),
      );
    }
    start = end;
  }
  return groups;
}
