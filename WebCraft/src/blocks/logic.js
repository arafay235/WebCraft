// Shared by the sandbox and the JSX generator. Never evaluate user expressions.
export function bindings(project) {
  const { nodes, root } = project;
  const children = (n) => n.children.map((k) => nodes[k]);
  const vars = new Map();
  function scan(n) {
    const key = n.props.variable;
    if (key !== undefined && (!vars.has(key) || n.type === "MakeVariable")) {
      const index = vars.get(key)?.index ?? vars.size + 1;
      const name = "value" + index;
      vars.set(key, {
        index,
        name,
        set: "setValue" + index,
        value: n.props.initial ?? 0,
        id: n.id,
      });
    }
    children(n).forEach(scan);
  }
  scan(nodes[root]);
  const attached = (n) =>
    ["MakeVariable", "SetVariable", "WhenClicked"].includes(n.type);
  const actions = (n) =>
    children(n)
      .filter((c) => c.type === "WhenClicked")
      .flatMap(children);
  const items = (n) => n.props.items.split("\n").slice(0, 50);
  const operators = {
    "greater than": ">",
    "less than": "<",
    "equal to": "===",
  };
  return { children, vars, attached, actions, items, operators };
}
