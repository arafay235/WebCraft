import "./theme.js";
import "./nav.js";

const find = document.getElementById("find");
const sidebar = document.querySelector(".sidebar");
const toc = document.getElementById("toc");
const chapters = document.querySelector(".chapters");
const count = document.getElementById("result-count");
const results = document.getElementById("results");
const matches = document.getElementById("matches");
const sections = [...document.querySelectorAll("article section")];
const links = [...toc.querySelectorAll("a")];

function toggleMenu(open) {
  toc.classList.toggle("open", open);
  chapters.setAttribute("aria-expanded", String(open));
}
function clear() {
  find.value = "";
  results.replaceChildren();
  matches.hidden = true;
  toc.hidden = false;
  toggleMenu(false);
}
function highlight() {
  const height = document.documentElement.scrollHeight - innerHeight;
  document
    .querySelector(".top")
    .style.setProperty(
      "--read",
      height ? Math.max(0, Math.min(1, scrollY / height)) : 0,
    );
  const edge = sidebar.getBoundingClientRect().top + 110;
  const last =
    innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
  const current = last
    ? sections.at(-1)
    : sections.findLast((s) => s.getBoundingClientRect().top <= edge) ||
      sections[0];
  const link = links.find((el) => el.hash === "#" + current.id);
  if (!link || link.hasAttribute("aria-current")) return;
  toc.querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "location");
  if (!matches.hidden || !matchMedia("(min-width:821px)").matches) return;
  const bottom = link.offsetTop + link.offsetHeight;
  if (bottom > sidebar.scrollTop + sidebar.clientHeight)
    sidebar.scrollTop = bottom - sidebar.clientHeight + 20;
  else if (link.offsetTop < sidebar.scrollTop + 65)
    sidebar.scrollTop = Math.max(0, link.offsetTop - 80);
}
// Build the index once. Names rank above mentions inside another entry,
// so "Set Variable" always finds that block before the When Clicked recipe.
const clean = (text) => text.trim().replace(/\s+/g, " ");
const index = sections.map((section) => {
  const entries = [
    ...section.querySelectorAll("dt[id]"),
    ...section.querySelectorAll("h3[id]"),
    section,
  ];
  return entries.map((item) => {
    const title = clean(
      item === section
        ? item.querySelector("h2").textContent
        : item.textContent,
    );
    const description = clean(
      (item === section ? section : item.nextElementSibling).textContent,
    );
    return {
      id: item.id,
      title,
      description,
      text: (title + " " + description).toLowerCase(),
    };
  });
});
function search() {
  const query = clean(find.value).toLowerCase();
  if (!query) {
    clear();
    return;
  }
  const words = query.split(" ");
  toggleMenu(false);
  matches.hidden = false;
  toc.hidden = true;
  results.replaceChildren();
  const found = [];
  for (const entries of index) {
    let best;
    for (const item of entries) {
      if (!words.every((w) => item.text.includes(w))) continue;
      const name = item.title.toLowerCase();
      const rank =
        name === query
          ? 4
          : name.startsWith(query)
            ? 3
            : name.includes(query)
              ? 2
              : item.text.includes(query)
                ? 1
                : 0;
      if (!best || rank > best.rank) best = { ...item, rank };
    }
    if (best) found.push(best);
  }
  for (const { id, title, description } of found.sort(
    (a, b) => b.rank - a.rank,
  )) {
    const result = document.createElement("a");
    result.href = "#" + id;
    result.textContent = title;
    const snippet = document.createElement("small");
    const start = Math.max(0, description.toLowerCase().indexOf(words[0]) - 30);
    snippet.textContent =
      (start ? "…" : "") +
      description.slice(start, start + 100) +
      (description.length > start + 100 ? "…" : "");
    result.append(snippet);
    results.append(result);
  }
  const n = found.length;
  count.textContent = n
    ? n + " matching " + (n === 1 ? "topic" : "topics")
    : "No matches. Try “pages” or “save”.";
  matches.scrollTop = 0;
  sidebar.scrollTop = 0;
}
find.addEventListener("input", search);
// Include text entered before the guide module finished loading.
if (find.value) search();
find.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && results.firstChild) {
    e.preventDefault();
    results.firstChild.click();
  }
});
chapters.addEventListener("click", () => {
  const open = !toc.classList.contains("open");
  clear();
  toggleMenu(open);
});
sidebar.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  const target = document.getElementById(a.hash.slice(1));
  clear();
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  if (location.hash === a.hash) target.scrollIntoView();
  else location.hash = a.hash;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && e.target !== find) {
    e.preventDefault();
    find.focus();
  }
  if (e.key === "Escape" && sidebar.contains(document.activeElement)) {
    clear();
    document.activeElement.blur();
  }
});
document.addEventListener("click", (e) => {
  if (!sidebar.contains(e.target)) clear();
});
let queued = false;
function onScroll() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    highlight();
  });
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", onScroll);
highlight();

// The first walkthrough can be followed alongside the editor in another tab.
const lesson = document.querySelector("#start .steps");
const progress = document.createElement("div");
progress.className = "progress";
const meter = document.createElement("progress");
meter.setAttribute("aria-label", "Profile card progress");
const status = document.createElement("span");
status.setAttribute("role", "status");
progress.append(status, meter);
lesson.before(progress);
progress.title = "Select a step number to mark it complete.";
const lessonKey = "webcraft.guide.profile";
let completed = [];
try {
  const saved = JSON.parse(localStorage.getItem(lessonKey));
  if (Array.isArray(saved)) completed = saved;
} catch {
  /* Progress is optional. */
}
const tasks = Array.from(lesson.children, (step, index) => {
  const tick = document.createElement("input");
  tick.type = "checkbox";
  tick.checked = completed[index] === true;
  tick.setAttribute(
    "aria-label",
    "Step " +
      (index + 1) +
      ", " +
      step.querySelector("strong").textContent.trim(),
  );
  step.prepend(tick);
  return tick;
});
function updateLesson() {
  const count = tasks.filter((t) => t.checked).length;
  meter.max = tasks.length;
  meter.value = count;
  status.textContent =
    count === tasks.length
      ? "Profile card complete!"
      : count + " of " + tasks.length + " steps complete";
}
lesson.addEventListener("change", () => {
  updateLesson();
  try {
    localStorage.setItem(
      lessonKey,
      JSON.stringify(tasks.map((t) => t.checked)),
    );
  } catch {
    /* Keep progress in this tab. */
  }
});
updateLesson();
