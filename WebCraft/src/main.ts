import { prepareDraft } from "./editor/mediaCache.js";
import { key } from "./editor/model.js";
import React, { createElement as h, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { createStore } from "zustand/vanilla";
import { Immer } from "immer";
import {
  DndContext,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  rectIntersection,
  DragOverlay,
} from "@dnd-kit/core";
import { setup, view } from "./editor/ui.js";
import { blocks } from "./blocks/blocks.js";
import type { BlockDefinition, Kind, Project, Action } from "./types";
const catalog: Record<Kind, BlockDefinition> = blocks as Record<
  Kind,
  BlockDefinition
>;
// The controller only writes through drafts. Avoid recursively freezing every
// page of a restored project on the first drag or edit.
const editor = new Immer({ autoFreeze: false });
let app: ReturnType<typeof setup>;
const dispatch = (action: Action) => app.dispatch(action);
type Children = { children?: React.ReactNode; cls: string };
function Drag({
  source,
  description,
  cls,
  children,
  onClick,
}: Children & { source: string; description?: string; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: source,
  });
  return h(
    "button",
    {
      ref: setNodeRef,
      "data-source": source,
      className: cls,
      onClick,
      style: { opacity: isDragging ? 0.4 : 1 },
      ...attributes,
      ...listeners,
      "aria-describedby": [description, attributes["aria-describedby"]]
        .filter(Boolean)
        .join(" "),
    },
    children,
  );
}
function Drop({ zone, cls, children }: Children & { zone: string }) {
  const { setNodeRef } = useDroppable({ id: zone });
  return h(
    "div",
    { ref: setNodeRef, id: "slot-" + zone, className: cls },
    children,
  );
}
function Editor() {
  useSyncExternalStore(app.store.subscribe, app.store.getState);
  return view(h, Drag, Drop, app);
}
// Keep drag sensors independent of edits and selection changes.
function Workbench() {
  const [drag, setDrag] = React.useState("");
  const sensors = useSensors(
    useSensor(KeyboardSensor, {
      // Preserve Enter for native button activation (select or insert).
      keyboardCodes: {
        start: ["Space"],
        cancel: ["Escape"],
        end: ["Space", "Enter", "Tab"],
      },
    }),
  );
  const kind = (
    drag.startsWith("+")
      ? drag.slice(1)
      : (app.store.getState() as { project: Project }).project.nodes[drag]?.type
  ) as Kind;
  return h(
    DndContext,
    {
      sensors,
      accessibility: {
        screenReaderInstructions: {
          draggable:
            "Press Enter to use the block. Press Space to pick it up, use the arrow keys to move it, then press Space to drop or Escape to cancel.",
        },
      },
      collisionDetection: (args) => {
        const hits = rectIntersection(args);
        return hits.sort((a, b) => {
          const x = document.getElementById("slot-" + a.id),
            y = document.getElementById("slot-" + b.id);
          return x?.contains(y) ? 1 : y?.contains(x) ? -1 : 0;
        });
      },
      onDragStart: (e) => setDrag(String(e.active.id)),
      onDragOver: (e) => app.target(e.active.id, e.over?.id),
      onDragCancel: () => {
        app.target(null, null);
        setDrag("");
      },
      onDragEnd: (e) => {
        app.target(e.active.id, e.over?.id, true);
        setDrag("");
      },
    },
    h(Editor),
    h(
      DragOverlay,
      null,
      kind && catalog[kind] ? h("div", { className: "ghost" }, kind) : null,
    ),
  );
}
function start() {
  app = setup(createStore, editor.produce);
  createRoot(document.getElementById("root")!).render(h(Workbench));
}
const pending = prepareDraft(key);
if (pending) void pending.then(start);
else start();
export { dispatch };
