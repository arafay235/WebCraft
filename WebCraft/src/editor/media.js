import { reason } from "./model.js";
import { blockName } from "./fields.js";
import { cacheUploads } from "./mediaCache.js";

export const formats = {
  Image: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"],
  Video: ["video/mp4", "video/webm", "video/ogg", "video/quicktime"],
};

function kindOf(file) {
  return Object.keys(formats).find((kind) =>
    formats[kind].includes(file.type.toLowerCase()),
  );
}

async function dataUrl(file, kind) {
  const media = document.createElement(kind === "Image" ? "img" : "video");
  const url = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      const fail = () =>
        reject(
          Error(
            "This " +
              kind.toLowerCase() +
              " couldn’t be opened. Choose a file your browser can play or display.",
          ),
        );
      const timeout = setTimeout(fail, 15000);
      const finish = () => {
        clearTimeout(timeout);
        if (kind === "Image" ? media.naturalWidth : media.videoWidth) resolve();
        else fail();
      };
      media.onerror = () => {
        clearTimeout(timeout);
        fail();
      };
      if (kind === "Image") media.onload = finish;
      else {
        media.preload = "metadata";
        media.onloadedmetadata = finish;
      }
      media.src = url;
    });
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () =>
        reject(Error("Could not read the file. Choose it again."));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  } finally {
    media.onerror = media.onload = media.onloadedmetadata = null;
    media.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

// Both the inspector and workbench use this single undoable operation.
export async function insertFile(app, files, { id, parent, index }) {
  if (files.length !== 1) throw Error("Choose one image or video at a time.");
  const file = files[0],
    kind = kindOf(file);
  const { project } = app.store.getState();
  const target = project.nodes[id];
  if (id && !target) throw Error("Select an image or video first.");
  if (!kind || (id && target?.type !== kind))
    throw Error(
      id
        ? "Choose a supported " + target.type.toLowerCase() + " file."
        : "Drop an image or video file here.",
    );
  if (!file.size) throw Error("This file is empty.");
  if (!id) {
    const error = reason(project, undefined, parent, kind);
    if (error) throw Error(error);
  }
  // The ZIP holds the original file and a portable editable snapshot.
  const used = Object.values(project.nodes).reduce((sum, node) => {
    const src = node.props.src;
    return (
      sum +
      (node.id !== id && /^data:(?:image|video)\/[^,]*;base64,/i.test(src)
        ? Math.ceil(src.length * 0.75)
        : 0)
    );
  }, 0);
  if (file.size + used > 7_000_000)
    throw Error(
      "Keep embedded media under 7 MB per project. Use a web URL for larger files.",
    );
  const src = await dataUrl(file, kind);
  await cacheUploads([src]);
  const latest = app.store.getState().project;
  if (project.nodes !== latest.nodes || latest.root !== project.root)
    throw Error("The page changed while reading the file. Please try again.");
  const alt = file.name
    .replace(/\.[^.]*$/, "")
    .replace(/[_-]+/g, " ")
    .trim()
    .slice(0, 120);
  app.dispatch({
    type: id ? "setMedia" : "add",
    kind,
    src,
    alt,
    id,
    parent,
    index,
  });
  app.notice(kind + (id ? " updated" : " added"));
}

export const isFileDrag = (event) =>
  Array.from(event.dataTransfer.types).includes("Files");

function destination(project, element) {
  const slot = element.closest(".block,.gap");
  const key = slot?.id.slice(5);
  if (slot?.classList.contains("gap")) {
    const [parent, index] = key.split(":");
    return { parent, index: Number(index) };
  }
  const node = project.nodes[key];
  if (node && ["Image", "Video"].includes(node.type)) return { id: key };
  if (node && !reason(project, undefined, key, "Image")) return { parent: key };
  return { parent: project.root };
}

export function fileDrop(app) {
  let marked;
  function clear() {
    marked?.classList.remove("mediaTarget");
    marked = null;
    const hint = document.getElementById("hint");
    if (hint) hint.textContent = "";
  }
  return {
    onDragOver(e) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      const { project } = app.store.getState();
      const { id, parent } = destination(project, e.target);
      const next = document.getElementById("slot-" + (id || parent));
      if (marked === next) return;
      clear();
      marked = next;
      marked?.classList.add("mediaTarget");
      const hint = document.getElementById("hint");
      if (hint)
        hint.textContent = id
          ? "Replace " + blockName(project.nodes[id])
          : "Add media to " + blockName(project.nodes[parent]);
    },
    onDragLeave(e) {
      if (!e.currentTarget.contains(e.relatedTarget)) clear();
    },
    onDrop(e) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      clear();
      const dest = destination(app.store.getState().project, e.target);
      insertFile(app, Array.from(e.dataTransfer.files), dest).catch((error) =>
        app.notice(error.message),
      );
    },
  };
}
