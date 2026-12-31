import { createElement as h, useEffect, useRef, useState } from "react";
import { EditorView, lineNumbers, Decoration } from "@codemirror/view";
import { EditorState, Compartment } from "@codemirror/state";
import { javascript } from "@codemirror/lang-javascript";
import {
  syntaxHighlighting,
  defaultHighlightStyle,
} from "@codemirror/language";
import { buildSite } from "../codegen/jobs.js";
const highlight = new Compartment();
function sameSource(a, b) {
  return (
    a &&
    a.nodes === b.nodes &&
    a.pages === b.pages &&
    a.name === b.name &&
    a.navigation === b.navigation
  );
}
export function Blueprint({ project, selected, notice }) {
  const host = useRef(),
    editor = useRef(),
    [data, set] = useState(),
    [css, toggle] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const task = setTimeout(
      () =>
        buildSite(project, "code", controller.signal)
          .then((result) => {
            if (!controller.signal.aborted) set({ ...result, project });
          })
          .catch(() => {
            if (!controller.signal.aborted) set(null);
          }),
      100,
    );
    return () => {
      controller.abort();
      clearTimeout(task);
    };
  }, [project.nodes, project.pages, project.name, project.navigation, attempt]);
  useEffect(() => {
    if (!data) return;
    const doc = css ? data.styles : data.code;
    const view = new EditorView({
      parent: host.current,
      doc,
      extensions: [
        lineNumbers(),
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        css
          ? []
          : [
              javascript({ jsx: true }),
              syntaxHighlighting(defaultHighlightStyle),
            ],
        highlight.of([]),
      ],
    });
    editor.current = view;
    return () => {
      view.destroy();
      editor.current = null;
    };
  }, [data, css]);
  useEffect(() => {
    const view = editor.current;
    if (!data || !view) return;
    const doc = css ? data.styles : data.code;
    const name = data.names.get(selected);
    const marker =
      !css && data.marks.has(selected)
        ? data.marks.get(selected)
        : css
          ? "." + name + " {"
          : 'className="' + name + '"';
    const pos = Math.max(0, doc.indexOf(marker));
    const from = view.state.doc.lineAt(pos).from;
    view.dispatch({
      effects: [
        highlight.reconfigure(
          EditorView.decorations.of(
            Decoration.set([Decoration.line({ class: "match" }).range(from)]),
          ),
        ),
        EditorView.scrollIntoView(pos, { y: "center" }),
      ],
    });
  }, [data, selected, css]);
  return h(
    "div",
    { className: "blueprint" },
    h(
      "div",
      { className: "tabs" },
      ...["App.jsx", "styles.css"].map((name, i) =>
        h(
          "button",
          {
            key: name,
            className: css === !!i ? "on" : "",
            "aria-pressed": css === !!i,
            onClick: () => toggle(!!i),
          },
          name,
        ),
      ),

      h(
        "button",
        {
          disabled: !sameSource(data?.project, project),
          title: "Copy " + (css ? "styles.css" : "App.jsx"),
          onClick: async () => {
            const text = css ? data.styles : data.code;
            try {
              await navigator.clipboard.writeText(text);
              notice("Copied " + (css ? "styles.css" : "App.jsx"));
            } catch {
              const range = document.createRange();
              range.selectNodeContents(
                host.current.querySelector(".cm-content"),
              );
              const selected = getSelection();
              selected.removeAllRanges();
              selected.addRange(range);
              notice(
                "Clipboard unavailable. Select all the code and copy it manually.",
              );
            }
          },
        },
        "Copy code",
      ),
    ),
    h("div", { ref: host, className: "code" }),
    data === null
      ? h(
          "div",
          { className: "codeError", role: "alert" },
          "Couldn’t generate the code.",
          h(
            "button",
            {
              onClick: () => {
                set(undefined);
                retry((i) => i + 1);
              },
            },
            "Try again",
          ),
        )
      : !sameSource(data?.project, project)
        ? h("span", { role: "status" }, "Generating code…")
        : null,
  );
}
