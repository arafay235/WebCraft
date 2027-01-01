// Match the phone layout in style.css, including landscape touch screens.
export const phone = window.matchMedia(
  "(max-width: 759px), (pointer: coarse) and (max-width: 960px) and (max-height: 520px)",
);

// Some mobile keyboards only resize the visual viewport. Keep menus and
// fields in its visible area without changing layout during pinch zoom.
export function watchPhoneViewport() {
  const root = document.documentElement;
  const viewport = window.visualViewport;
  function resize() {
    const height =
      phone.matches && viewport && viewport.scale === 1
        ? Math.min(innerHeight, Math.round(viewport.height))
        : innerHeight;
    if (phone.matches && height < innerHeight - 1)
      root.style.setProperty("--phone-height", height + "px");
    else root.style.removeProperty("--phone-height");
    root.toggleAttribute("data-short", phone.matches && height < 310);
    root.toggleAttribute(
      "data-fields-only",
      phone.matches && innerWidth < 540 && height <= 480,
    );
  }
  resize();
  window.addEventListener("resize", resize);
  viewport?.addEventListener("resize", resize);
}
