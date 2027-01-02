// A manual popover escapes the scrolling inventory without covering the tile.
// Touch users have the description inline in the block list.
export function inventoryHints() {
  let active, timer;
  function hide() {
    clearTimeout(timer);
    if (active?.isConnected) active.hidePopover?.();
    active = null;
  }
  function show(event) {
    const tile = event.target.closest(".tile");
    if (
      !tile ||
      tile.closest(".phoneCatalog") ||
      tile.contains(event.relatedTarget)
    )
      return;
    const tip = tile.querySelector(".tip");
    if (!tip) return;
    if (!tip.showPopover) {
      tip.hidden = true;
      tile.title = tip.textContent;
      return;
    }
    hide();
    timer = setTimeout(
      () => {
        if (
          !tile.isConnected ||
          document.querySelector(".ghost") ||
          !tile.matches(":hover,:focus-visible")
        )
          return;
        const box = tile.getBoundingClientRect();
        if (!box.width) return;
        active = tip;
        tip.showPopover();
        const top = box.top + (box.height - tip.offsetHeight) / 2;
        tip.style.top =
          Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, top)) + "px";
        tip.style.left =
          Math.min(box.right + 12, innerWidth - tip.offsetWidth - 6) + "px";
      },
      event.type === "focusin" ? 0 : 340,
    );
  }
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "mouse" && !e.buttons) show(e);
  });
  document.addEventListener("pointerout", (e) => {
    const tile = e.target.closest(".tile");
    if (tile && !tile.contains(e.relatedTarget)) hide();
  });
  document.addEventListener("focusin", show);
  document.addEventListener("focusout", hide);
  document.addEventListener("pointerdown", hide);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.key === " ") hide();
  });
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
  window.addEventListener("blur", hide);
}
