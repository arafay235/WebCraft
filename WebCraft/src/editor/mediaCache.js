// Portable projects always contain their media. For browser autosave, keep
// large uploads in IndexedDB so changing a label doesn't rewrite a movie.
const keys = new Map();
const urls = new Map();
let connection;
function database() {
  return (connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("webcraft-media", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  }));
}

export async function cacheUploads(sources) {
  const pending = [...new Set(sources)].filter(
    (src) => src?.length > 128000 && src.startsWith("data:") && !keys.has(src),
  );
  if (!pending.length) return;
  try {
    const db = await database();
    const entries = pending.map((src) => [crypto.randomUUID(), src]);
    await new Promise((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      for (const [id, src] of entries) tx.objectStore("files").put(src, id);
    });
    for (const [id, src] of entries) {
      keys.set(src, id);
      urls.set(id, src);
    }
  } catch {
    // In private/limited browsers try the ordinary self-contained autosave.
  }
}

export function storedNode(node) {
  if (!keys.size || !node.props.src) return node;
  const file = keys.get(node.props.src);
  return file
    ? { ...node, props: { ...node.props, src: { webcraftFile: file } } }
    : node;
}

export function encodeDraft(project) {
  if (!keys.size) return JSON.stringify(project);
  const nodes = {};
  for (const [id, node] of Object.entries(project.nodes))
    nodes[id] = storedNode(node);
  return JSON.stringify({ ...project, nodes });
}

function references(data) {
  return Object.values(data.nodes || {}).filter(
    (n) => typeof n?.props?.src?.webcraftFile === "string",
  );
}

export function hydrateDraft(data) {
  for (const node of references(data)) {
    const src = urls.get(node.props.src.webcraftFile);
    if (!src) throw Error("Missing local media");
    node.props.src = src;
  }
}

// Only wait for IndexedDB on startup if the saved project references files.
export function prepareDraft(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw?.includes('"webcraftFile":')) return;
    const ids = references(JSON.parse(raw)).map(
      (n) => n.props.src.webcraftFile,
    );
    return load(ids).catch(() => {}); // hydrateDraft protects unreadable saves.
  } catch {
    /* The normal recovery UI handles blocked or damaged storage. */
  }
}

async function load(ids) {
  const db = await database();
  const files = db.transaction("files").objectStore("files");
  await Promise.all(
    [...new Set(ids)].map(
      (id) =>
        new Promise((resolve, reject) => {
          const request = files.get(id);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            if (typeof request.result === "string") {
              urls.set(id, request.result);
              keys.set(request.result, id);
            }
            resolve();
          };
        }),
    ),
  );
}
