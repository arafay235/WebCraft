import { prepareDraft } from "./mediaCache.js";
import { previewSender } from "./preview.js";
import { projectStorage } from "./autosave.js";
import { PagePicker } from "./PagePicker.js";
import { belongs } from "./pages.js";
import {
  categories,
  levels,
  level,
  preferences,
  learning,
  guide,
  blockHelp,
  progress,
} from "./learn.js";
import { blockGroups, measureBranch, useRowWindow } from "./BlockWindow.js";
import { BlockArt } from "./BlockArt.js";
import {
  createElement,
  lazy,
  memo,
  Suspense,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { MediaField } from "./MediaField.js";
import { fileDrop, isFileDrag } from "./media.js";
import { inventoryHints } from "./inventoryHints.js";
import { blockDrag, workspace, readPositions } from "./drag.js";
import { phone, watchPhoneViewport } from "./phone.js";
import {
  blockKind,
  blockName,
  blockSummary,
  fieldLabel,
  showField,
  styleLabels,
  limits,
  options,
  isColor,
} from "./fields.js";
import { buildSite } from "../codegen/jobs.js";
import { ProjectDialog } from "./ProjectDialog.js";
import { MAX_PROJECT_BYTES } from "../codegen/snapshot.js";
import { download, snapshot } from "../codegen/files.js";
import { blocks } from "../blocks/blocks.js";
import { reason, key, controller, movedBlock } from "./model.js";
import { paths } from "./icons.js";
import { Viewport } from "./Viewport.js";
import { library } from "./library.js";

// On a slow or interrupted connection the optional code viewer can fail
// independently of the editor. Keep the workbench and project downloads available.
function CodeUnavailable() {
  return createElement(
    "div",
    { className: "blueprint unavailable", role: "alert" },
    createElement("strong", null, "Blueprint couldn’t load"),
    "You can keep editing. Check your connection, save your work and reload to open Blueprint.",
  );
}
const Blueprint = lazy(() =>
  import("./Blueprint.js").then(
    (m) => ({ default: m.Blueprint }),
    () => ({ default: CodeUnavailable }),
  ),
);

// Share the preload condition with the rendered wordmark, including on rotation.
const wordmark = document.getElementById("wordmark");
const wide = window.matchMedia(wordmark.media);
const colourProbe = document.createElement("input");
colourProbe.type = "color";
const nativeColour = colourProbe.type === "color";

// Clearing the field is part of typing a replacement. Keep the last valid
// value in the project and restore it if the user leaves the field blank.
function NumberField({ value, onChange, ...attrs }) {
  const [cleared, setCleared] = useState(null);
  return createElement("input", {
    ...attrs,
    type: "number",
    value: cleared === value ? "" : value,
    onChange: (e) => {
      if (e.target.value === "") return setCleared(value);
      setCleared(null);
      onChange(e);
    },
    onBlur: () => setCleared(null),
    onKeyDown: (e) => {
      if (e.key === "Enter" && !e.isComposing) e.currentTarget.blur();
    },
  });
}
function watchWidth(notify) {
  wide.addEventListener("change", notify);
  return () => wide.removeEventListener("change", notify);
}
function Wordmark() {
  const show = useSyncExternalStore(watchWidth, () => wide.matches);
  return show
    ? createElement("img", {
        className: "wordmark",
        src: wordmark.href,
        alt: "",
      })
    : null;
}

const saveMessages = {
  changed: "Another tab changed the saved project. Autosave paused.",
  unreadable:
    "The saved project could not be opened. The original is protected.",
  unavailable: "This browser could not save your changes. Download a copy.",
};

const hoverId = (target) => {
  const element = target?.closest?.(".bar, .line");
  return element?.dataset.node || element?.parentElement.id.slice(5) || "";
};

export function setup(createStore, produce) {
  let storage;
  try {
    storage = localStorage;
  } catch {
    /* Downloads still work when storage is blocked. */
  }
  const session = projectStorage(storage);
  const project = session.project;
  const importing = location.hash === "#import";
  if (importing)
    history.replaceState(history.state, "", location.href.split("#")[0]);
  const store = createStore(() => ({
    project,
    fileDialog: importing ? "import" : null,
    selected: belongs(project, "title") ? "title" : project.root,
    undo: false,
    redo: false,
    saved: !session.issue,
    saveIssue: session.issue,
    zoom: 100,
    positions: readPositions(project),
    device: 0,
    side: "inventory",
    pane: "canvas",
    compact: phone.matches,
    returnPane: "canvas",
    propertiesOnly: false,
    focus: false,
    collapsed: false,
    full: false,
    ...preferences(),
    quest: null,
  }));
  const notice = learning(store);
  document.documentElement.dataset.theme = store.getState().day
    ? "day"
    : "night";
  const apply = controller(store, produce, session);
  function dispatch(action) {
    if (action.type === "import" && store.getState().positions.size)
      store.setState({ positions: new Map() });
    apply(action);
  }
  const ui = (patch) => {
    const { pane } = store.getState();
    if (patch.pane === "edit" && pane !== "edit")
      patch = { ...patch, returnPane: pane, propertiesOnly: false };
    store.setState(patch);
  };
  phone.addEventListener("change", () => ui({ compact: phone.matches }));
  watchPhoneViewport();
  inventoryHints();
  // A missed file drop must not navigate away from a draft.
  for (const event of ["dragover", "drop"])
    window.addEventListener(event, (e) => {
      if (isFileDrag(e)) e.preventDefault();
    });

  function markIssue(saveIssue) {
    ui({ saved: !saveIssue, saveIssue });
  }
  if (session.issue) notice(saveMessages[session.issue]);
  window.addEventListener("storage", (event) => {
    if (
      event.storageArea !== storage ||
      (event.key !== key && event.key !== null)
    )
      return;
    const issue = session.check();
    if (issue && issue !== store.getState().saveIssue) markIssue(issue);
  });
  async function openLatest() {
    await prepareDraft(key);
    const latest = session.read();
    if (!latest) return markIssue(session.issue || "changed");
    markIssue("");
    dispatch({ type: "import", project: latest });
    if (store.getState().saved) notice("Saved version opened.");
  }
  function saveHere() {
    const previous = store.getState().saveIssue;
    const ok = session.replace(store.getState().project, () =>
      confirm(
        "Replace the saved project in this browser with this tab’s version? Download a copy first if you want to keep both.",
      ),
    );
    if (ok) {
      markIssue("");
      notice("Saved in this browser");
    } else if (session.issue && session.issue !== previous)
      markIssue(session.issue);
  }
  function warnUnsaved(e) {
    e.preventDefault();
    e.returnValue = true;
  }
  store.subscribe((state, prev) => {
    if (state.saved && !prev.saved)
      window.removeEventListener("beforeunload", warnUnsaved);
    else if (!state.saved && state.project !== prev.project)
      window.addEventListener("beforeunload", warnUnsaved);
  });
  const command = library(store, dispatch, storage, notice);
  function closeMenus(except) {
    document.querySelectorAll(".menu[open]").forEach((menu) => {
      if (menu !== except) menu.open = false;
    });
  }
  document.addEventListener("pointerdown", (e) =>
    closeMenus(e.target.closest(".menu")),
  );
  document.addEventListener("focusin", (e) =>
    closeMenus(e.target.closest(".menu")),
  );
  document.addEventListener("click", (e) => {
    if (e.target.closest(".project .menu button, .actions .menu button"))
      closeMenus();
  });
  function search() {
    ui({ side: "inventory", focus: false, pane: "blocks" });
    requestAnimationFrame(() => document.querySelector(".search")?.focus());
  }

  // Mirror hover without storing transient pointer movement in the project or history.
  let hoverTimer;
  const pointAt = (id) => {
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(
      () => {
        document
          .querySelector("iframe")
          ?.contentWindow?.postMessage({ type: "hover", id }, "*");
      },
      id ? 65 : 0,
    );
  };
  for (const event of ["pointerover", "pointerout"])
    document.addEventListener(event, (e) => {
      if (e.pointerType !== "mouse") return;
      const from = hoverId(e.target),
        to = hoverId(e.relatedTarget);
      if (from && from !== to) pointAt(event === "pointerover" ? from : "");
    });
  let timer, previewOpener;
  const preview = previewSender();
  const previewVisible = ({ compact, full, pane, propertiesOnly }) =>
    !compact ||
    full ||
    pane === "world" ||
    (pane === "edit" && !propertiesOnly);
  function send(ready = false) {
    const state = store.getState();
    // A newly loaded frame still needs its initial snapshot if the user
    // switched tabs before the frame finished starting up.
    if (!ready && !previewVisible(state)) return;
    const { project, selected, full, pane, compact } = state;
    let shown = project.nodes[selected];
    while (
      shown.parent &&
      (blocks[shown.type].category === "Style" ||
        ["SetVariable", "WhenClicked", "MakeVariable"].includes(shown.type))
    )
      shown = project.nodes[shown.parent];
    document.querySelector("iframe")?.contentWindow?.postMessage(
      {
        ...preview(project, ready),
        selected: full ? null : shown.id,
        follow: compact && pane === "edit" && !full,
      },
      "*",
    );
  }
  function siblings({ project, selected }) {
    const item = project.nodes[selected];
    return item.parent ? project.nodes[item.parent].children : null;
  }
  store.subscribe((state, prev) => {
    if (state.full !== prev.full) {
      if (state.full) previewOpener = document.activeElement;
      requestAnimationFrame(() => {
        if (store.getState().full !== state.full) return;
        const target = state.full
          ? document.querySelector(".world .devices button:last-child")
          : previewOpener;
        target?.focus({ preventScroll: true });
      });
    }
    if (state.saveIssue && state.saveIssue !== prev.saveIssue)
      notice(saveMessages[state.saveIssue]);
    if (state.project.root !== prev.project.root) {
      document.querySelector(".canvas")?.scrollTo(0, 0);
      document.querySelector(".block.linked")?.classList.remove("linked");
    }
    if (
      state.folded.length &&
      (state.project !== prev.project || state.selected !== prev.selected)
    ) {
      const ancestors = new Set();
      for (
        let t = state.project.nodes[state.selected];
        t?.parent;
        t = state.project.nodes[t.parent]
      )
        ancestors.add(t.parent);
      const folded = state.folded.filter(
        (k) => state.project.nodes[k] && !ancestors.has(k),
      );
      if (folded.length !== state.folded.length) ui({ folded });
    }

    if (state.category !== prev.category || state.query !== prev.query)
      document.querySelector(".catalog")?.scrollTo(0, 0);
    if (state.selected !== prev.selected && state.collapsed)
      ui({ collapsed: false });
    if (
      state.selected !== prev.selected ||
      state.pane !== prev.pane ||
      state.side !== prev.side ||
      (state.compact && siblings(state) !== siblings(prev)) ||
      state.focus !== prev.focus
    ) {
      if (!state.compact || state.pane === "edit")
        document.querySelector(".props")?.scrollTo(0, 0);
      requestAnimationFrame(() => {
        if (state.selected !== store.getState().selected) return;
        const trail = document.querySelector(".trail");
        if (trail && trail.scrollWidth > trail.clientWidth)
          trail.scrollLeft = trail.scrollWidth;
        if (state.pane === "blocks")
          document
            .querySelector('.categories [aria-pressed="true"]')
            ?.scrollIntoView({ block: "nearest" });
        const list =
            state.side === "outline" && document.querySelector(".outline"),
          picked = list && list.querySelector(".picked");
        if (picked) {
          const offset =
            picked.getBoundingClientRect().top -
            list.getBoundingClientRect().top;
          if (offset < 0 || offset + picked.offsetHeight > list.clientHeight)
            list.scrollTop += offset - list.clientHeight / 2;
        }
        if (
          (state.compact && state.pane !== "canvas") ||
          state.positions !== prev.positions
        )
          return;
        const bar = document.getElementById(
          "slot-" + state.selected,
        )?.firstElementChild;
        const canvas = document.querySelector(".canvas");
        if (!canvas || !bar) return;
        const rect = bar.getBoundingClientRect(),
          bounds = canvas.getBoundingClientRect();
        if (rect.top < bounds.top || rect.bottom > bounds.bottom)
          canvas.scrollTop += rect.top - bounds.top - 32;
        if (rect.left < bounds.left || rect.right > bounds.right)
          canvas.scrollLeft += rect.left - bounds.left - 12;
      });
    }
    // Do not rebuild or clone an entire page for an invisible phone frame.
    // The sender compares against the last project actually displayed.
    if (!previewVisible(state)) {
      clearTimeout(timer);
      return;
    }
    const inspectorChanged =
      !previewVisible(prev) ||
      (state.compact && state.pane === "edit") !==
        (prev.compact && prev.pane === "edit");
    if (
      state.project !== prev.project ||
      state.selected !== prev.selected ||
      state.full !== prev.full ||
      inspectorChanged
    ) {
      clearTimeout(timer);
      if (
        state.full !== prev.full ||
        state.project.root !== prev.project.root ||
        state.selected !== prev.selected ||
        movedBlock(prev.project.nodes, state.project.nodes) ||
        inspectorChanged
      )
        send();
      else timer = setTimeout(send, 35);
    }
  });
  window.addEventListener("message", (e) => {
    if (e.source !== document.querySelector("iframe")?.contentWindow) return;

    if (e.data?.type === "navigate") {
      const active = store.getState().project;
      if (
        e.data.from === active.root &&
        active.pages.some((page) => page.id === e.data.id)
      ) {
        closeMenus();
        dispatch({ type: "switchPage", id: e.data.id });
      }
      return;
    }
    if (e.data?.type === "hover") {
      document.querySelector(".block.linked")?.classList.remove("linked");
      if (e.data.id && !store.getState().full)
        document.getElementById("slot-" + e.data.id)?.classList.add("linked");
      return;
    }
    if (e.data?.type === "edit") {
      const { id, original, value } = e.data;
      const current = store.getState().project.nodes[id];
      if (
        typeof value === "string" &&
        current?.props.text === original &&
        ["Text", "Heading", "Paragraph"].includes(current?.type)
      )
        dispatch({ type: "setProp", id, key: "text", value });
      return;
    }
    if (e.data?.type === "ready") {
      clearTimeout(timer);
      send(true);
    }
    if (e.data?.type === "exit") ui({ full: false });
    if (e.data?.type === "select" && !store.getState().full) {
      closeMenus();
      const { compact, pane, project } = store.getState();
      const item = project.nodes[e.data.id];
      if (!item || !belongs(project, item.id)) return;
      dispatch({ type: "select", value: item.id });
      // On phones, tap content in View to open its live properties. Keep
      // the page background and interactive widgets free for browsing.
      if (
        compact &&
        pane === "world" &&
        !["Page", "Button", "Link", "Video", "EmbedMap"].includes(item.type)
      )
        ui({ pane: "edit", collapsed: false });
    }
  });
  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || document.querySelector(".ghost")) return;
    if (store.getState().fileDialog) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s")
        e.preventDefault();
      return;
    }
    if (e.key === "Escape" && document.querySelector(".menu[open]")) {
      document.querySelector(".menu[open] summary").focus();
      closeMenus();
      return;
    }
    if (e.key === "Escape") {
      if (store.getState().full) ui({ full: false });
      else if (store.getState().compact && store.getState().pane === "edit")
        ui({ pane: store.getState().returnPane });
      else if (store.getState().code) ui({ code: false });
      else if (store.getState().focus) ui({ focus: false });
      else if (store.getState().quest !== null) ui({ quest: null });
      else if (store.getState().pane === "blocks") ui({ pane: "canvas" });
    }
    if (store.getState().full) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (!e.repeat)
        document
          .querySelector('button[title="Download project JSON"]')
          ?.click();
      return;
    }
    if (
      e.target.matches("input,textarea,select") ||
      e.target.closest(".blueprint, .menu[open]")
    )
      return;
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === "c" && window.getSelection()?.toString()) return;
      if (
        key === "d" ||
        key === "c" ||
        (key === "v" && store.getState().clipboard)
      ) {
        e.preventDefault();
        if (!e.repeat) command({ d: "duplicate", c: "copy", v: "paste" }[key]);
        return;
      }
      if (key === "k") {
        e.preventDefault();
        search();
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      dispatch({
        type: e.shiftKey || e.key.toLowerCase() === "y" ? "redo" : "undo",
      });
    }
    if (e.key === "Delete" && !e.repeat && !e.defaultPrevented)
      dispatch({ type: "delete", id: store.getState().selected });
  });
  const layout = workspace(store);
  function target(source, zone, commit = false, point) {
    document
      .querySelectorAll(".valid,.invalid")
      .forEach((el) => el.classList.remove("valid", "invalid"));
    const hint = document.getElementById("hint");
    if (hint) hint.textContent = "";
    if (!source || !zone) return;
    const { project, selected, positions } = store.getState();
    const kind = source.startsWith("+") ? source.slice(1) : undefined;
    const id = kind ? undefined : source;
    if (id && !belongs(project, id)) return;
    if (zone === "@delete") {
      if (!id || id === project.root) return;
      const item = project.nodes[id];
      const name =
        blockName(item) + (item.children.length ? " and its contents" : "");
      if (commit) {
        dispatch({ type: "delete", id });
        notice(name + " deleted. Use Undo to restore.");
      } else if (hint) hint.textContent = "Release to delete " + name;
      return;
    }
    if (zone === "@free") {
      // Inventory drops use the same attachment rules as a normal drop.
      const parent =
        kind && reason(project, undefined, project.root, kind)
          ? selected
          : project.root;
      const error = kind && reason(project, undefined, parent, kind);
      if (!commit) {
        if (hint)
          hint.textContent =
            error ||
            (kind
              ? "Release to add to " + blockName(project.nodes[parent])
              : id === project.root
                ? "Release to position the page"
                : "Release to move on the workbench only");
      } else if (!error) {
        if (kind) dispatch({ type: "add", kind, parent });
        const next = store.getState();
        if (!kind || next.project !== project)
          layout.place(id || next.selected, point);
      }
      return;
    }
    if (zone === "@home") {
      if (commit) layout.putBack(id);
      else if (hint) hint.textContent = "Release to snap back";
      return;
    }
    let [parent, i] = zone.split(":");
    let error = reason(project, id, parent, kind);
    // The middle of a leaf is a useful reorder target, even if the leaf
    // cannot itself own the dragged kind.
    if (
      i === undefined &&
      error &&
      parent !== id &&
      project.nodes[parent]?.parent &&
      point?.edge
    ) {
      const slot = point.edge;
      [parent, i] = slot.split(":");
      error = reason(project, id, parent, kind);
      zone = slot;
    }
    if (commit) {
      if (!error) {
        if (positions.has(id)) layout.place(id, null);
        dispatch({
          type: kind ? "add" : "move",
          parent,
          id,
          kind,
          index: i === undefined ? undefined : Number(i),
        });
      }
      return;
    }
    document
      .getElementById("slot-" + zone)
      ?.classList.add(error ? "invalid" : "valid");
    if (hint)
      hint.textContent =
        error ||
        (i === undefined
          ? "Release to attach to " + blockName(project.nodes[parent])
          : "Release to snap into place");
  }
  // Event handlers in cached block rows must always see the current selection and folds.
  const select = (id) => dispatch({ type: "select", value: id });
  function toggleFold(id) {
    const { folded } = store.getState();
    ui({
      folded: folded.includes(id)
        ? folded.filter((k) => k !== id)
        : [...folded, id],
    });
  }
  return {
    bindDrag: blockDrag(target),
    dropFiles: fileDrop({ store, dispatch, notice }),
    layout,
    blockRows: new WeakMap(),
    toggleFold,
    select,
    store,
    dispatch,
    ui,
    target,
    notice,
    command,
    openLatest,
    saveHere,
    goHome() {
      // The user already decided what to do with any unsaved edits.
      ui({ fileDialog: null });
      if (!store.getState().saved) {
        window.removeEventListener("beforeunload", warnUnsaved);
        window.addEventListener(
          "pageshow",
          () => {
            if (!store.getState().saved)
              window.addEventListener("beforeunload", warnUnsaved);
          },
          { once: true },
        );
      }
      window.location.assign("./index.html");
    },
    downloadOriginal() {
      try {
        const raw = session.original();
        if (raw !== null) download("webcraft-recovery.json", raw);
        else notice("No original save is available.");
      } catch {
        notice("Browser storage is unavailable.");
      }
    },
  };
}
const icon = (name, size = 18) =>
  createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: name === "grip" || name === "more" ? 3.5 : 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
    },
    createElement("path", { d: paths[name] }),
  );
