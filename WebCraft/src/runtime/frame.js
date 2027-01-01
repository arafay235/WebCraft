import { definitions } from "../blocks/blocks.js";
import { bindings } from "../blocks/logic.js";
function runtime(defs, bind) {
  const blocks = defs();
  let ctx,
    project,
    selection,
    follow,
    wasFull = false;
  // On phones the preview may still be hidden when a page is selected.
  const menuSize = new ResizeObserver((entries) => {
    for (const { target } of entries) revealActive(target);
  });
  function revealActive(menu) {
    const item = menu.querySelector("[aria-current]");
    if (item) menu.scrollTop = item.offsetTop - 10;
  }
  function refresh() {
    menuSize.disconnect();
    const content = render(project.nodes, project.root);
    document.body.replaceChildren();
    if (project.navigation && project.pages.length > 1) {
      const menu = document.createElement("nav");
      menu.className = "wc-nav";
      menu.setAttribute("aria-label", "Pages");
      for (const page of project.pages) {
        const link = document.createElement("a");
        link.href = "#/" + page.id;
        link.textContent = page.name;
        if (page.root === project.root)
          link.setAttribute("aria-current", "page");
        menu.append(link);
      }
      document.body.append(menu);
      revealActive(menu);
      menuSize.observe(menu);
    }
    document.body.append(content);
    highlight();
  }
  function mark(cls, id) {
    document
      .querySelectorAll("." + cls)
      .forEach((el) => el.classList.remove(cls));
    if (id)
      document
        .querySelectorAll('[data-id="' + CSS.escape(id) + '"]')
        .forEach((el) => el.classList.add(cls));
  }
  function highlight() {
    mark("active", selection);
    if (follow) revealSelected();
  }
  // The phone inspector shares a smaller viewport with the fields. Scroll
  // only inside this frame and only when the edited block is out of view.
  function revealSelected() {
    if (!follow || !innerHeight) return;
    const active = document.querySelector(".active");
    if (!active) return;
    const { top, bottom, height } = active.getBoundingClientRect();
    if (height >= innerHeight) {
      if (top > 0 || bottom < 0) window.scrollBy(0, top);
    } else if (top < 0 || bottom > innerHeight) {
      window.scrollBy(0, top + (height - innerHeight) / 2);
    }
  }
  window.addEventListener("resize", revealSelected);
  document.addEventListener("load", revealSelected, true);
  function render(nodes, id, item) {
    const n = nodes[id];
    let el;
    try {
      const mods = n.children
        .map((k) => nodes[k])
        .filter((c) => blocks[c.type].category === "Style");

      const p = n.props,
        v = ctx.vars.get(p.variable);
      el = blocks[n.type].render(p, mods);
      if (item !== undefined && p.text)
        el.textContent = p.text.replaceAll("{{item}}", () => item);
      if (
        item === undefined &&
        ["Text", "Heading", "Paragraph"].includes(n.type)
      ) {
        el.dataset.editable = "";
        el.title = selection === null ? "" : "Double-click to edit text";
        el.ondblclick = () => {
          if (selection === null || follow || el.isContentEditable) return;
          const original = p.text;
          el.contentEditable = "plaintext-only";
          el.focus();
          const range = document.createRange();
          range.selectNodeContents(el);
          const caret = getSelection();
          caret.removeAllRanges();
          caret.addRange(range);
          let cancelled = false;
          el.onkeydown = (e) => {
            if (
              e.key === "Escape" ||
              (e.key === "Enter" && !e.shiftKey && !e.isComposing)
            ) {
              e.preventDefault();
              e.stopPropagation();
              cancelled = e.key === "Escape";
              el.blur();
            }
          };
          el.onblur = () => {
            const value = cancelled ? original : el.innerText;
            el.removeAttribute("contenteditable");
            el.onkeydown = el.onblur = null;
            el.textContent = value;
            if (value !== original)
              parent.postMessage({ type: "edit", id, original, value }, "*");
          };
        };
      }
      if (n.type === "ShowVariable") el.textContent = p.prefix + v.value;
      if (n.type === "Button" && ctx.actions(n).length)
        el.onclick = () => {
          for (const { props: a } of ctx.actions(n)) {
            const state = ctx.vars.get(a.variable);
            state.value =
              a.operation === "toggle"
                ? state.value
                  ? 0
                  : 1
                : a.operation === "set"
                  ? a.amount
                  : state.value + a.amount;
          }
          const focused = document.activeElement === el;
          // A conditional can insert buttons before the one that triggered it.
          const sameBlock = () =>
            [...document.querySelectorAll("button")].filter(
              (b) => b.dataset.id === id,
            );
          const order = focused ? sameBlock().indexOf(el) : -1;
          refresh();
          if (focused) sameBlock()[order]?.focus({ preventScroll: true });
        };

      if (n.type === "EmbedMap") el.style.pointerEvents = "none";
      if (n.type === "Image")
        el.onerror = () => {
          el.alt = "Image unavailable";
          el.style.background = "#ffe2de";
        };

      const append = (target, value) =>
        ctx
          .children(n)
          .filter((c) => !mods.includes(c) && !ctx.attached(c))
          .forEach((c) => target.append(render(nodes, c.id, value)));
      if (n.type === "Repeat")
        for (const value of ctx.items(n)) {
          const row = document.createElement("div");
          append(row, value);
          el.append(row);
        }
      else if (
        n.type !== "If" ||
        {
          "greater than": v.value > p.threshold,
          "less than": v.value < p.threshold,
          "equal to": v.value === p.threshold,
        }[p.comparison]
      )
        append(el, item);
      else return document.createDocumentFragment();
    } catch {
      el = document.createElement("small");
      el.textContent = "Could not display this block";
      el.style.color = "red";
    }
    el.dataset.id = id;
    return el;
  }

  // Each ordinary layout block has a single DOM parent. A move changes
  // only its position. Keep all unrelated media, text and scroll state.
  function move({ id, parent, index }, modeChanged) {
    const nodes = project.nodes;
    const source = nodes[id],
      before = nodes[source.parent],
      after = nodes[parent];
    before.children.splice(before.children.indexOf(id), 1);
    after.children.splice(index, 0, id);
    source.parent = parent;

    // Repeats can render several copies. Logic, modifiers and variables can
    // change the appearance or behaviour of other blocks when moved.
    const layout = (node) => {
      if (blocks[node.type].category !== "Layout") return false;
      for (let p = node; p; p = nodes[p.parent])
        if (p.type === "Repeat") return false;
      return true;
    };
    if (
      !modeChanged &&
      !ctx.vars.size &&
      layout(before) &&
      layout(after) &&
      !ctx.attached(source) &&
      blocks[source.type].category !== "Style"
    ) {
      const find = (key) =>
        document.querySelector('[data-id="' + CSS.escape(key) + '"]');
      const el = find(id),
        host = find(parent);
      if (el && host) {
        let next = null;
        for (let i = index + 1; i < after.children.length; i++) {
          const child = nodes[after.children[i]];
          if (blocks[child.type].category === "Style" || ctx.attached(child))
            continue;
          next = find(child.id);
          if (next) break;
        }
        if (!next || next.parentNode === host) {
          host.insertBefore(el, next);
          highlight();
          return;
        }
      }
    }
    ctx = bind(project);
    refresh();
  }

  function hoverTarget(target) {
    return target?.closest?.("[data-id]")?.dataset.id || "";
  }
  document.onpointerout = (e) => {
    if (
      selection !== null &&
      e.pointerType === "mouse" &&
      hoverTarget(e.target) !== hoverTarget(e.relatedTarget)
    )
      parent.postMessage(
        { type: "hover", id: hoverTarget(e.relatedTarget) },
        "*",
      );
  };
  document.onpointerover = (e) => {
    if (
      selection !== null &&
      e.pointerType === "mouse" &&
      !hoverTarget(e.relatedTarget)
    )
      parent.postMessage({ type: "hover", id: hoverTarget(e.target) }, "*");
  };
  addEventListener("message", (e) => {
    if (e.source !== parent) return;
    const data = e.data;
    if (data?.type === "hover") return mark("linked", data.id);
    if (!["update", "patch", "move", "selection"].includes(data?.type)) return;
    if (!project && data.type !== "update") return;
    selection = data.selected;
    follow = data.follow;
    const full = selection === null;
    const modeChanged = wasFull !== full;
    wasFull = full;
    document.body.classList.toggle("editing", !full);
    if (data.type === "selection") {
      // Expanding the preview must not replace links under a touch, restart
      // videos, or reset the page's current focus and interaction state.
      if (modeChanged) {
        document.querySelectorAll("[data-editable]").forEach((el) => {
          el.title = full ? "" : "Double-click to edit text";
        });
        if (full) mark("linked", null);
      }
      highlight();
      return;
    }
    if (data.type === "move") return move(data, modeChanged);
    if (data.type === "patch") {
      const node = data.node;
      project.nodes[node.id] = node;
      // Repeat needs its row value, and stateful pages restart on edits.
      // In other cases an isolated text edit can leave media and focus intact.
      if (
        !modeChanged &&
        !ctx.vars.size &&
        ["Text", "Heading", "Paragraph"].includes(node.type)
      ) {
        let ancestor = project.nodes[node.parent];
        while (ancestor && ancestor.type !== "Repeat")
          ancestor = project.nodes[ancestor.parent];
        if (!ancestor) {
          const el = document.querySelector(
            '[data-id="' + CSS.escape(node.id) + '"]',
          );
          if (el) {
            el.replaceWith(render(project.nodes, node.id));
            highlight();
            return;
          }
        }
      }
      ctx = bind(project);
      refresh();
      return;
    }
    const newPage = project?.root !== data.project.root;
    // For menu-only changes retain the node map used by the existing bindings.
    if (!newPage && !data.reset) data.project.nodes = project.nodes;
    project = data.project;
    if (newPage || data.reset) ctx = bind(project);
    refresh();
    if (newPage) window.scrollTo(0, 0);
  });
  document.onkeydown = (e) => {
    if (e.key === "Escape") parent.postMessage({ type: "exit" }, "*");
  };
  // WebKit can omit clicks on plain text and images when the only
  // listener is on document. The body stays mounted across refreshes.
  document.body.onclick = (e) => {
    const link = e.target.closest("a");
    if (link) e.preventDefault();
    const id = e.target.closest("[data-id]")?.dataset.id;
    const href = link?.getAttribute("href");
    const destination =
      project.nodes[id]?.props.pageId ||
      (href?.startsWith("#/") ? href.slice(2) : null);
    if (destination && project.pages.some((page) => page.id === destination)) {
      parent.postMessage(
        { type: "navigate", id: destination, from: project.root },
        "*",
      );
      return;
    }
    if (id) parent.postMessage({ type: "select", id }, "*");
  };
  parent.postMessage({ type: "ready" }, "*");
}
export const baseCSS =
  "body{margin:0;background:white;font:16px/1.4 system-ui,-apple-system,sans-serif}*{box-sizing:border-box}";
export const navigationCSS =
  ".wc-nav{position:relative;max-height:min(120px,34vh);overflow-y:auto;display:flex;flex-wrap:wrap;gap:4px;padding:10px 16px;background:white;border-bottom:1px solid #e3e9ef}.wc-nav a{padding:7px 12px;border-radius:7px;color:#405167;text-decoration:none;font-size:14px;font-weight:600;overflow-wrap:anywhere}.wc-nav a:hover:not([aria-current]){background:#f2f5f8}.wc-nav [aria-current=page]{background:#def5f1;color:#00695f}";
export const frame =
  "<!doctype html><meta charset=utf-8><style>" +
  baseCSS +
  navigationCSS +
  ".editing [data-id]{cursor:pointer}[data-id][contenteditable]{cursor:text;outline:2px dashed #08796f!important;outline-offset:2px;min-height:1em} .editing [data-id]:hover:not(:has([data-id]:hover)),.linked{outline:2px dashed #0a9c91;outline-offset:-2px}.active{outline:2px solid #0a9c91;outline-offset:-2px}</style><body><script>(" +
  runtime.toString() +
  ")(" +
  definitions.toString() +
  "," +
  bindings.toString() +
  ")</script>";
