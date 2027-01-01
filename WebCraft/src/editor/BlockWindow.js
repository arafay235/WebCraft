import {
  createElement as h,
  memo,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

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

function elements(group, start, slot) {
  return group.flatMap((c, i) => [c.element, slot(start + i + 1)]);
}
// Keep the selected group mounted so programmatic selection can scroll to
// it immediately. Keyboard focus must also survive scrolling away.
export function useRowWindow(height, selected) {
  const host = useRef(null);
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  useLayoutEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      {
        root: host.current.closest(".canvas, .outline"),
        rootMargin: "1100px 0px",
      },
    );
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const show = visible || focused || selected;
  return [
    show,
    {
      ref: host,
      style: show ? undefined : { height },
      onFocus: () => setFocused(true),
      onBlur: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      },
    },
  ];
}
const BlockWindow = memo(
  function BlockWindow({ height, group, start, slot }) {
    const [show, props] = useRowWindow(
      height,
      group.some((c) => c.containsSelection),
    );
    return h(
      "div",
      { ...props, className: "blockWindow" },
      show ? elements(group, start, slot) : null,
    );
  },
  (a, b) =>
    a.start === b.start &&
    a.group.length === b.group.length &&
    a.group.every((row, i) => row === b.group[i]),
);

export function blockGroups(children, slot, size) {
  if (count(size) < 80 || children.length < 2)
    return elements(children, 0, slot);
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
    if (length >= 80) {
      // A large single subtree handles its own groups.
      groups.push(...elements(group, start, slot));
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
        h(BlockWindow, {
          key: "window:" + start,
          height,
          group,
          start,
          slot,
        }),
      );
    }
    start = end;
  }
  return groups;
}
