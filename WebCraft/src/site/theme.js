const theme = document.querySelector("#theme");
const key = "webcraft.preferences";
function apply(day) {
  document.documentElement.dataset.theme = day ? "day" : "night";
  document.querySelector('meta[name="theme-color"]').content = day
    ? "#fffdf6"
    : "#0c1625";
  theme.title = day ? "Switch to dark theme" : "Switch to light theme";
  theme.setAttribute("aria-label", theme.title);
}
function sync() {
  try {
    apply(JSON.parse(localStorage.getItem(key))?.day === true);
  } catch {
    apply(document.documentElement.dataset.theme === "day");
  }
}
theme.addEventListener("click", () => {
  const day = document.documentElement.dataset.theme !== "day";
  apply(day);
  try {
    const saved = localStorage.getItem(key);
    let prefs;
    try {
      prefs = JSON.parse(saved);
    } catch {
      prefs = {};
    }
    localStorage.setItem(key, JSON.stringify({ ...prefs, day }));
  } catch {
    /* The switch works for this visit even when storage is blocked. */
  }
});
addEventListener("pageshow", (event) => {
  if (event.persisted) sync();
});
addEventListener("storage", (event) => {
  if (event.key === key || !event.key) sync();
});
sync();