const box = (cls, ...kids) => createElement("div", { className: cls }, ...kids);

// Cached rows may survive many edits. Keep their closures independent of
// the project's full node map and the editor render that produced them.
function makeBranch(
  app,
  Drag,
  Drop,
  item,
  row,
  children,
  parts,
  active,
  containsSelection,
  floating,
) {
  // The first pass only measures a branch. Create buttons, icons and drop
  // zones when the window containing it actually comes into view.
  const size = measureBranch(children, row);

  let element, anchor;
  const branch = {
    floating,
    active,
    children,
    parts,
    size: floating ? measureBranch([], false) : size,
    containsSelection,
    get element() {
      if (!floating) return this.full;
      return (anchor ??= createElement(
        "button",
        {
          key: item.id,
          className: "returnBlock " + blocks[item.type].category,
          "data-return": item.id,
          title: "Snap " + blockName(item) + " back here",
          onClick: () => app.layout.putBack(item.id),
        },
        icon("undo", 15),
        createElement("strong", null, blockName(item)),
        createElement("span", null, "Snap back"),
      ));
    },
    get full() {
      return (element ??= renderBlock(
        app,
        Drag,
        Drop,
        item,
        row,
        children,
        size,
        parts,
        active,
      ));
    },
  };
  return branch;
}
function renderBlock(
  { select, ui },
  Drag,
  Drop,
  item,
  row,
  children,
  size,
  parts,
  active,
) {
  const h = createElement;
  const id = item.id,
    b = blocks[item.type];
  const count = item.children.length;
  const head = parts.title
    ? []
    : [
        icon("grip", 16),
        box(
          "glyph",
          icon(paths[blockKind(item)] ? blockKind(item) : b.icon, 17),
        ),
        h("strong", {}, blockName(item)),
        h(
          "span",
          { className: "summary", title: blockSummary(item) },
          blockSummary(item),
        ),
        row && item.type !== "WhenClicked"
          ? h(
              "small",
              {
                title:
                  count === 1
                    ? "1 block directly inside"
                    : count + " blocks directly inside",
              },
              count === 1 ? "1 block" : count + " blocks",
            )
          : null,
      ];
  parts.title ??= !item.parent
    ? h(
        "button",
        {
          className: "bar",
          "data-source": id,
          "data-page": "",
          title: "Drag to position this page on the workbench",
          onClick: select.bind(null, id),
        },
        ...head,
      )
    : h(
        Drag,
        { source: id, cls: "bar", onClick: select.bind(null, id) },
        ...head,
      );
  const slot = (i) =>
    (parts.gaps[i] ??= h(
      Drop,
      {
        zone: id + ":" + i,
        key: "gap" + i,
        cls: "gap" + (!item.children.length ? " empty" : ""),
      },
      !item.children.length
        ? [
            h(
              "span",
              { key: "drop", className: "dropHint" },
              item.type === "WhenClicked"
                ? "Drop Set Variable here"
                : "Drop a block here",
            ),
            h(
              "button",
              {
                key: "add",
                className: "addHere",
                onClick: () => {
                  select(id);
                  ui({
                    pane: "blocks",
                    side: "inventory",
                    query: "",
                    category: item.type === "WhenClicked" ? "State" : "Text",
                  });
                },
              },
              icon("plus", 16),
              item.type === "WhenClicked" ? "Add action" : "Add block",
            ),
          ]
        : h("span", { className: "snapLine", "aria-hidden": true }),
    ));
  return h(
    Drop,
    {
      zone: id,
      key: id,
      cls: "block " + b.category + (active ? " selected" : ""),
    },
    parts.title,
    row ? box("inside", slot(0), ...blockGroups(children, slot, size)) : null,
  );
}

