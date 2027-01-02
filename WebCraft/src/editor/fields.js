export const options = {
  operation: ["add", "set", "toggle"],
  comparison: ["greater than", "equal to", "less than"],
  direction: ["column", "row"],
  font: ["inherit", "system-ui", "Arial", "Georgia", "monospace", "Verdana"],
  position: ["static", "relative", "absolute", "fixed", "sticky"],
  textAlign: ["start", "center", "end", "justify"],
  alignItems: ["stretch", "flex-start", "center", "flex-end", "baseline"],
  alignSelf: ["auto", "stretch", "flex-start", "center", "flex-end"],
  justifyContent: [
    "flex-start",
    "center",
    "flex-end",
    "space-between",
    "space-around",
    "space-evenly",
  ],
  fit: ["contain", "cover", "fill", "none", "scale-down"],
  level: [1, 2, 3],
};
export const limits = (k) =>
  ({
    initial: [-10000, 10000],
    amount: [-10000, 10000],
    threshold: [-10000, 10000],
    columns: [1, 12],
    size: [1, 200],
    weight: [1, 1000],
    top: [-2000, 2000],
    left: [-2000, 2000],
    width: [0, 3000],
    height: [0, 3000],
  })[k] || [0, 500];
export function blockKind(block) {
  if (typeof block === "string") return block;
  // Older saves can have a Row whose direction was changed to vertical.
  if (block.type === "Row" || block.type === "Column")
    return block.props.direction === "row" ? "Row" : "Column";
  return block.type;
}
export const blockName = (block) =>
  blockKind(block).replace(/([a-z])([A-Z])/g, "$1 $2");

const labels = {
  pageId: "Destination",
  href: "Link URL",
  title: "Map title",
  alt: "Alternative text",
  items: "Items (one per line)",
  level: "Heading level",
  direction: "Direction",
  font: "Typeface",
  size: "Font size (px)",
  weight: "Font weight",
  background: "Background colour",
  width: "Width (px, 0 = auto)",
  height: "Height (px, 0 = auto)",
  left: "Left offset (px)",
  top: "Top offset (px)",
  padding: "Padding (px)",
  margin: "Margin (px)",
  gap: "Gap between blocks (px)",
  position: "Position",
  alignSelf: "Block alignment",
  textAlign: "Text alignment",
  columns: "Number of columns",
  fit: "Image fit",
  thickness: "Border width (px)",
  radius: "Corner radius (px)",
  offset: "Vertical offset (px)",
  blur: "Blur radius (px)",
  prefix: "Text before the value",
  initial: "Starting value",
  comparison: "Comparison",
  threshold: "Compare with",
  operation: "Operation",
};
const textFields = {
  Heading: "Heading text",
  Paragraph: "Paragraph text",
  Link: "Link text",
  Button: "Button label",
  Icon: "Symbol or emoji",
  Text: "Text content",
};
const sources = {
  Image: "Image source",
  Video: "Video source",
  EmbedMap: "Map embed URL",
};
const colourFields = {
  Border: "Border colour",
  Shadow: "Shadow colour",
  Hover: "Text colour on hover",
};
export function fieldLabel(node, k) {
  const { type, props } = node;
  switch (k) {
    case "src":
      return sources[type];
    case "text":
      return textFields[type];
    case "color":
      return colourFields[type] || "Text colour";
    case "background":
      return type === "Hover" ? "Background on hover" : labels.background;
    case "width":
      return type in sources ? "Width (px, 0 = full width)" : labels.width;
    case "variable":
      return type === "MakeVariable" ? "Variable name" : "Variable";
    case "amount":
      return props.operation === "set" ? "New value" : "Amount to add";
    case "alignItems":
      return props.direction === "column"
        ? "Horizontal alignment"
        : "Vertical alignment";
    case "justifyContent":
      return props.direction === "column"
        ? "Vertical distribution"
        : "Horizontal distribution";
    default:
      return labels[k];
  }
}

export function showField(node, key, pageCount) {
  const p = node.props;
  switch (key) {
    case "href":
      return !p.pageId;
    case "pageId":
      return pageCount > 1 || !!p.pageId;
    case "top":
    case "left":
      return p.position !== "static";
    case "amount":
      return p.operation !== "toggle";
    case "alignSelf":
      return !!node.parent;
    case "textAlign":
      return (
        "text" in p || node.type === "List" || node.type === "ShowVariable"
      );
    case "justifyContent":
      return node.type !== "Grid";
    default:
      return true;
  }
}

export const styleLabels = {
  backgroundColor: "background",
  color: "text colour",
  fontFamily: "typeface",
  fontSize: "font size",
  fontWeight: "font weight",
  width: "width",
  height: "height",
  margin: "margin",
  padding: "padding",
  border: "border",
  borderRadius: "corners",
  boxShadow: "shadow",
  "&:hover": "hover colours",
};

export function blockSummary(node) {
  const p = node.props;
  const v = p.variable || "unnamed variable";
  switch (node.type) {
    case "If":
      return v + " " + p.comparison + " " + p.threshold;
    case "MakeVariable":
      return v + " = " + p.initial;
    case "ShowVariable":
      return p.prefix + "{" + v + "}";
    case "SetVariable":
      return p.operation === "toggle"
        ? "Toggle " + v
        : p.operation === "set"
          ? v + " = " + p.amount
          : v + (p.amount < 0 ? " − " : " + ") + Math.abs(p.amount);
    case "WhenClicked":
      return node.children.length === 1
        ? "1 action"
        : node.children.length + " actions";
    case "Repeat": {
      const count = Math.min(50, p.items.split("\n").length);
      return count === 1 ? "1 item" : count + " items";
    }
    case "Grid":
      return p.columns === 1 ? "1 column" : p.columns + " columns";
    case "EmbedMap":
      return p.title || "Map";
    case "Image":
      return p.alt || "No alternative text";
    case "Video":
      return /^data:video\//i.test(p.src)
        ? "Uploaded video"
        : p.src || "No video selected";
    case "Spacer":
      return p.height ? p.height + " px" : "Automatic height";
    case "Font":
      return p.size + " px · " + p.weight;
    case "Border":
      return p.thickness + " px · " + p.color;
    case "Size":
      return [p.width, p.height]
        .map((x) => (x ? x + " px" : "auto"))
        .join(" × ");
    case "Spacing":
      return "Padding " + p.padding + " px · Margin " + p.margin + " px";
    case "Shadow":
      return "Blur " + p.blur + " px · Offset " + p.offset + " px";
    case "Colour":
    case "Hover":
      return p.color + " on " + p.background;
  }
  if (p.direction) return p.direction === "row" ? "Horizontal" : "Vertical";
  if (p.items !== undefined) return p.items.split("\n")[0] || "Empty item";
  return p.text || "Empty text";
}
export const isColor = (k) => ["color", "background"].includes(k);
