import { movedBlock } from "./model.js";
import { blockName, blockKind } from "./fields.js";
import { blocks } from "../blocks/blocks.js";
export const categories = [
  "Layout",
  "Text",
  "Style",
  "Media",
  "Events",
  "State",
  "Logic",
];
export const levels = {
  Layout: 0,
  Text: 0,
  Style: 1,
  Media: 2,
  Events: 3,
  State: 3,
  Logic: 3,
};
export const quests = [
  "Profile card",
  "Style your card",
  "Add an image",
  "Like counter",
];
const html =
  "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/";
const css = "https://developer.mozilla.org/en-US/docs/Web/CSS";
const layout =
  "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout";
const state = "https://react.dev/reference/react/useState";
const events = "https://react.dev/learn/responding-to-events";

// Inventory tips describe what adding a block does. Help explains what to edit once it is on the page.
const help = {
  Page: [
    "This block holds the current page. Change its layout here. Use the page menu above the workbench to add or switch pages.",
    layout,
  ],
  Section: [
    "Group related content here. Add a heading so readers know what this section covers.",
    html + "section",
  ],
  Row: [
    "A row lays out its children side by side. Change Direction to Vertical to make it a column.",
    layout,
  ],
  Column: [
    "A column stacks its children from top to bottom. Change Direction to Horizontal to make it a row.",
    layout,
  ],
  Grid: [
    "Choose the number of equal columns. Blocks fill each row in order, then wrap to the next row.",
    layout,
  ],
  Card: [
    "Place related blocks inside this card. Its background, rounded corners and shadow help group them visually.",
    layout,
  ],
  Spacer: [
    "Set the height for a vertical gap or the width for a horizontal gap. For equal spacing between all blocks, use the parent’s gap setting.",
    layout,
  ],
  Text: [
    "Write a short piece of text. Double-click it in World view to edit it directly.",
    html + "p",
  ],
  Heading: [
    "Choose H1 for the main title, H2 for a section or H3 for a subsection. Font size controls how large the heading looks.",
    html + "Heading_Elements",
  ],
  Paragraph: [
    "Write a paragraph of body text. In World view, double-click to edit and press Shift+Enter for a line break.",
    html + "p",
  ],
  Link: [
    "Enter a URL, such as https://example.com or mailto:hello@example.com. With multiple pages you can also choose a destination. External links open in the exported site.",
    html + "a",
  ],
  List: [
    "Each line becomes a bullet point. To repeat a group of blocks for each line, use Repeat instead.",
    html + "ul",
  ],
  Button: [
    "Attach When Clicked to run actions. To visit another page, choose a destination after adding a second page.",
    html + "button",
  ],
  Image: [
    "Upload or drop a picture, or paste its URL. Describe meaningful images with alternative text. Leave it empty for decoration.",
    html + "img",
  ],
  Video: [
    "Upload or drop a video, or paste a direct video URL. The browser supplies playback controls.",
    html + "video",
  ],
  Icon: [
    "Enter an emoji or symbol. Font size changes its size. Some emoji keep their original colours.",
    html + "span",
  ],
  EmbedMap: [
    "Paste the URL from the map provider’s embed code. Add a title for screen readers. You can interact with the map on the exported site.",
    html + "iframe",
  ],
  Colour: [
    "Change the background and text colours of the attached block. A child with its own text colour keeps that colour.",
    css,
  ],
  Font: [
    "Set the typeface, size and weight. A later Font block on the same element takes priority.",
    css,
  ],
  Size: [
    "Override the block’s width and height in pixels. Use 0 for automatic sizing.",
    css,
  ],
  Spacing: [
    "Padding adds space inside the block. Margin adds space outside it.",
    css,
  ],
  Border: [
    "Set the outline width and colour. The corner radius controls how round the corners look.",
    css,
  ],
  Shadow: [
    "A shadow appears behind the block. Increase the vertical offset to move it down or the blur radius to soften its edges.",
    css,
  ],
  Hover: [
    "These colours apply while the pointer is over the block. Moving away restores the normal colours.",
    css,
  ],
  MakeVariable: [
    "Give this number a unique name on this page and choose a starting value. Renaming it updates the blocks that refer to it.",
    state,
  ],
  ShowVariable: [
    "Display the current number. Text before the value stays the same when the number changes.",
    state,
  ],
  WhenClicked: [
    "Attach this event to a Button and put Set Variable actions inside. Each click runs those actions in order.",
    events,
  ],
  SetVariable: [
    "Add changes the number by an amount. Set replaces it. Toggle changes zero to one and any other number to zero.",
    state,
  ],
  If: [
    "Choose a variable, comparison and number. The blocks inside appear only while the comparison is true.",
    "https://react.dev/learn/conditional-rendering",
  ],
  Repeat: [
    "Each of the first 50 lines creates a copy of the blocks inside. Use {{item}} in the text to show the current line.",
    "https://react.dev/learn/rendering-lists",
  ],
};
export function blockHelp(node) {
  const [text, url] = help[blockKind(node)];
  return { text, url };
}

