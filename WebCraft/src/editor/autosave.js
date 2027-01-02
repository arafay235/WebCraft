import { hydrateDraft, encodeDraft } from "./mediaCache.js";
import { initial, key } from "./model.js";
import { parseProject, projectData } from "../codegen/files.js";

// Changing the page being viewed is safe across tabs if all the content still matches.
function sameSite(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    const first = JSON.parse(a),
      second = JSON.parse(b);
    return (
      JSON.stringify({ ...first, root: null }) ===
      JSON.stringify({ ...second, root: null })
    );
  } catch {
    return false;
  }
}
export function projectStorage(storage) {
  let baseline = null;
  let issue = "";
  function read() {
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      issue = "unavailable";
      return null;
    }
    if (raw === null) {
      baseline = null;
      issue = "";
      return null;
    }
    try {
      const data = JSON.parse(raw);
      if (![1, 2].includes(data?.version) || !data.nodes?.[data.root])
        throw Error("Unknown autosave");
      if (raw.includes('"webcraftFile":')) hydrateDraft(data);
      const project = parseProject(projectData(data));
      // Never drop an unreachable branch from a damaged save.
      if (Object.keys(project.nodes).length !== Object.keys(data.nodes).length)
        throw Error("Incomplete autosave");
      baseline = raw;
      issue = "";
      return project;
    } catch {
      issue = "unreadable";
      return null;
    }
  }
  function check() {
    try {
      const current = storage.getItem(key);
      if (issue === "unreadable" && current !== null) return issue;
      if (!sameSite(current, baseline)) return "changed";
      return "";
    } catch {
      return "unavailable";
    }
  }
  function setItem(name, value) {
    issue = check();
    if (issue) throw Error(issue);
    issue = "unavailable";
    storage.setItem(name, value);
    baseline = value;
    issue = "";
  }
  function replace(project, approve) {
    try {
      const current = storage.getItem(key);
      if (current !== null && !approve()) return false;
      if (current !== storage.getItem(key)) {
        issue = "changed";
        return false;
      }
      const next = encodeDraft(project);
      storage.setItem(key, next);
      baseline = next;
      issue = "";
      return true;
    } catch {
      issue = "unavailable";
      return false;
    }
  }
  const project = read() || initial();
  return {
    project,
    read,
    check,
    setItem,
    replace,
    get issue() {
      return issue;
    },
    original: () => storage.getItem(key),
  };
}
