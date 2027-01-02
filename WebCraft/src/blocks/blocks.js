import { lake } from "./lake.js";

// Serialized into the sandbox. Keep helpers local to this function.
export function definitions() {
  const catalog = {};
  const sizes = {
    width: 0,
    height: 0,
    padding: 0,
    margin: 0,
    position: "static",
    left: 0,
    top: 0,
    alignSelf: "auto",
    textAlign: "start",
  };
  const font = { size: 18, color: "#152e44", weight: 400, font: "inherit" };
  const layout = {
    direction: "column",
    gap: 12,
    padding: 16,
    alignItems: "stretch",
    justifyContent: "flex-start",
  };
  const px = (x) => x + "px";
  function add(type, category, tag, hint, defaults = {}, container = false) {
    const modifier = category === "Style" || !tag;
    const accepts = container
      ? ["Layout", "Text", "Media", "Style", "State", "Logic"]
      : modifier
        ? []
        : ["Style"];
    const icon = {
      Events: "bolt",
      State: "memory",
      Logic: "branch",
      Layout: "row",
      Text: "text",
      Media: "image",
      Style: "sliders",
    }[category];
    function describe(props, mods = []) {
      const p = { ...catalog[type].defaults, ...props };
      const style = {
        minWidth: 0,
        margin: px(p.margin),
        padding: px(p.padding),
        position: p.position,
        alignSelf: p.alignSelf,
        textAlign: p.textAlign,
      };
      if (p.position !== "static")
        Object.assign(style, { left: px(p.left), top: px(p.top) });
      if (p.width) style.width = px(p.width);
      if (p.height) style.height = px(p.height);
      if (container)
        Object.assign(style, {
          display: "flex",
          flexDirection: p.direction,
          gap: px(p.gap),
          alignItems: p.alignItems,
          justifyContent: p.justifyContent,
        });
      if (type === "Grid") {
        delete style.flexDirection;
        style.display = "grid";
        style.gridTemplateColumns = "repeat(" + p.columns + ", minmax(0, 1fr))";
      }
      if (type === "Card")
        Object.assign(style, {
          backgroundColor: p.background,
          borderRadius: px(p.radius),
          boxShadow: "0 4px 16px #132d441a",
        });
      if (type === "Spacer") style.flexShrink = "0";
      if (p.size)
        Object.assign(style, {
          fontSize: px(p.size),
          fontWeight: p.weight,
          fontFamily: p.font,
          color: p.color,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
        });
      if (type === "Button")
        Object.assign(style, {
          backgroundColor: p.background,
          border: 0,
          borderRadius: px(p.radius),
          cursor: "pointer",
        });
      const attrs = {};
      const webURL = (value) =>
        /^https?:\/\//i.test(value) &&
        (typeof URL.canParse !== "function" || URL.canParse(value));
      if (type === "Link") {
        const href = p.href.trim();
        attrs.href = p.pageId
          ? "#/" + p.pageId
          : webURL(href) || /^(#|mailto:.+|tel:.+)/i.test(href)
            ? href
            : undefined;
      }
      if (category === "Media" && type !== "Icon") {
        const src = p.src.trim();
        attrs.src =
          webURL(src) ||
          (type === "Image" && /^data:image\//i.test(src)) ||
          (type === "Video" &&
            /^data:video\/(mp4|webm|ogg|quicktime);base64,/i.test(src))
            ? src
            : undefined;
        if (!p.width) style.width = "100%";
        style.borderRadius = px(p.radius);
        if (type === "Image") {
          attrs.alt = p.alt;
          style.objectFit = p.fit;
        }
        if (type === "Video") attrs.controls = true;
        if (type === "EmbedMap") {
          attrs.title = p.title;
          attrs.sandbox = "allow-scripts";
          style.border = 0;
        }
      }
      let hover;
      const owners = {};
      for (const m of mods) {
        const v = m.props;
        const rules = {
          Colour: { backgroundColor: v.background, color: v.color },
          Font: {
            fontFamily: v.font,
            fontSize: px(v.size),
            fontWeight: v.weight,
          },
          Size: {
            width: v.width ? px(v.width) : "auto",
            height: v.height ? px(v.height) : "auto",
          },
          Spacing: { padding: px(v.padding), margin: px(v.margin) },
          Border: {
            border: v.thickness + "px solid " + v.color,
            borderRadius: px(v.radius),
          },
          Shadow: {
            boxShadow: "0 " + px(v.offset) + " " + px(v.blur) + " " + v.color,
          },
          Hover: {
            "&:hover": { backgroundColor: v.background, color: v.color },
          },
        }[m.type];
        for (const [key, value] of Object.entries(rules)) {
          owners[key] = m.id;
          if (key === "&:hover") hover = value;
          else style[key] = value;
        }
      }
      return {
        tag: type === "Heading" ? "h" + p.level : tag,
        attrs,
        style,
        hover,
        owners,
        text: p.text,
        items: type === "Repeat" ? undefined : p.items?.split("\n"),
      };
    }
    function render(props, mods) {
      const d = describe(props, mods),
        el = document.createElement(d.tag);
      Object.assign(el.style, d.style);
      for (const [key, value] of Object.entries(d.attrs))
        if (value !== undefined) el.setAttribute(key, value);
      if (d.text) el.textContent = d.text;
      for (const item of d.items || [])
        el.append(
          Object.assign(document.createElement("li"), { textContent: item }),
        );
      if (d.hover) {
        el.onmouseenter = () => Object.assign(el.style, d.hover);
        el.onmouseleave = () =>
          Object.assign(el.style, {
            color: d.style.color || "",
            backgroundColor: d.style.backgroundColor || "",
          });
      }
      return el;
    }
    function toCode(
      props,
      children = "",
      mods = [],
      className,
      inList = false,
      mediaRef,
    ) {
      if (modifier) return "";
      const d = describe(props, mods),
        quote = JSON.stringify;
      let open =
        "<" +
        d.tag +
        (className
          ? ' className="' + className + '"'
          : " style={" + quote(d.style) + "}");
      for (const [key, value] of Object.entries(d.attrs))
        if (value !== undefined) {
          const source = key === "src" && mediaRef ? mediaRef(value) : null;
          open += " " + key + "={" + (source || quote(value)) + "}";
        }
      if (d.tag === "img") return open + " />";
      const body = d.items
        ? d.items.map((x) => "<li>{" + quote(x) + "}</li>").join("")
        : d.text !== undefined
          ? inList
            ? d.text
                .split("{{item}}")
                .map((part) => "{" + quote(part) + "}")
                .join("{item}")
            : "{" + quote(d.text) + "}"
          : children;
      return open + ">" + body + "</" + d.tag + ">";
    }
    catalog[type] = {
      category,
      icon,
      hint,
      container,
      accepts,
      defaults: modifier ? defaults : { ...sizes, ...defaults },
      describe,
      render,
      toCode,
    };
  }
  for (const [type, tag, hint] of [
    ["Page", "main", "Create a new page"],
    ["Section", "section", "Group a topic on the page"],
    ["Row", "div", "Place blocks side by side"],
    ["Column", "div", "Stack blocks vertically"],
    ["Grid", "div", "Arrange blocks in equal columns"],
    ["Card", "div", "Group content on a raised surface"],
  ]) {
    const props = { ...layout };
    if (type === "Row") props.direction = "row";
    if (type === "Grid") {
      delete props.direction;
      props.columns = 2;
    }
    if (type === "Card")
      Object.assign(props, { background: "#ffffff", radius: 12 });
    add(type, "Layout", tag, hint, props, true);
  }
  add("Spacer", "Layout", "div", "Leave an empty gap", { height: 32 });
  add("Text", "Text", "p", "Write a short line", {
    text: "Hello, world!",
    ...font,
    weight: 600,
  });
  add("Heading", "Text", "h1", "Start a section with a title", {
    text: "About me",
    level: 1,
    ...font,
    size: 32,
    weight: 700,
  });
  add("Paragraph", "Text", "p", "Write a longer description", {
    text: "Tell your story here.",
    ...font,
  });
  add("Link", "Text", "a", "Open a page, website or email link", {
    text: "Visit my site",
    href: "https://example.com",
    pageId: "",
    ...font,
    color: "#175bb5",
  });
  add("List", "Text", "ul", "Create one bullet per line", {
    items: "Design\nPhotography",
    ...font,
    padding: 24,
  });
  add("Button", "Text", "button", "Run an action or open another page", {
    text: "Get started",
    pageId: "",
    ...font,
    background: "#115e59",
    color: "#ffffff",
    padding: 12,
    radius: 8,
  });
  add("Image", "Media", "img", "Show a picture with alternative text", {
    src: "",
    alt: "Mountain lake",
    height: 164,
    radius: 10,
    fit: "cover",
  });
  add("Video", "Media", "video", "Play an uploaded video or a video URL", {
    src: "",
    height: 220,
    radius: 8,
  });
  add("Icon", "Media", "span", "Display a symbol or emoji", {
    text: "★",
    ...font,
    size: 32,
  });
  add("EmbedMap", "Media", "iframe", "Paste a map embed URL", {
    src: "https://www.openstreetmap.org/export/embed.html",
    title: "Map",
    height: 260,
    radius: 8,
  });
  for (const [type, hint, props] of [
    [
      "Colour",
      "Set background and text colours",
      { color: "#152e44", background: "#e2f4ff" },
    ],
    [
      "Font",
      "Change typeface, weight and size",
      { font: "system-ui", size: 20, weight: 600 },
    ],
    ["Size", "Override width and height", { width: 200, height: 100 }],
    ["Spacing", "Adjust outer and inner space", { padding: 16, margin: 8 }],
    [
      "Border",
      "Add a border and round the corners",
      { thickness: 2, color: "#198c83", radius: 8 },
    ],
    [
      "Shadow",
      "Add depth beneath the block",
      { blur: 16, offset: 4, color: "#b7c4cf" },
    ],
    [
      "Hover",
      "Change colours on hover",
      { background: "#115e59", color: "#ffffff" },
    ],
  ])
    add(type, "Style", null, hint, props);

  add("MakeVariable", "State", null, "Create a number for this page", {
    variable: "likes",
    initial: 0,
  });
  add("ShowVariable", "State", "span", "Show a variable’s current value", {
    variable: "likes",
    prefix: "Likes: ",
    ...font,
  });
  add(
    "WhenClicked",
    "Events",
    null,
    "Run actions when a button is clicked",
    {},
  );
  add("SetVariable", "State", null, "Add, set or toggle a number", {
    variable: "likes",
    operation: "add",
    amount: 1,
  });
  add(
    "If",
    "Logic",
    "div",
    "Show blocks when a condition is true",
    { ...layout, variable: "likes", comparison: "greater than", threshold: 0 },
    true,
  );
  add(
    "Repeat",
    "Logic",
    "div",
    "Repeat blocks once per line",
    { ...layout, items: "Design\nCode" },
    true,
  );
  catalog.Button.accepts.push("Events");
  catalog.WhenClicked.accepts = ["State"];
  return catalog;
}
export const blocks = definitions();
blocks.Image.defaults.src = lake;