function editHost(nodes, n) {
  let host = n;
  while (
    host.parent &&
    (blocks[host.type].category === "Style" ||
      ["MakeVariable", "SetVariable", "WhenClicked"].includes(host.type))
  )
    host = nodes[host.parent];
  return host;
}

// Keep inventory controls independent of the selected block. Resolve the
// destination when the user clicks, including after an undo or page switch.
const TileList = memo(function TileList({
  app,
  Drag,
  query,
  rail,
  activeCategory,
  free,
  compact,
  unlocked,
  goal,
}) {
  const h = createElement;
  const matches = Object.keys(blocks).filter((k) =>
    query.trim()
      ? (
          k +
          " " +
          blockName(k) +
          " " +
          blocks[k].hint +
          " " +
          blocks[k].category
        )
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      : blocks[k].category === activeCategory,
  );

  function insert(kind) {
    const { ui, dispatch } = app;
    const { project, selected, quest } = app.store.getState();
    const { nodes, root } = project;
    const n = nodes[selected],
      parent = nodes[n.parent],
      host = editHost(nodes, n);
    const current = quest === null ? null : progress(project)[quest];
    if (kind === "Page")
      return ui({ addingPage: true, pane: "canvas", code: false, query: "" });
    let target = host;
    if (kind === "MakeVariable") target = nodes[root];
    else if (kind === "SetVariable")
      target = n.type === "SetVariable" ? parent : n;
    else if (
      kind !== "WhenClicked" &&
      blocks[kind].category !== "Style" &&
      !blocks[host.type].container
    )
      target = nodes[host.parent];
    if (current?.kind === kind && !current.edit) target = nodes[current.parent];
    const error = reason(project, undefined, target?.id, kind);
    if (error) return app.notice(error);
    dispatch({ type: "add", kind, parent: target.id });
    if (quest === null)
      ui({ pane: "canvas", code: false, ...(compact && { query: "" }) });
    else app.notice(blockName(kind) + " added");
  }
  function inventory(kind) {
    const b = blocks[kind];

    const locked = !free && levels[b.category] > unlocked;
    const title = blockName(kind);
    const cls =
      "tile " +
      b.category +
      (goal === kind ? " goal" : "") +
      (locked ? " locked" : "") +
      (kind === "Page" ? " newPage" : "");
    const draggable = !compact && !locked && kind !== "Page";
    const onClick = locked
      ? () => app.notice("Complete the next quest or enable Free build.")
      : () => insert(kind);
    return h(
      draggable ? Drag : "button",
      draggable
        ? {
            key: kind,
            source: "+" + kind,
            cls,
            onClick,
            description: "hint-" + kind,
          }
        : {
            key: kind,
            className: cls,
            onClick,
            "aria-describedby": "hint-" + kind,
          },
      box(
        "badge",
        b.category === "Layout"
          ? h(BlockArt, { kind })
          : icon(paths[kind] ? kind : b.icon, 27),
      ),
      box(
        "details",
        h("strong", {}, title),
        h(
          "small",
          {},
          locked
            ? "Level " + (1 + levels[b.category])
            : rail
              ? b.hint
              : b.category,
        ),
      ),
      icon(locked ? "lock" : "plus", 14),
      h(
        "span",
        {
          className: "tip",
          role: "tooltip",
          popover: "manual",
          id: "hint-" + kind,
        },
        locked ? "Unlock in Quests" : b.hint,
      ),
    );
  }

  return box(
    "tiles",
    ...matches.map(inventory),
    matches.length
      ? null
      : h(
          "small",
          { className: "emptyList" },
          "No matches. Try another name or clear the search.",
        ),
  );
});

