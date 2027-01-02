import { blocks } from "../blocks/blocks.js";
import { bindings } from "../blocks/logic.js";
export function toCode(
  project,
  id = project.root,
  collect,
  ctx = bindings(project),
  inList = false,
) {
  const node = project.nodes[id],
    def = blocks[node.type],
    p = node.props;
  const children = ctx.children(node);
  const mods = children.filter((c) => blocks[c.type].category === "Style");
  const name = collect?.(node, def.describe(p, mods), [
    ...mods,
    ...children.filter(ctx.attached),
    ...ctx.actions(node),
  ]);
  const variable = ctx.vars.get(p.variable);
  let inner = children
    .filter((c) => !mods.includes(c) && !ctx.attached(c))
    .map((c) =>
      toCode(project, c.id, collect, ctx, inList || node.type === "Repeat"),
    )
    .join("\n");
  if (node.type === "Repeat")
    inner =
      "{" +
      JSON.stringify(ctx.items(node)) +
      ".map((item,index)=><div key={index}>" +
      inner +
      "</div>)}";
  if (node.type === "ShowVariable")
    inner = "{" + JSON.stringify(p.prefix) + "}{" + variable.name + "}";
  let jsx = def.toCode(p, inner, mods, name, inList, ctx.mediaRef);
  const updates = ctx.actions(node).map(({ props: a }) => {
    const setter = ctx.vars.get(a.variable).set;
    const value =
      a.operation === "toggle"
        ? "old => old ? 0 : 1"
        : a.operation === "set"
          ? a.amount
          : "old => old + " + a.amount;
    return setter + "(" + value + ");";
  });
  if (node.type === "Button" && p.pageId)
    updates.push(
      "window.location.hash=" + JSON.stringify("/" + p.pageId) + ";",
    );
  if (updates.length)
    jsx = jsx.replace(
      "<button",
      "<button onClick={()=>{" + updates.join("") + "}}",
    );
  if (node.type === "If")
    return (
      "{" +
      variable.name +
      " " +
      ctx.operators[p.comparison] +
      " " +
      p.threshold +
      " && (" +
      jsx +
      ")}"
    );
  return jsx;
}
