import { MAX_PROJECT_BYTES } from "./snapshot.js";
import { MAX_DEPTH, MAX_BLOCKS } from "../editor/pages.js";
import { reason } from "../editor/model.js";
import { z } from "zod";
import { blocks } from "../blocks/blocks.js";
import { limits, isColor, options } from "../editor/fields.js";

// Compile only the validators actually needed by a saved or imported site.
const schemas = new Map();
function schemaFor(kind) {
  if (schemas.has(kind)) return schemas.get(kind);
  const def = blocks[kind];
  const shape = {};
  for (const [key, value] of Object.entries(def.defaults)) {
    const [min, max] = limits(key);
    shape[key] = (
      options[key]
        ? z.literal(options[key])
        : isColor(key)
          ? z.string().regex(/^#[0-9a-f]{6}$/i)
          : typeof value === "number"
            ? z.number().int().min(min).max(max)
            : z.string()
    ).default(value);
  }
  const schema = z.strictObject(shape);
  schemas.set(kind, schema);
  return schema;
}
const nodeSchema = z.strictObject({
  id: z.string().regex(/^[\w-]{1,100}$/),
  type: z.enum(Object.keys(blocks)),
  // The type-specific strict schema below validates and copies these once.
  props: z.unknown(),
  children: z.array(z.unknown()).default([]),
});
export { projectData, snapshot } from "./snapshot.js";
export { generate, archive } from "./export.js";
export function parseProject(raw) {
  if (raw?.version === 1) {
    const legacy = z
      .strictObject({
        version: z.literal(1),
        name: z.string(),
        pages: z.tuple([z.strictObject({ id: z.string(), root: z.unknown() })]),
        state: z.tuple([]).optional(),
      })
      .parse(raw);
    raw = {
      ...legacy,
      version: 2,
      active: "home",
      navigation: true,
      pages: [{ id: "home", name: "Home", root: legacy.pages[0].root }],
    };
  }
  if (raw?.version !== 2)
    throw Error("Unsupported WebCraft version. Open a version 1 or 2 project.");
  const route = z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(100);
  const data = z
    .strictObject({
      version: z.literal(2),
      name: z.string().max(60),
      active: route,
      navigation: z.boolean(),
      pages: z
        .array(
          z.strictObject({
            id: route,
            name: z.string().trim().min(1).max(60),
            root: z.unknown(),
          }),
        )
        .min(1),
      state: z.tuple([]).optional(),
    })
    .parse(raw);
  const ids = new Set(data.pages.map((page) => page.id));
  if (
    !ids.has(data.active) ||
    ids.size !== data.pages.length ||
    new Set(data.pages.map((page) => page.name.toLowerCase())).size !==
      data.pages.length
  )
    throw Error("Invalid or duplicate pages.");
  const nodes = {};
  const variables = new Set();
  let count = 0,
    root;
  function visit(input, parent = null, depth = 0) {
    if (++count > MAX_BLOCKS || depth > MAX_DEPTH)
      throw Error("Project is too large or deeply nested.");
    const { id, type, props, children } = nodeSchema.parse(input);
    if (!parent) root = id;
    if (
      id in nodes ||
      id === "null" ||
      (parent
        ? reason({ nodes, root: root }, undefined, parent, type)
        : blocks[type].category !== "Layout" || !blocks[type].container)
    )
      throw Error("Invalid block nesting or duplicate ID.");
    const n = (nodes[id] = {
      id,
      type,
      parent,
      props: schemaFor(type).parse(props),
      children: [],
    });
    if (n.props.pageId && !ids.has(n.props.pageId))
      throw Error("A link points to a missing page.");
    if (type === "MakeVariable") {
      if (variables.has(n.props.variable))
        throw Error("Duplicate variable name.");
      variables.add(n.props.variable);
    }
    n.children = children.map((child) => visit(child, id, depth + 1));
    return id;
  }

  const pages = data.pages.map(({ id, name, root }) => {
    variables.clear();
    return { id, name, root: visit(root) };
  });
  return {
    version: 2,
    name: data.name,
    navigation: data.navigation,
    pages,
    root: pages.find((x) => x.id === data.active).root,
    nodes,
  };
}
// Check the editable data before offering to replace the current site. The
// filename is a picker hint only. Never evaluate code from an imported archive.
export async function inspectProjectFile(file) {
  if (file.size > MAX_PROJECT_BYTES)
    throw Error("Choose a project up to 16 MB.");
  if (!/\.(json|zip)$/i.test(file.name))
    throw Error("Choose a WebCraft project (.json) or an exported ZIP.");
  let content;
  const zip = /\.zip$/i.test(file.name);
  if (zip) {
    const { default: JSZip } = await import("jszip");
    const bytes = await file.arrayBuffer();
    const archive = await JSZip.loadAsync(bytes).catch(() => {
      throw Error("This ZIP cannot be read. Choose an intact WebCraft export.");
    });
    const entry = archive.file(/(^|\/)webcraft\.json$/);
    if (entry.length !== 1)
      throw Error("Expected one webcraft.json in this ZIP.");
    content = await new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      const stream = entry[0].internalStream("uint8array");
      stream.on("data", (chunk) => {
        size += chunk.byteLength;
        if (size > MAX_PROJECT_BYTES) {
          stream.pause();
          reject(Error("Project exceeds 16 MB."));
        } else chunks.push(chunk);
      });
      stream
        .on("error", () => reject(Error("The project in this ZIP is damaged.")))
        .on("end", () => resolve(new Blob(chunks).text()))
        .resume();
    });
  } else content = await file.text();
  const raw = JSON.parse(content);
  if (!raw || typeof raw !== "object" || !("version" in raw))
    throw Error("No WebCraft project found. Choose a file saved by WebCraft.");
  return { project: parseProject(raw), version: raw.version, zip };
}
export async function readFile(file) {
  return (await inspectProjectFile(file)).project;
}
export function download(name, data) {
  const a = document.createElement("a");
  const blob = new Blob([data], {
    type: name.endsWith(".json") ? "application/json" : "application/zip",
  });
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return blob.size;
}