function moveTargets(nodes, root, category) {
  const targets = [];
  function visit(id) {
    const node = nodes[id];
    if (blocks[node.type].accepts.includes(category)) targets.push(node);
    for (const child of node.children) visit(child);
  }
  visit(root);
  return targets;
}

function Dimensions({ renderFields }) {
  const [opened, setOpened] = useState(false);
  return createElement(
    "details",
    {
      className: "dimensions",
      onToggle: (event) => {
        if (event.currentTarget.open) setOpened(true);
      },
    },
    createElement("summary", {}, "Size, spacing & position"),
    ...(opened ? renderFields() : []),
  );
}

function outlineRow({ item, depth, closed }, selected, app) {
  const h = createElement,
    id = item.id,
    def = blocks[item.type];
  const caption = blockName(item) + " · " + blockSummary(item);
  return h(
    "div",
    { key: id, className: "branch", style: { paddingLeft: depth * 13 } },
    item.children.length
      ? h(
          "button",
          {
            "aria-expanded": !closed,
            "aria-label": (closed ? "Expand " : "Collapse ") + blockName(item),
            onClick: app.toggleFold.bind(null, id),
          },
          icon(closed ? "right" : "down", 13),
        )
      : box("indent"),
    h(
      "button",
      {
        title: caption,
        "data-node": id,
        className: "line " + def.category + (selected === id ? " picked" : ""),
        onClick: app.select.bind(null, id),
      },
      icon(paths[blockKind(item)] ? blockKind(item) : def.icon, 15),
      h("span", {}, caption),
    ),
  );
}
// Flatten just the expanded rows. The outline and workbench scroll separately,
// so they have separate visibility windows and share the focus rules.
const OutlineGroup = memo(
  function OutlineGroup({ rows, selected, app }) {
    const [show, props] = useRowWindow(
      "calc(" + rows.length + " * var(--outline-height))",
      !!selected,
    );
    return createElement(
      "div",
      props,
      show ? rows.map((row) => outlineRow(row, selected, app)) : null,
    );
  },
  (a, b) =>
    a.selected === b.selected &&
    a.rows.length === b.rows.length &&
    a.rows.every(({ item, depth, closed }, i) => {
      const row = b.rows[i];
      return item === row.item && depth === row.depth && closed === row.closed;
    }),
);
function Outline({ app, nodes, root, selected, folded }) {
  const groups = useMemo(() => {
    const closedIds = new Set(folded),
      rows = [];
    function visit(id, depth) {
      const item = nodes[id],
        closed = closedIds.has(id);
      rows.push({ item, depth, closed });
      if (!closed) for (const child of item.children) visit(child, depth + 1);
    }
    visit(root, 0);
    if (rows.length < 100) return [rows];
    const groups = [];
    for (let i = 0; i < rows.length; i += 32)
      groups.push(rows.slice(i, i + 32));
    return groups;
  }, [nodes, root, folded]);
  if (groups.length === 1)
    return groups[0].map((row) => outlineRow(row, selected, app));
  return groups.map((rows, i) =>
    createElement(OutlineGroup, {
      key: i,
      rows,
      app,
      selected: rows.some((row) => row.item.id === selected) ? selected : null,
    }),
  );
}

