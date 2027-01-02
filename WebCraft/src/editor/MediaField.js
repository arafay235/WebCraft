import { blocks } from "../blocks/blocks.js";
import { createElement as h, useRef, useState } from "react";
import { formats, insertFile, isFileDrag } from "./media.js";

export function MediaField({ app, node, attrs, icon }) {
  const picker = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const video = node.type === "Video";
  const source = node.props.src;
  const local = /^data:(image|video)\//i.test(source);
  const kind = video ? "video" : "image";
  const sample = !video && source === blocks.Image.defaults.src;
  const label = (local && !sample ? "Replace " : "Upload ") + kind;

  async function select(files) {
    if (!files.length || busy) return;
    setBusy(true);
    setError("");
    try {
      await insertFile(app, files, { id: node.id });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return h(
    "div",
    {
      className: "mediaField" + (over ? " over" : ""),
      onDragOver: (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setOver(true);
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOver(false);
      },
      onDrop: (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        setOver(false);
        select(Array.from(e.dataTransfer.files));
      },
    },
    h("input", {
      ref: picker,
      type: "file",
      hidden: true,
      accept: formats[node.type].join(","),
      onChange: (e) => {
        const files = Array.from(e.target.files);
        e.target.value = "";
        select(files);
      },
    }),
    h(
      "div",
      { className: "fileDrop" },
      h(
        "button",
        {
          type: "button",
          className: "chooseMedia",
          "aria-label": label,
          onClick: () => picker.current.click(),
          disabled: busy,
        },
        local && !video
          ? h("img", { src: source, alt: "" })
          : h(
              "span",
              { className: "fileGlyph" },
              icon(local ? "Video" : "import", 21),
            ),
        h(
          "span",
          null,
          h(
            "strong",
            null,
            busy ? "Reading file…" : over ? "Drop to insert" : label,
          ),
          h(
            "small",
            null,
            local
              ? (sample
                  ? "Sample image"
                  : video
                    ? "Local video"
                    : "Local image") + " · Choose or drop a file"
              : "Browse files or drop one here",
          ),
        ),
      ),
      local &&
        h(
          "button",
          {
            className: "removeMedia",
            title: "Remove " + kind,
            "aria-label": "Remove " + kind,
            disabled: busy,
            onClick: () => {
              setError("");
              app.dispatch({
                type: "setMedia",
                id: node.id,
                kind: node.type,
                src: "",
                alt: "",
              });
            },
          },
          icon("close", 16),
        ),
    ),
    error && h("small", { role: "alert", className: "error" }, error),
    h("input", {
      ...attrs,
      type: "url",
      value: local ? "" : source,
      spellCheck: false,
      autoCapitalize: "none",
      placeholder: local ? "Paste a URL to replace" : "Or paste a direct URL",
      onChange: (e) => {
        setError("");
        attrs.onChange(e);
      },
    }),
    h(
      "small",
      null,
      (video ? "MP4, WebM, MOV or Ogg" : "PNG, JPG, WebP, GIF or AVIF") +
        " · 7 MB total per project",
    ),
  );
}
