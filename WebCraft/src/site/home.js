import "./theme.js";
const one = (query) => document.querySelector(query);

const heading = one("#headline");
const likes = one("#demo-button");
const code = one("#code");
const checks = [...document.querySelectorAll("[data-block]")];
const sample = one(".sample");
const colours = [...document.querySelectorAll('[name="colour"]')];
const initial = heading.value;
let count = 0;

function update() {
  const colour = one('[name="colour"]:checked').value;
  sample.style.setProperty("--accent", colour);
  const title = heading.value || initial;
  one("#demo-heading").textContent = title;
  likes.textContent = "♡  Like · " + count;
  for (const input of checks)
    one("#demo-" + input.dataset.block).hidden = !input.checked;
  one("#empty").hidden = checks.some((input) => input.checked);
  const lines = [
    '<img src="./shapes.svg" alt="A pattern of bright geometric shapes" />',
    '<h1 style={{color: "' +
      colour +
      '"}}>{' +
      JSON.stringify(title) +
      "}</h1>",
    "<p>" + one("#demo-paragraph").textContent + "</p>",
    '<button style={{background: "' +
      colour +
      '"}} onClick={() => setLikes(n => n + 1)}>♡ Like · {likes}</button>',
  ];
  code.textContent = [
    "<article>",
    ...lines.filter((_, i) => checks[i].checked).map((line) => "  " + line),
    "</article>",
  ].join("\n");
}

function showCode(open) {
  sample.hidden = open;
  code.hidden = !open;
  one("#live").setAttribute("aria-pressed", String(!open));
  one("#jsx").setAttribute("aria-pressed", String(open));
}
one("#live").addEventListener("click", () => showCode(false));
one("#jsx").addEventListener("click", () => showCode(true));
for (const input of [...checks, ...colours])
  input.addEventListener("change", update);
heading.addEventListener("input", () => {
  one('[data-block="heading"]').checked = true;
  update();
});
likes.addEventListener("click", () => {
  count++;
  update();
});
one(".reset").addEventListener("click", () => {
  count = 0;
  heading.value = initial;
  for (const input of checks) input.checked = true;
  colours[0].checked = true;
  showCode(false);
  update();
});
update();

const panels = [...document.querySelectorAll(".panel-window")];

// The guide links straight to these panels. Keep Back and Forward working.
function showPanel() {
  for (const panel of panels) {
    if ("#" + panel.id === location.hash) {
      if (!panel.open) panel.showModal();
    } else if (panel.open) panel.close();
  }
}
for (const panel of panels) {
  for (const button of panel.querySelectorAll(".close,.dismiss"))
    button.addEventListener("click", () => panel.close());
  panel.addEventListener("click", (event) => {
    if (event.target === panel) panel.close();
  });
  panel.addEventListener("close", () => {
    if (location.hash !== "#" + panel.id) return;
    if (history.state?.panel === panel.id) history.back();
    else history.replaceState(null, "", location.href.split("#")[0]);
  });
}
// Closing a panel opened here should not leave duplicate home pages in history.
for (const link of document.querySelectorAll(
  '.links a[aria-haspopup="dialog"]',
)) {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    history.pushState({ panel: link.hash.slice(1) }, "", link.hash);
    showPanel();
  });
}
addEventListener("hashchange", showPanel);
showPanel();

// Blocks lean gently toward the pointer.
if (
  matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)")
    .matches
) {
  const board = document.querySelector(".board");
  let frame = 0;
  addEventListener("pointermove", (e) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      board.style.setProperty(
        "--px",
        (e.clientX / innerWidth - 0.5).toFixed(3),
      );
      board.style.setProperty(
        "--py",
        (e.clientY / innerHeight - 0.5).toFixed(3),
      );
    });
  });
}

// Scroll story: the demo page assembles as steps are chosen or scrolled into view.
{
  const story = one(".story");
  const win = story.querySelector(".window");
  const tabs = [...story.querySelectorAll("[data-step]")].filter(
    (el) => el.tagName === "BUTTON",
  );
  const out = story.querySelector("code");
  const snippets = [
    "<h1>Hello, world</h1>",
    '<img src="shapes.svg" alt="Bright shapes" />',
    "<h1 style={{ color: accent }}>…</h1>",
    "<button style={{ background: accent }}>\n  Get started\n</button>",
  ];
  const show = (n) => {
    win.dataset.step = n;
    for (const tab of tabs)
      tab.setAttribute("aria-selected", tab.dataset.step === String(n));
    out.textContent = snippets.slice(0, n).join("\n\n");
  };
  for (const tab of tabs)
    tab.addEventListener("click", () => show(+tab.dataset.step));
  show(1);
  let timer = 0;
  const auto = () => {
    clearInterval(timer);
    timer = setInterval(() => show((+win.dataset.step % 4) + 1), 2600);
  };
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    new IntersectionObserver(
      ([e]) => (e.isIntersecting ? auto() : clearInterval(timer)),
      {
        threshold: 0.5,
      },
    ).observe(story);
  story.addEventListener("click", () => clearInterval(timer));
}