export function view(h, Drag, Drop, app) {
  const { store, dispatch, ui, command } = app;
  const {
    project,
    selected,
    undo,
    redo,
    saved,
    saveIssue,
    zoom,
    positions,
    device,
    side,
    pane,
    compact,
    returnPane,
    propertiesOnly,
    focus,
    collapsed,
    clipboard,
    folded,
    library: savedBlocks,
    full,
    category = "Layout",
    query = "",
    code,
    busy,
    fileDialog,
    day,
    muted,
    free,
    earned,
    quest,
    message,
  } = store.getState();
  const root = project.root,
    nodes = project.nodes,
    n = nodes[selected],
    parent = nodes[n.parent];
  const pos = parent?.children.indexOf(selected);
  const button = (
    name,
    title,
    fn,
    disabled = false,
    cls = "",
    label = "",
    pressed = undefined,
  ) =>
    h(
      "button",
      {
        className: cls,
        title,
        "aria-label": title,
        "aria-pressed": pressed,
        disabled,
        onClick: fn,
      },
      icon(name),
      label,
    );
  const { select } = app;
  const host = editHost(nodes, n);
  const current = quest === null ? null : progress(project)[quest];
  const unlocked = level(earned);
  const showProps = !compact || pane === "edit";
  const showInventory = side === "inventory" && (!compact || pane === "blocks");
  const vars = showProps
    ? nodes[root].children
        .map((id) => nodes[id])
        .filter((x) => x.type === "MakeVariable")
        .map((x) => x.props.variable)
    : [];

  const help = showProps && blockHelp(n);
  const modes = showProps
    ? host.children
        .map((k) => nodes[k])
        .filter((x) => blocks[x.type].category === "Style")
    : [];
  const owners =
    modes.length && blocks[host.type].describe(host.props, modes).owners;
  const rail = compact && quest === null;
  const activeCategory = category || (rail ? "Layout" : "");
  const path = [];
  for (let t = n; t; t = nodes[t.parent]) path.unshift(t);
  const selectedPath = new Set(path);
  // An ordinary selection only changes the two selection paths. A known move
  // also affects the two parent chains, including when restored by undo.
  const moving =
    app.renderedRoot === root && movedBlock(app.renderedNodes, nodes);
  const reuse =
    app.renderedRoot === root &&
    app.renderedPositions === positions &&
    (app.renderedNodes === nodes || moving);
  const changedPath = new Set(selectedPath);
  if (moving) {
    for (const map of [app.renderedNodes, nodes]) {
      for (let item = map[moving]; item; item = map[item.parent])
        changedPath.add(nodes[item.id]);
    }
  }
  // Immer preserves untouched node identities. Also compare child elements so
  // an edit or selection inside a deeply nested branch reaches its ancestors.
  const sameChildren = (a, b) =>
    a.length === b.length && a.every((child, i) => child === b[i]);
  function block(id) {
    const item = nodes[id],
      active = selected === id,
      prev = app.blockRows.get(item);
    if (reuse && prev && !prev.containsSelection && !changedPath.has(item))
      return prev;
    const floating = id !== root && positions.get(id)?.root === root;
    const children = item.children.map(block);
    if (
      prev &&
      prev.floating === floating &&
      prev.active === active &&
      sameChildren(children, prev.children)
    )
      return prev;
    const b = blocks[item.type],
      row =
        b.container || item.type === "WhenClicked" || item.children.length > 0;
    const branch = makeBranch(
      app,
      Drag,
      Drop,
      item,
      row,
      children,
      prev?.parts || { gaps: [] },
      active,
      selectedPath.has(item),
      floating,
    );
    app.blockRows.set(item, branch);
    return branch;
  }
  function move(index) {
    dispatch({ type: "move", id: selected, parent: n.parent, index });
  }
  function optionName(o, k) {
    if (k === "level") return "H" + o;
    if (k === "operation")
      return { add: "Add", set: "Set value", toggle: "Toggle 0 and 1" }[o];
    if (typeof o !== "string") return o;
    if (k === "font")
      return (
        {
          inherit: "Use parent font",
          "system-ui": "System font",
          monospace: "Monospace",
        }[o] || o
      );
    if (k === "direction") return o === "row" ? "Horizontal" : "Vertical";
    return o
      .replace(/^flex-/, "")
      .replaceAll("-", " ")
      .replace(/^./, (c) => c.toUpperCase());
  }
  function prop(k) {
    const value = n.props[k],
      numeric = typeof value === "number";
    const [min, max] = limits(k);
    const attrs = {
      id: "field-" + k,
      value,
      onChange: (e) =>
        dispatch({
          type: "setProp",
          id: selected,
          key: k,
          value: numeric
            ? Math.min(max, Math.max(min, Math.round(Number(e.target.value))))
            : e.target.value,
        }),
    };
    const title = fieldLabel(n, k);
    let hint = "";
    if (
      (k === "src" || k === "href") &&
      value &&
      !blocks[n.type].describe(n.props).attrs[k]
    ) {
      hint =
        k === "href"
          ? "Use http://, https://, mailto:, tel: or a # link."
          : n.type === "Image"
            ? "Use an http://, https:// or image data URL."
            : "Use a URL starting with http:// or https://.";
      attrs["aria-invalid"] = true;
      attrs["aria-describedby"] = attrs.id + "-hint";
    }
    if (k === "variable" && n.type === "MakeVariable") {
      const update = attrs.onChange;
      attrs.onChange = (e) => {
        const proposed = e.target.value;
        if (proposed !== value && vars.includes(proposed))
          return app.notice(
            "Another variable on this page already uses that name.",
          );
        update(e);
      };
    }
    let field;

    if (k === "pageId") {
      field = h(
        "select",
        attrs,
        h(
          "option",
          { value: "" },
          n.type === "Link" ? "Custom URL" : "Stay on this page",
        ),
        ...project.pages.map((page) =>
          h("option", { key: page.id, value: page.id }, page.name),
        ),
      );
    } else if (k === "variable" && n.type !== "MakeVariable" && vars.length)
      field = h(
        "select",
        attrs,
        ...[...new Set([value, ...vars])].map((v) =>
          h("option", { key: v, value: v }, v || "(unnamed)"),
        ),
      );
    else if (k === "textAlign")
      field = h(
        "div",
        {
          className: "alignButtons",
          role: "group",
          "aria-label": "Text alignment",
        },
        ...options[k].map((align) =>
          h(
            "button",
            {
              type: "button",
              key: align,
              title: "Align " + align,
              "aria-label": "Align " + align,
              "aria-pressed": value === align,
              onClick: () =>
                dispatch({
                  type: "setProp",
                  id: selected,
                  key: k,
                  value: align,
                }),
            },
            icon(align, 17),
          ),
        ),
      );
    else if (options[k])
      field = h(
        "select",
        attrs,
        ...options[k].map((o) =>
          h("option", { key: o, value: o }, optionName(o, k)),
        ),
      );
    else if (numeric)
      field = box(
        "range",
        h("input", {
          ...attrs,
          id: undefined,
          "aria-label": title + " slider",
          type: "range",
          style: { "--progress": ((value - min) / (max - min)) * 100 + "%" },
          min,
          max,
        }),
        h(NumberField, { key: selected, ...attrs, min, max }),
      );
    else if (["text", "items"].includes(k))
      field = h("textarea", { ...attrs, rows: 2 });
    else if (isColor(k))
      field = box(
        "colourField",
        nativeColour
          ? h("input", { ...attrs, type: "color" })
          : h("span", {
              className: "swatch",
              "aria-hidden": true,
              style: { backgroundColor: value },
            }),
        h("input", {
          key: selected + k + value,
          id: nativeColour ? undefined : attrs.id,
          defaultValue: value,
          "aria-label": nativeColour ? title + " hex" : undefined,
          spellCheck: false,
          autoCapitalize: "none",
          maxLength: 7,
          onBlur: (e) => {
            if (/^#[0-9a-f]{6}$/i.test(e.target.value)) attrs.onChange(e);
            else e.target.value = value;
          },
          onKeyDown: (e) => {
            if (e.key === "Enter") e.target.blur();
          },
        }),
      );
    else if (k === "src" && ["Image", "Video"].includes(n.type))
      field = h(MediaField, { key: selected, app, node: n, attrs, icon });
    else
      field = h("input", {
        ...attrs,
        type: "text",
        placeholder:
          k === "href"
            ? "https://… or mailto:…"
            : k === "src"
              ? "https://…"
              : undefined,
      });
    return h(
      "div",
      { key: k, className: "field field-" + k },
      k === "textAlign"
        ? h("span", {}, "Text alignment")
        : h("label", { htmlFor: attrs.id }, title),
      field,
      hint
        ? h("small", { id: attrs.id + "-hint", className: "error" }, hint)
        : null,
    );
  }
  const fieldKeys = !showProps
    ? []
    : Object.keys(n.props).filter((k) => showField(n, k, project.pages.length));
  const layoutKeys = [
    "width",
    "height",
    "padding",
    "margin",
    "position",
    "top",
    "left",
    "alignSelf",
    "textAlign",
  ];
  const common = layoutKeys.filter((k) => fieldKeys.includes(k));
  const unique = fieldKeys.filter((k) => !layoutKeys.includes(k));
  if (unique.includes("href") && unique.includes("pageId")) {
    unique.splice(unique.indexOf("pageId"), 1);
    unique.splice(unique.indexOf("href"), 0, "pageId");
  }
  const fields = unique.map(prop);
  if (common.length && unique.length)
    fields.push(
      h(Dimensions, { key: selected, renderFields: () => common.map(prop) }),
    );
  else fields.push(...common.map(prop));

  const filename =
    (project.name.replace(/[^a-z0-9_-]+/gi, "-") || "site") + ".webcraft";
  function saveProject() {
    const size = download(filename + ".json", snapshot(project));
    if (size > MAX_PROJECT_BYTES) {
      alert(
        "Your copy exceeds WebCraft’s 16 MB import limit. Reduce the project size and download it again before leaving.",
      );
      return false;
    }
    return true;
  }
  const askHome = () => ui({ fileDialog: "leave" });
  async function exportSite() {
    ui({ busy: true });
    try {
      const size = download(filename + ".zip", await buildSite(project, "zip"));
      if (size > MAX_PROJECT_BYTES)
        alert(
          "This ZIP exceeds the 16 MB import limit. Extract webcraft.json and import that file separately if it fits.",
        );
    } catch (e) {
      alert(e.message);
    } finally {
      ui({ busy: false });
    }
  }
  const categoryIcons = {
    Layout: "grid",
    Text: "text",
    Media: "image",
    Style: "palette",
    Events: "bolt",
    State: "memory",
    Logic: "branch",
    Saved: "bookmark",
  };
  const optionsMenu = (title, glyph, ...items) =>
    h(
      "details",
      { className: "menu" },
      h("summary", { title, "aria-label": title }, icon(glyph)),
      box("menuItems", ...items),
    );
  const menuAction = (glyph, label, fn, disabled) =>
    button(glyph, label, fn, disabled, "", label);
  const fileActions = [
    ...(!saved
      ? [
          h(
            "p",
            { className: "saveWarning", role: "alert" },
            saveMessages[saveIssue],
          ),
          saveIssue === "changed"
            ? menuAction("import", "Open saved version", app.openLatest)
            : null,
          saveIssue === "unreadable"
            ? menuAction(
                "export",
                "Download original save",
                app.downloadOriginal,
              )
            : null,
          menuAction("check", "Save this version", app.saveHere),
          h("hr", {}),
        ]
      : []),
    menuAction("edit", "Rename project", () => {
      requestAnimationFrame(() => document.querySelector("#name")?.select());
    }),
    menuAction("export", "Download project JSON", saveProject),
    menuAction(
      "import",
      "Import project",
      () => ui({ fileDialog: "import" }),
      busy,
    ),
    h("hr", {}),
    menuAction("home", "Back to home", askHome),
    menuAction("book", "User guide", () =>
      window.open("./guide.html", "_blank", "noopener"),
    ),
    menuAction(day ? "moon" : "sun", day ? "Night theme" : "Day theme", () =>
      ui({ day: !day }),
    ),
    menuAction(
      muted ? "mute" : "sound",
      muted ? "Enable sounds" : "Mute sounds",
      () => ui({ muted: !muted }),
    ),
  ];
  const changeCategory = (key) => {
    ui({ category: category === key && !query ? "" : key, query: "" });
    requestAnimationFrame(() => {
      const panel = document.querySelector(".catalog"),
        heading = panel?.querySelector('[aria-expanded="true"]');
      if (heading) {
        if (getComputedStyle(panel).overflowY === "visible")
          heading.scrollIntoView({ block: "start" });
        else panel.scrollTop = heading.offsetTop - 8;
      }
    });
  };
  const savedList =
    !showInventory || activeCategory !== "Saved"
      ? []
      : savedBlocks.length
        ? savedBlocks.map((record, i) =>
            h(
              "div",
              { className: "savedRow", key: i },
              h(
                "button",
                {
                  title: "Insert " + record.name,
                  onClick: () => {
                    command("reuse", record);
                    ui({ pane: "canvas" });
                  },
                },
                icon("plus", 16),
                h(
                  "span",
                  {},
                  record.name,
                  h("small", {}, blockName(record.entry)),
                ),
              ),
              button("trash", "Remove " + record.name, () =>
                command("remove", record),
              ),
            ),
          )
        : [
            h(
              "small",
              { className: "emptyList" },
              compact
                ? "In Build, open Block actions (…) and choose Save reusable block."
                : "Use the bookmark in the workbench to save a block here.",
            ),
          ];
  const tileList = h(TileList, {
    app,
    Drag,
    query,
    rail,
    activeCategory,
    free,
    compact,
    unlocked,
    goal: current?.kind,
  });
  function categoryGroup(c) {
    const opened = c === category;
    return h(
      "div",
      { key: c, className: "group " + c + (opened ? " open" : "") },
      h(
        "button",
        {
          className: "category",
          "aria-expanded": opened,
          onClick: () => changeCategory(c),
        },
        icon(categoryIcons[c], 18),
        c,
        icon("down", 15),
      ),
      opened
        ? c === "Saved"
          ? box("collection", ...savedList)
          : tileList
        : null,
    );
  }
  const guideOpen = quest !== null;
  function phoneCatalog() {
    const searching = !!query.trim();
    return box(
      "phoneCatalog",
      !searching &&
        h(
          "nav",
          { className: "categories", "aria-label": "Block categories" },
          ...[...categories, "Saved"].map((c) =>
            h(
              "button",
              {
                key: c,
                className: c,
                "aria-pressed": c === activeCategory,
                onClick: () => ui({ category: c }),
              },
              icon(categoryIcons[c], 20),
              c,
            ),
          ),
        ),
      box(
        "catalog",
        !searching && activeCategory === "Saved"
          ? box("collection", ...savedList)
          : tileList,
      ),
    );
  }
  const openQuest = () => {
    const next = guideOpen ? null : Math.min(3, unlocked);
    ui({
      quest: next,
      query: "",
      pane: "blocks",
      focus: false,
      side: "inventory",
      category:
        next === null
          ? category
          : blocks[progress(project)[next]?.kind]?.category || "Layout",
    });
  };
  const changePane = (next) =>
    ui({ pane: next, collapsed: false, focus: false });
  const moveTools = [
    button("up", "Move up", () => move(pos - 1), !parent || pos === 0),
    button(
      "down",
      "Move down",
      () => move(pos + 2),
      !parent || pos === parent.children.length - 1,
    ),
  ];
  const action = compact ? menuAction : button;
  const blockActions = [
    action("duplicate", "Duplicate block", () => command("duplicate"), !parent),
    action("copy", "Copy block", () => command("copy"), !parent),
    action("paste", "Paste block", () => command("paste"), !clipboard),
    action("bookmark", "Save reusable block", () => command("save"), !parent),
  ];
  const editTools = compact
    ? box(
        "actions",
        ...moveTools,
        optionsMenu("Block actions", "more", ...blockActions),
      )
    : box("actions", ...blockActions);

  const rootBranch = block(root);
  app.renderedPositions = positions;
  const loose = [];
  function assembly(id, position, branch) {
    return h(
      "div",
      {
        key: id,
        className: id === root ? "assembly pageStack" : "assembly loose",
        style: position ? { left: position.x, top: position.y } : undefined,
      },
      branch.full,
    );
  }
  for (const [id, position] of positions) {
    if (position.root !== root || id === root || !nodes[id]) continue;
    const branch = app.blockRows.get(nodes[id]);
    if (branch?.floating) loose.push(assembly(id, position, branch));
  }
  const tree = assembly(root, positions.get(root), rootBranch);
  app.renderedNodes = nodes;
  app.renderedRoot = root;

  function inspectBlock(e) {
    const id = hoverId(e.target);
    if (!id) return;
    select(id);
    ui({ pane: "edit", focus: false, collapsed: false });
    requestAnimationFrame(() => {
      const field = document.querySelector(
        ".inputs .field :is(textarea,select,input:not([type=range]))",
      );
      field?.focus();
      if (field?.matches("textarea,input[type=text]")) field.select();
    });
  }
  return h(
    "div",
    {
      className: "shell" + (focus ? " focus" : "") + (full ? " expanded" : ""),
      "data-pane": pane,
    },
    h(
      "header",
      { inert: full ? "" : undefined },
      h(
        "a",
        {
          className: "brand",
          href: "./index.html",
          onClick: (event) => {
            if (
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            event.preventDefault();
            askHome();
          },
          "aria-label": "Back to home",
          title: "Back to WebCraft home",
        },
        icon("left", 17),
        h("img", {
          src: document.getElementById(compact ? "small-mark" : "brand-mark")
            .href,
          alt: "WebCraft",
        }),
        h(Wordmark),
      ),
      box(
        "project",
        h("input", {
          id: "name",
          "aria-label": "Project name",
          value: project.name,
          placeholder: "Untitled",
          maxLength: 60,
          onChange: (e) => dispatch({ type: "rename", value: e.target.value }),

          onKeyDown: (e) => {
            if (["Enter", "Escape"].includes(e.key)) e.currentTarget.blur();
          },
        }),
        optionsMenu("Project menu", "down", ...fileActions),
      ),
      box(
        "history",
        button("undo", "Undo", () => dispatch({ type: "undo" }), !undo),
        button("redo", "Redo", () => dispatch({ type: "redo" }), !redo),
      ),
      h(
        saved ? "div" : "button",
        {
          onClick: saved
            ? undefined
            : () => document.querySelector(".project summary")?.click(),
          "aria-label": saved
            ? undefined
            : "Unsaved changes. Open save options",
          className: "saved" + (saved ? "" : " error"),
          title: saved
            ? "Saved locally"
            : saveMessages[saveIssue] + " Open save options.",
        },
        icon(saved ? "check" : "info", 15),
        h("span", {}, saved ? "Saved" : "Unsaved"),
      ),
      box(
        "publish",
        button(
          day ? "moon" : "sun",
          day ? "Switch to dark theme" : "Switch to light theme",
          () => ui({ day: !day }),
          false,
          "themeToggle",
        ),
        button(
          "trophy",
          "Quests",
          openQuest,
          false,
          "quests" + (guideOpen ? " on" : ""),
          h("span", {}, "Quests"),
        ),
        button(
          "eye",
          "Preview",
          () => ui({ full: true }),
          false,
          "secondary",
          h("span", {}, "Preview"),
        ),
        button(
          "export",
          "Export ZIP",
          exportSite,
          busy,
          "primary",
          h("span", {}, busy ? "Working…" : "Export ZIP"),
        ),
      ),
    ),
    h(
      "main",
      {},
      h(
        "aside",
        {
          inert: full ? "" : undefined,
          "data-delete-zone": showInventory ? "inventory" : undefined,
        },
        box(
          "panels",
          ...["inventory", "outline"].map((key, i) =>
            h(
              "button",
              {
                key,
                "aria-pressed": side === key,
                onClick: () => ui({ side: key }),
              },
              icon(i ? "layers" : "grid", 17),
              i ? "Outline" : "Inventory",
            ),
          ),
        ),
        showInventory
          ? box(
              "inventory",
              box(
                "find",
                icon("search", 17),
                h("input", {
                  className: "search",
                  type: "search",
                  placeholder: "Search blocks",
                  title: "Search all blocks (Ctrl + K)",
                  "aria-label": "Search all blocks",
                  value: query,
                  onChange: (e) => ui({ query: e.target.value }),
                }),
                !query ? h("kbd", {}, "Ctrl K") : null,
              ),
              rail
                ? phoneCatalog()
                : box(
                    "catalog",
                    ...(query.trim()
                      ? [tileList]
                      : [...categories, "Saved"].map(categoryGroup)),
                  ),
              guideOpen ? guide(h, app, store.getState()) : null,
            )
          : null,
        side === "outline" && (!compact || pane === "blocks")
          ? box(
              "hierarchy",
              box(
                "outline",
                h(Outline, { app, nodes, root, selected, folded }),
              ),
              box(
                "moves",
                ...moveTools,
                h(
                  "select",
                  {
                    "aria-label": "Move into block",
                    disabled: !parent,
                    value: "",
                    onChange: (e) => {
                      if (e.target.value)
                        dispatch({
                          type: "move",
                          id: selected,
                          parent: e.target.value,
                        });
                    },
                  },
                  h("option", { value: "" }, "Move into…"),
                  ...moveTargets(nodes, root, blocks[n.type].category).map(
                    (x, i) =>
                      h(
                        "option",
                        {
                          key: x.id,
                          value: x.id,
                          disabled: !!reason(project, selected, x.id),
                        },
                        x.id === root
                          ? "Page"
                          : blockName(x) +
                              " " +
                              (i + 1) +
                              " · " +
                              (x.props.text ||
                                nodes[x.children[0]]?.props.text ||
                                blockSummary(x)),
                      ),
                  ),
                ),
              ),
            )
          : null,
      ),
      h(
        "section",
        { inert: full ? "" : undefined },
        h(
          "h2",
          {},
          button(
            "panel",
            "Toggle sidebar",
            () => ui({ pane: pane === "blocks" ? "canvas" : "blocks" }),
            false,
            "drawerToggle",
            "",
            pane === "blocks",
          ),
          icon("cube"),
          h("span", { className: "benchName" }, "Workbench"),
          h(PagePicker, {
            app,
            project,
            icon,
            adding: store.getState().addingPage,
          }),
          box(
            "zoom",
            button(
              "minus",
              "Zoom out",
              () => ui({ zoom: zoom - 10 }),
              zoom <= 50,
            ),
            h(
              "button",
              {
                onClick: () => ui({ zoom: 100 }),
                title: "Reset zoom",
                "aria-label": "Reset zoom to 100%, currently " + zoom + "%",
              },
              zoom + "%",
            ),
            button(
              "plus",
              "Zoom in",
              () => ui({ zoom: zoom + 10 }),
              zoom >= 160,
            ),
            button(
              focus ? "exitFocus" : "arrows",
              focus ? "Exit focus mode" : "Focus mode",
              () => ui({ focus: !focus, pane: "canvas" }),
              false,
              "focusBtn" + (focus ? " on" : ""),
            ),
          ),
          button(
            "code",
            code ? "Close code" : "Blueprint",
            () => ui({ code: !code }),
            false,
            "blueprintToggle" + (code ? " on" : ""),
            h("span", {}, code ? "Close code" : "Blueprint"),
            !!code,
          ),
        ),
        h(
          "div",
          {
            className: "canvas",
            ...app.dropFiles,
            ref: app.bindDrag,
            onDoubleClick: inspectBlock,
          },
          h(
            "div",
            { className: "stack", style: { zoom: zoom / 100 } },
            tree,
            ...loose,
          ),
        ),
        loose.length || positions.has(root)
          ? button(
              "fit",
              "Tidy workbench",
              app.layout.tidy,
              false,
              "tidy",
              h("span", null, "Tidy up"),
            )
          : null,
        h("div", { id: "hint", role: "status" }),
        box(
          "benchFooter",
          h(
            "nav",
            { className: "trail", "aria-label": "Selected block path" },
            ...path.map((t) =>
              h(
                "button",
                {
                  key: t.id,
                  "aria-current": t.id === selected ? "location" : undefined,
                  onClick: () => select(t.id),
                },
                blockName(t),
              ),
            ),
          ),
          editTools,
        ),
        code
          ? h(
              Suspense,
              {
                fallback: h(
                  "div",
                  { className: "blueprint", role: "status" },
                  "Loading code…",
                ),
              },
              h(Blueprint, { project, selected, notice: app.notice }),
            )
          : null,
      ),
      h(
        "article",
        {
          className:
            (collapsed ? "collapsed" : "") +
            (compact && propertiesOnly ? " propertiesOnly" : ""),
        },
        box(
          "world" + (full ? " full" : ""),
          h(
            "h2",
            {},
            h("i", { className: "liveDot" }),
            compact && !full ? "Tap to edit" : "World view",
            box(
              "devices",
              ...[
                ["fit", "Fit", 0],
                ["desktop", "Desktop", 1280],
                ["tablet", "Tablet", 768],
                ["phone", "Phone", 375],
              ].map(([glyph, name, size]) =>
                button(
                  glyph,
                  name + (size ? " · " + size + " px" : " to panel"),
                  () => ui({ device: size }),
                  false,
                  device === size ? "on" : "",
                  "",
                  device === size,
                ),
              ),
              button(
                full ? "close" : "expand",
                full ? "Close preview" : "Expand preview",
                () => ui({ full: !full }),
              ),
            ),
          ),
          h(Viewport, { width: device, compact }),
        ),
        showProps &&
          h(
            "div",
            { className: "props", inert: full ? "" : undefined },
            h(
              "h2",
              {},
              h(
                "button",
                {
                  className: "collapseProps",
                  "aria-expanded": !collapsed,
                  onClick: () => ui({ collapsed: !collapsed }),
                },
                icon("sliders"),
                "Tinker panel",
                icon(collapsed ? "up" : "down", 14),
              ),
              compact &&
                button(
                  propertiesOnly ? "fit" : "expand",
                  propertiesOnly ? "Show live preview" : "Expand properties",
                  () => ui({ propertiesOnly: !propertiesOnly }),
                  false,
                  "propertySize",
                ),
              h(
                "small",
                { className: "tag " + blocks[n.type].category },
                compact &&
                  icon(
                    paths[blockKind(n)] ? blockKind(n) : blocks[n.type].icon,
                    17,
                  ),
                blockName(n),
              ),
              button(
                "trash",
                "Delete block",
                () => dispatch({ type: "delete", id: selected }),
                !parent,
                "deleteBlock",
              ),
              compact &&
                button(
                  "check",
                  "Done",
                  () => changePane(returnPane),
                  false,
                  "done",
                  "Done",
                ),
            ),
            box(
              "inputs",
              ...modes.map((m) =>
                h(
                  "small",
                  { key: m.id },
                  blockName(m) +
                    " · " +
                    (Object.keys(owners)
                      .filter((k) => owners[k] === m.id)
                      .map((k) => styleLabels[k])
                      .join(", ") || "Overridden"),
                ),
              ),
              n.props.variable !== undefined && !vars.includes(n.props.variable)
                ? h(
                    "small",
                    {},
                    "This variable starts at 0. Add Make Variable to choose a starting value.",
                  )
                : null,
              n.type === "Repeat"
                ? h(
                    "small",
                    {},
                    "The first 50 lines are used. Add a Text block inside Repeat and enter {{item}} to show each value.",
                  )
                : null,
              n.type === "WhenClicked" && !n.children.length
                ? h(
                    "small",
                    {},
                    "Add Set Variable from State to choose what happens when the button is clicked.",
                  )
                : null,
              ...fields,
              h(
                "details",
                { className: "concept", key: "learn" + selected },
                h(
                  "summary",
                  {},
                  icon("book", 16),
                  "Learn about " + blockName(n),
                ),
                help.text,
                " ",
                h(
                  "a",
                  {
                    href: help.url,
                    "aria-label":
                      "Read the " +
                      blockName(n) +
                      " guide (opens in a new tab)",
                    target: "_blank",
                    rel: "noopener noreferrer",
                  },
                  "Read guide ↗",
                ),
              ),
            ),
          ),
      ),
    ),
    h(
      "nav",
      { className: "compactNav", "aria-label": "Editor panels" },
      ...[
        ["blocks", "grid", "Blocks"],
        ["canvas", "cube", "Build"],
        ["world", "eye", "View"],
        ["edit", "sliders", "Edit"],
      ].map(([key, glyph, name]) =>
        h(
          "button",
          {
            key,
            "data-delete-zone": key === "blocks" ? "blocks" : undefined,
            "aria-pressed": key === pane,
            onClick: () => changePane(key),
          },
          icon(glyph),
          name,
        ),
      ),
    ),
    message ? h("div", { role: "status", className: "toast" }, message) : null,
    fileDialog &&
      h(ProjectDialog, {
        mode: fileDialog,
        name: project.name,
        saved,
        icon,
        onCancel: () => ui({ fileDialog: null }),
        onSave: saveProject,
        onHome: app.goHome,
        onOpen: (incoming) => {
          dispatch({ type: "import", project: incoming });
          ui({ pane: "canvas", fileDialog: null });
          app.notice("Project opened");
        },
      }),
  );
}
