import { cacheUploads } from "./mediaCache.js";
import { createElement as h, useLayoutEffect, useRef, useState } from "react";
import { inspectProjectFile } from "../codegen/files.js";

function fileError(error) {
  if (error.name === "ZodError")
    return "This file has invalid pages, blocks or settings. Choose a WebCraft backup.";
  if (error.name === "SyntaxError")
    return "The project data is damaged or incomplete. Try another copy.";
  return error.message;
}

export function ProjectDialog({
  mode,
  name,
  saved,
  icon,
  onCancel,
  onSave,
  onHome,
  onOpen,
}) {
  const dialog = useRef(null);
  const picker = useRef(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const leaving = mode === "leave";

  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    el.querySelector("h3").focus();
    return () => el.close();
  }, []);

  async function choose(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setChecking(true);
    setResult(null);
    setError("");
    try {
      const data = await inspectProjectFile(file);
      setResult({
        ...data,
        filename: file.name,
        count: Object.keys(data.project.nodes).length,
      });
    } catch (err) {
      setError(fileError(err));
    } finally {
      setChecking(false);
    }
  }

  async function open() {
    setChecking(true);
    const incoming = result.project;
    await cacheUploads(Object.values(incoming.nodes).map((n) => n.props.src));
    if (dialog.current?.open) onOpen(incoming);
  }

  function save() {
    try {
      if (onSave() && leaving) onHome();
    } catch {
      setError(
        "Could not start the download. Stay in the editor and try saving again.",
      );
    }
  }

  const current = h("strong", {}, name.trim() || "Untitled");
  const cancel = h("button", { onClick: onCancel }, "Cancel");
  const pick = h(
    "button",
    {
      className: result ? "secondary" : "primary",
      onClick: () => picker.current.click(),
      disabled: checking,
    },
    icon("import"),
    checking ? "Checking file…" : result ? "Choose another" : "Choose file",
  );

  return h(
    "dialog",
    {
      ref: dialog,
      className: "projectDialog",
      "aria-labelledby": "fileHeading",
      "aria-describedby": "fileHelp",
      onCancel: (event) => {
        event.preventDefault();
        onCancel();
      },
    },
    h(
      "h3",
      { id: "fileHeading", tabIndex: -1 },
      icon(leaving ? "home" : "import", 21),
      leaving ? "Save before going home?" : "Import project",
    ),
    leaving
      ? h(
          "p",
          { id: "fileHelp" },
          "Download ",
          current,
          " as an editable ",
          h("b", {}, ".webcraft.json"),
          " file. Choose Import project to continue on any device.",
        )
      : h("input", {
          type: "file",
          id: "file",
          accept: ".json,.zip",
          ref: picker,
          hidden: true,
          onChange: choose,
        }),
    !leaving &&
      !result &&
      h(
        "p",
        { id: "fileHelp" },
        "Choose a ",
        h("b", {}, ".webcraft.json"),
        " or ",
        h("b", {}, ".webcraft.zip"),
        " file. Older WebCraft JSON files and ZIPs containing webcraft.json also work.",
      ),
    !leaving && !result && h("small", {}, "WebCraft v1 or v2 · Up to 16 MB"),
    result &&
      h(
        "div",
        { className: "fileSummary", role: "status" },
        h(
          "span",
          {},
          icon("check", 16),
          "Compatible · WebCraft v" + result.version,
        ),
        h("strong", {}, result.project.name.trim() || "Untitled"),
        h(
          "p",
          {},
          result.project.pages.length +
            (result.project.pages.length === 1 ? " page" : " pages"),
          " · ",
          result.count + (result.count === 1 ? " block" : " blocks"),
        ),
        h("small", {}, result.filename),
      ),
    result &&
      h(
        "p",
        { id: "fileHelp" },
        "Opening this project replaces ",
        current,
        " in the editor. You can undo this until you reload.",
        result.zip &&
          " Only saved blocks are imported. Changes to React files stay in the ZIP.",
      ),
    result &&
      h(
        "button",
        { className: "backupLink", onClick: save },
        icon("export", 16),
        "Download current project",
      ),
    (leaving || result) &&
      !saved &&
      h(
        "p",
        { className: "fileWarning" },
        "Your current changes aren’t saved in this browser. Download a copy to keep them.",
      ),
    leaving && saved && h("small", {}, "Your draft stays in this browser."),
    error && h("p", { role: "alert", className: "fileWarning" }, error),
    h(
      "div",
      { className: "fileButtons" + (leaving ? " leaving" : "") },
      ...(leaving
        ? [
            h(
              "button",
              { className: "primary", onClick: save },
              icon("export"),
              "Download & go home",
            ),
            h(
              "button",
              { className: "secondary", onClick: onHome },
              "Go home without downloading",
            ),
            cancel,
          ]
        : [
            cancel,
            pick,
            result &&
              h(
                "button",
                { className: "primary", disabled: checking, onClick: open },
                "Open project",
              ),
          ]),
    ),
  );
}
