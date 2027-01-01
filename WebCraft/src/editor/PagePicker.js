import { createElement as h, useEffect, useRef, useState } from "react";
import {
  currentPage,
  nameError,
  pageCapacityError,
  copyName,
} from "./pages.js";

const forms = {
  addPage: "New page",
  renamePage: "Rename page",
  duplicatePage: "Duplicate page",
  deletePage: "Delete page",
};

export function PagePicker({ app, project, icon, adding }) {
  const menu = useRef(),
    input = useRef();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("");
  const [name, setName] = useState("");
  const page = currentPage(project);
  const multiple = project.pages.length > 1;
  const home = project.pages[0];
  const capacityError = mode && pageCapacityError(project, mode);
  const error =
    capacityError ||
    (mode &&
      nameError(project, name, mode === "renamePage" ? page.id : undefined));
  function start(action) {
    setName(
      action === "renamePage"
        ? page.name
        : action === "duplicatePage"
          ? copyName(project, page.name)
          : "",
    );
    setMode(action);
  }
  function finish(action) {
    menu.current.open = false;
    setMode("");
    app.dispatch(action);
    menu.current.querySelector("summary").focus({ preventScroll: true });
  }
  useEffect(() => {
    if (adding) {
      menu.current.open = true;
      start("addPage");
      app.ui({ addingPage: false });
    }
  }, [adding]);
  useEffect(() => {
    if (mode) input.current?.select();
    else if (open) {
      const current = menu.current.querySelector('[aria-current="page"]');
      current?.scrollIntoView({ block: "nearest" });
    }
  }, [mode, open]);
  function tool(action, glyph, label) {
    return h(
      "button",
      {
        type: "button",
        title: label,
        "aria-label": label,
        onClick: () => start(action),
      },
      icon(glyph, 16),
      h("span", { className: "pageActionLabel" }, label.replace(/ page$/, "")),
    );
  }
  function form() {
    const deleting = mode === "deletePage";
    const fallback = home.id === page.id ? project.pages[1] : home;
    return h(
      "form",
      {
        onSubmit: (e) => {
          e.preventDefault();
          if (!deleting && error) return;
          finish({ type: mode, name: name.trim() });
        },
      },
      h("strong", {}, forms[mode]),
      deleting
        ? h(
            "p",
            {},
            "Delete “" +
              page.name +
              "” and its blocks? Links and buttons targeting this page will go to “" +
              fallback?.name +
              "”. You can undo this.",
          )
        : h("input", {
            ref: input,
            "aria-label": "Page name",
            placeholder: "Page name",
            maxLength: 60,
            required: true,
            value: name,
            onChange: (e) => setName(e.target.value),
          }),
      !deleting && (name || capacityError) && error
        ? h("small", { role: "alert" }, error)
        : null,
      h(
        "div",
        { className: "pageConfirm" },
        h("button", { type: "button", onClick: () => setMode("") }, "Cancel"),
        h(
          "button",
          {
            type: "submit",
            disabled: !deleting && !!error,
            className: deleting ? "removePage" : "primary",
          },
          deleting
            ? "Delete"
            : mode === "renamePage"
              ? "Rename"
              : mode === "duplicatePage"
                ? "Duplicate"
                : "Create page",
        ),
      ),
    );
  }
  return h(
    "details",
    {
      ref: menu,
      className: "menu pages",
      onToggle: (e) => {
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) setMode("");
      },
    },
    h(
      "summary",
      {
        "aria-label": "Pages, current page " + page.name,
        title: "Pages · " + page.name,
      },
      icon("Page", 15),
      h("span", {}, page.name),
      icon("down", 14),
    ),
    h(
      "div",
      { className: "menuItems pageMenu" },
      !open && !mode
        ? null
        : mode
          ? form()
          : h(
              "div",
              {},
              h(
                "div",
                { className: "pageTitle" },
                h("strong", {}, "Pages"),
                h(
                  "button",
                  { onClick: () => start("addPage") },
                  icon("plus", 15),
                  "New page",
                ),
              ),
              h(
                "div",
                { className: "pageList" },
                ...project.pages.map((item) =>
                  h(
                    "button",
                    {
                      key: item.id,
                      "aria-current": item === page ? "page" : undefined,
                      title:
                        item === home ? item.name + " (home page)" : item.name,
                      onClick: () =>
                        finish({ type: "switchPage", id: item.id }),
                    },
                    icon(item === home ? "home" : "Page", 16),
                    h("span", {}, item.name),
                    item === page ? icon("check", 16) : null,
                  ),
                ),
              ),
              h("hr", {}),
              h(
                "div",
                { className: "pageActions" },
                h("span", { title: page.name }, page.name),
                tool("renamePage", "edit", "Rename page"),
                tool("duplicatePage", "duplicate", "Duplicate page"),
                multiple ? tool("deletePage", "trash", "Delete page") : null,
              ),
              multiple && page !== home
                ? h(
                    "button",
                    { onClick: () => finish({ type: "makeHome" }) },
                    icon("home", 15),
                    "Set as home page",
                  )
                : null,
              multiple
                ? h(
                    "label",
                    {},
                    h("input", {
                      type: "checkbox",
                      checked: project.navigation,
                      onChange: (e) =>
                        app.dispatch({
                          type: "navigation",
                          value: e.target.checked,
                        }),
                    }),
                    "Show navigation on site",
                  )
                : null,
            ),
    ),
  );
}
