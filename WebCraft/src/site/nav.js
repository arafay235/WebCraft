const menu = document.getElementById("menu");
const nav = document.getElementById("nav");
function show(open) {
  nav.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.addEventListener("click", (event) => {
  const open = !nav.classList.contains("open");
  show(open);
  if (open && event.detail === 0) nav.querySelector("a")?.focus();
});
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) show(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    show(false);
    menu.focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (!nav.contains(e.target) && !menu.contains(e.target)) show(false);
});

// Some browsers skip links when tabbing. Offer direct navigation inside the open menu.
nav.addEventListener("keydown", (event) => {
  if (
    !nav.classList.contains("open") ||
    !["ArrowDown", "ArrowUp"].includes(event.key)
  )
    return;
  const items = [...nav.querySelectorAll("a")];
  const direction = event.key === "ArrowDown" ? 1 : -1;
  const index = items.indexOf(document.activeElement);
  event.preventDefault();
  items[(index + direction + items.length) % items.length].focus();
});
