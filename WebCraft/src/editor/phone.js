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

// One touch handler for the canvas. Hit-test the visible DOM once per frame
// so a long drag doesn't measure every drop zone or redraw every block.
// Mouse and keyboard gestures still use the regular drag sensors.
export function phoneDrag(target) {
  let detach;
  return (canvas) => {
    detach?.();
    if (!canvas) return;
    let cancel;
    function start(e) {
      cancel?.();
      const bar = e.target.closest(".bar");
      if (!phone.matches || e.touches.length !== 1 || !bar?.closest(".inside"))
        return;
      // Keep this gesture out of the second touch sensor on the React root.
      e.stopPropagation();
      const source = bar.parentElement.id.slice(5);
      const { clientX: x, clientY: y } = e.touches[0];
      let point = e.touches[0],
        ghost,
        frame,
        previous;
      const events = new AbortController();
      const options = { signal: events.signal };
      const timer = setTimeout(() => {
        if (!bar.isConnected || !canvas.clientHeight) return cancel();
        ghost = document.createElement("div");
        ghost.className = "ghost held";
        ghost.textContent = bar.querySelector("strong").textContent;
        document.body.append(ghost);
        bar.classList.add("holding");
        draw();
      }, 300);
      function zone() {
        const el = document
          .elementFromPoint(point.clientX, point.clientY)
          ?.closest(".gap,.block");
        const id = el && canvas.contains(el) ? el.id.slice(5) : null;
        return id === source ? null : id;
      }
      function draw() {
        frame = 0;
        const { clientX, clientY } = point;
        const bounds = canvas.getBoundingClientRect();
        const next = zone();
        if (next !== previous) target(source, next);
        previous = next;
        ghost.style.transform =
          "translate3d(" + (clientX - 30) + "px," + (clientY - 64) + "px,0)";
        const edge = (v, min, max) =>
          v < min + 36 ? -10 : v > max - 36 ? 10 : 0;
        const dx = edge(clientX, bounds.left, bounds.right);
        const dy = edge(clientY, bounds.top, bounds.bottom);
        if (
          (dx < 0 && canvas.scrollLeft > 0) ||
          (dx > 0 &&
            canvas.scrollLeft + canvas.clientWidth < canvas.scrollWidth) ||
          (dy < 0 && canvas.scrollTop > 0) ||
          (dy > 0 &&
            canvas.scrollTop + canvas.clientHeight < canvas.scrollHeight)
        ) {
          canvas.scrollBy(dx, dy);
          frame = requestAnimationFrame(draw);
        }
      }
      function move(event) {
        if (event.touches.length !== 1) return cancel();
        point = event.touches[0];
        if (!ghost) {
          if (Math.hypot(point.clientX - x, point.clientY - y) > 8) cancel();
          return;
        }
        event.preventDefault();
        if (!frame) frame = requestAnimationFrame(draw);
      }
      function finish(event) {
        const drop = ghost && event.type === "touchend";
        if (drop) event.preventDefault();
        const destination = drop ? zone() : null;
        cancel();
        if (destination) target(source, destination, true);
      }
      cancel = () => {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        events.abort();
        if (ghost) {
          ghost.remove();
          bar.classList.remove("holding");
          target(null, null);
        }
        cancel = null;
      };
      canvas.addEventListener("touchmove", move, {
        ...options,
        passive: false,
      });
      canvas.addEventListener("touchend", finish, {
        ...options,
        passive: false,
      });
      canvas.addEventListener("touchcancel", cancel, options);
      window.addEventListener("blur", cancel, options);
      window.addEventListener("resize", cancel, options);
      window.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "Escape") cancel();
        },
        options,
      );
    }
    canvas.addEventListener("touchstart", start, { passive: true });
    detach = () => {
      cancel?.();
      canvas.removeEventListener("touchstart", start);
    };
  };
}