export function progress({ nodes, root }) {
  const all = [];
  function walk(id) {
    const node = nodes[id];
    all.push(node);
    for (const child of node.children) walk(child);
  }
  walk(root);
  const children = (n, type) =>
    n ? n.children.map((k) => nodes[k]).filter((c) => c.type === type) : [];
  const cards = all.filter((n) => n.type === "Card");
  const has = (n, type) => children(n, type).length > 0;
  const profile = (c) =>
    children(c, "Heading").some(
      (h) => h.props.text.trim() && h.props.text.trim() !== "About me",
    );
  // Keep the styling and image tasks on the same profile card.
  // Each criterion contributes once even when a card has duplicate children.
  function score(card) {
    let value = 0;
    for (const id of card.children) {
      const { type, props } = nodes[id];
      if (type === "Heading") {
        value |= 4;
        if (props.text.trim() && props.text.trim() !== "About me") value |= 16;
      } else if (type === "Paragraph") value |= 8;
      else if (type === "Colour") value |= 2;
      else if (type === "Image") value |= 1;
    }
    return value;
  }
  let card,
    best = -1;
  for (const c of cards) {
    const value = score(c);
    if (value > best) {
      best = value;
      card = c;
    }
  }
  const heading = children(card, "Heading")[0];
  const declared = new Set(
    children(nodes[root], "MakeVariable").map((v) => v.props.variable),
  );
  const displayed = new Set(
    all
      .filter(
        (n) => n.type === "ShowVariable" && declared.has(n.props.variable),
      )
      .map((n) => n.props.variable),
  );
  const step = (kind, parent, text, edit) => ({ kind, parent, text, edit });
  function counter() {
    if (!declared.size)
      return step("MakeVariable", root, "Add a variable for the count.");
    if (!displayed.size)
      return step("ShowVariable", root, "Display your variable.");
    const buttons = all.filter((n) => n.type === "Button");
    if (!buttons.length)
      return step("Button", root, "Add a Button for the counter.");
    let correction, empty;
    for (const button of buttons) {
      const events = children(button, "WhenClicked");
      if (!events.length) continue;
      empty ??= events[0];
      const actions = events.flatMap((e) => children(e, "SetVariable"));
      // Every handler runs. A later set or a second increment can cancel the intended +1.
      const groups = new Map();
      for (const action of actions) {
        const name = action.props.variable;
        if (!displayed.has(name)) continue;
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(action);
      }
      for (const group of groups.values()) {
        if (
          group.every((a) => a.props.operation === "add") &&
          group.reduce((sum, a) => sum + a.props.amount, 0) === 1
        )
          return null;
        if (group.length > 1) {
          const extra = group.at(-1);
          correction = step(
            "SetVariable",
            extra.parent,
            "Several actions change this number. Keep one that adds 1.",
            extra.id,
          );
        }
      }
      if (actions.length)
        correction ??= step(
          "SetVariable",
          actions[0].parent,
          "Match the displayed variable and add 1.",
          actions[0].id,
        );
    }
    if (correction) return correction;
    if (empty) return step("SetVariable", empty.id, "Add 1 on each click.");
    return step(
      "WhenClicked",
      buttons[0].id,
      "Attach When Clicked to the Button.",
    );
  }
  return [
    !card
      ? step("Card", root, "Add a Card to the page.")
      : !heading
        ? step("Heading", card.id, "Put a Heading inside your Card.")
        : !profile(card)
          ? step(
              "Heading",
              card.id,
              "Change the heading to your name.",
              heading.id,
            )
          : !has(card, "Paragraph")
            ? step("Paragraph", card.id, "Add a Paragraph to the same Card.")
            : null,
    !card
      ? step("Card", root, "Add a Card.")
      : !has(card, "Colour")
        ? step("Colour", card.id, "Attach Colour to your Card.")
        : null,
    !card
      ? step("Card", root, "Add a Card.")
      : !has(card, "Image")
        ? step("Image", card.id, "Place an Image inside the Card.")
        : null,
    counter(),
  ];
}
const prefKey = "webcraft.preferences";
export function preferences() {
  const base = { day: false, muted: true, free: true, earned: [] };
  try {
    const data = JSON.parse(localStorage.getItem(prefKey));
    const earned = new Set(Array.isArray(data?.earned) ? data.earned : []);
    if (earned.has("Add a portrait")) earned.add("Add an image");
    return {
      day: typeof data?.day === "boolean" ? data.day : base.day,
      free: typeof data?.free === "boolean" ? data.free : base.free,
      muted: typeof data?.muted === "boolean" ? data.muted : base.muted,
      earned: quests.filter((q) => earned.has(q)),
    };
  } catch {
    return base;
  }
}
let audio;
function snap() {
  try {
    audio ??= new AudioContext();
    const tone = audio.createOscillator(),
      volume = audio.createGain(),
      now = audio.currentTime;
    tone.frequency.setValueAtTime(650, now);
    tone.frequency.exponentialRampToValueAtTime(180, now + 0.06);
    volume.gain.setValueAtTime(0.07, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(now + 0.08);
  } catch {
    /* Sound is optional. */
  }
}
export function learning(store) {
  let timer;
  // The guide can change the theme in a separate tab. Do not write
  // the editor's other preferences back when accepting that change.
  let syncing = false;
  function syncTheme() {
    const { day } = preferences();
    if (day === store.getState().day) return;
    syncing = true;
    try {
      store.setState({ day });
    } finally {
      syncing = false;
    }
  }
  window.addEventListener("storage", (event) => {
    if (event.key === prefKey || event.key === null) syncTheme();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) syncTheme();
  });

  function notice(message) {
    clearTimeout(timer);
    store.setState({ message });
    timer = setTimeout(() => store.setState({ message: "" }), 3500);
  }
  store.subscribe((state, prev) => {
    const { day, muted, free, earned, project } = state;
    if (day !== prev.day)
      document.documentElement.dataset.theme = day ? "day" : "night";
    if (
      !syncing &&
      (day !== prev.day ||
        muted !== prev.muted ||
        free !== prev.free ||
        earned !== prev.earned)
    ) {
      try {
        localStorage.setItem(
          prefKey,
          JSON.stringify({ day, muted, free, earned }),
        );
      } catch {
        /* Private storage may be unavailable. */
      }
    }
    if (project !== prev.project) {
      if (
        !muted &&
        project.nodes !== prev.project.nodes &&
        !movedBlock(prev.project.nodes, project.nodes) &&
        Object.keys(project.nodes).length >
          Object.keys(prev.project.nodes).length
      )
        snap();
      if (earned.length === quests.length) return;
      const steps = progress(project);
      const awards = quests.filter(
        (name, i) => !steps[i] && !earned.includes(name),
      );
      if (awards.length) {
        store.setState({ earned: [...earned, ...awards] });
        notice("★ Earned " + awards.join(" · "));
      }
    }
  });
  return notice;
}
export function level(earned) {
  const i = quests.findIndex((q) => !earned.includes(q));
  return i < 0 ? quests.length : i;
}
export function guide(h, app, state) {
  const { ui, dispatch } = app;
  const { earned, free, project, quest } = state;
  const steps = progress(project),
    task = steps[quest];
  const go = (i) => {
    const next = steps[i];
    ui({
      quest: i,
      side: "inventory",
      pane: "blocks",
      category: next ? blocks[next.kind].category : "Layout",
      query: "",
    });
  };
  function focus() {
    const id = task.edit || task.parent;
    dispatch({ type: "select", value: id });
    go(quest);
    if (task.edit) ui({ pane: "edit" });
    requestAnimationFrame(() => {
      if (task.edit)
        document.querySelector("#field-text,#field-variable")?.focus();
      else {
        const el = document.querySelector(".tile.goal");
        el?.scrollIntoView({ block: "nearest" });
        el?.focus({ preventScroll: true });
      }
    });
  }
  return h(
    "div",
    { className: "guide" },
    h(
      "div",
      {},
      h(
        "strong",
        {},
        "Level " +
          (1 + Math.min(3, level(earned))) +
          " · " +
          earned.length +
          "/4 stars",
      ),
      h(
        "button",
        { onClick: () => ui({ quest: null }), "aria-label": "Close quests" },
        "×",
      ),
    ),
    h(
      "select",
      {
        "aria-label": "Choose quest",
        value: quest,
        onChange: (e) => go(+e.target.value),
      },
      ...quests.map((name, i) =>
        h(
          "option",
          { key: name, value: i, disabled: !free && i > level(earned) },
          (earned.includes(name) ? "★ " : "") + name,
        ),
      ),
    ),
    h(
      "span",
      { role: "status" },
      task?.text ||
        (quest === 3
          ? "Complete! Click the button in World view."
          : "Quest complete!"),
    ),
    task
      ? h(
          "button",
          { className: "on", onClick: focus },
          task.edit ? "Edit block" : "Find " + blockName(task.kind),
        )
      : quest < 3
        ? h(
            "button",
            { className: "on", onClick: () => go(quest + 1) },
            "Next quest →",
          )
        : h("button", { onClick: () => ui({ quest: null }) }, "Finish"),
    h(
      "label",
      {},
      h("input", {
        type: "checkbox",
        checked: free,
        onChange: () => {
          ui({ free: !free });
          if (free && quest > level(earned)) go(level(earned));
        },
      }),
      "Free build · all blocks",
    ),
  );
}
