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
  const layout = one('[name="layout"]:checked').value;
  sample.dataset.layout = layout;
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
    layout === "card" ? "<article>" : `<article className="${layout}">`,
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
  one('[name="layout"]').checked = true;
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

// Watch it build: blocks switch on one by one and the preview follows.
{
  const layouts = [...document.querySelectorAll('[name="layout"]')];
  for (const input of layouts) input.addEventListener("change", update);
  const steps = ["image", "heading", "paragraph", "button"];
  let timers = [];
  const stop = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  function play() {
    stop();
    showCode(false);
    count = 0;
    for (const input of checks) input.checked = false;
    update();
    steps.forEach((name, i) => {
      timers.push(
        setTimeout(
          () => {
            one('[data-block="' + name + '"]').checked = true;
            update();
            one("#demo-" + name).animate(
              [
                { opacity: 0, transform: "translateY(-14px) scale(.96)" },
                { opacity: 1, transform: "none" },
              ],
              { duration: 420, easing: "cubic-bezier(.2,1.4,.4,1)" },
            );
          },
          500 + i * 1100,
        ),
      );
    });
  }
  one("#play").addEventListener("click", play);
  for (const control of document.querySelectorAll(
    ".switches input,#headline,fieldset input,.layouts input,.reset",
  )) {
    control.addEventListener("input", stop);
    control.addEventListener("click", stop);
  }
  const how = one("#how");
  new MutationObserver(() => (how.open ? play() : stop())).observe(how, {
    attributes: true,
    attributeFilter: ["open"],
  });
  if (how.open) play();
}

// Hero blocks can be dragged; they spring back on release.
if (
  matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)")
    .matches
) {
  for (const piece of document.querySelectorAll(".piece")) {
    let start = null;
    let moved = false;
    piece.addEventListener("pointerdown", (e) => {
      start = { x: e.clientX, y: e.clientY };
      moved = false;
      piece.setPointerCapture(e.pointerId);
    });
    piece.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      piece.classList.remove("settling");
      piece.classList.add("dragging");
      piece.style.setProperty("--dx", dx + "px");
      piece.style.setProperty("--dy", dy + "px");
    });
    const end = () => {
      start = null;
      piece.classList.remove("dragging");
      if (!moved) return;
      piece.classList.add("settling");
      piece.style.setProperty("--dx", "0px");
      piece.style.setProperty("--dy", "0px");
    };
    piece.addEventListener("pointerup", end);
    piece.addEventListener("pointercancel", end);
    piece.addEventListener("click", (e) => {
      if (moved) e.preventDefault();
      moved = false;
    });
    piece.addEventListener("dragstart", (e) => e.preventDefault());
  }
}
