import { phone } from "./phone.js";

// Check the element underneath the pointer at most once per frame. The
// keyboard and non-phone touch sensors remain available through dnd-kit.
export function blockDrag(target) {
  let detach;
  return (canvas) => {
    detach?.();
    if (!canvas) return;
    let cancel;
    function mouseDown(e) {
      if (e.pointerType !== "mouse" || e.button !== 0 || !e.isPrimary) return;
      const button = e.target.closest("button[data-source]");
      if (button) start(e, button, true);
    }
    function touchStart(e) {
      cancel?.();
      const bar = e.target.closest(".bar[data-source]");
      if (
        !phone.matches ||
        e.touches.length !== 1 ||
        !bar ||
        !canvas.contains(bar)
      )
        return;
      // Prevent the secondary touch sensor on the React root from also starting.
      e.stopPropagation();
      start(e, bar, false);
    }
    function start(e, bar, mouse) {
      cancel?.();
      const source = bar.dataset.source;
      let point = mouse ? e : e.touches[0],
        ghost,
        frame,
        previous;
      const { clientX: x, clientY: y } = point;
      const events = new AbortController();
      const options = { signal: events.signal };
      const timer = mouse ? null : setTimeout(pickUp, 300);
      function pickUp() {
        if (!bar.isConnected || !canvas.clientHeight) return cancel();
        if (mouse) {
          // Capture only after the movement threshold so ordinary clicks
          // still focus and activate the original button.
          canvas.setPointerCapture(e.pointerId);
          canvas.classList.add("dragging");
          window.getSelection()?.removeAllRanges();
        }
        ghost = document.createElement("div");
        ghost.className = "ghost held";
        ghost.textContent = bar.querySelector("strong").textContent;
        document.body.append(ghost);
        bar.classList.add("holding");
        draw();
      }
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
        if (mouse) {
          if (event.pointerId !== e.pointerId) return;
          if (!(event.buttons & 1)) return cancel();
          point = event;
          if (!ghost) {
            if (Math.hypot(point.clientX - x, point.clientY - y) > 5) pickUp();
            return;
          }
        } else {
          if (event.touches.length !== 1) return cancel();
          point = event.touches[0];
        }
        if (!ghost) {
          if (Math.hypot(point.clientX - x, point.clientY - y) > 8) cancel();
          return;
        }
        event.preventDefault();
        if (!frame) frame = requestAnimationFrame(draw);
      }
      function finish(event) {
        if (mouse && event.pointerId !== e.pointerId) return;
        const drop = !!ghost;
        if (mouse) point = event;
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
          if (mouse) {
            canvas.classList.remove("dragging");
            if (canvas.hasPointerCapture(e.pointerId))
              canvas.releasePointerCapture(e.pointerId);
          }
          ghost.remove();
          bar.classList.remove("holding");
          target(null, null);
        }
        cancel = null;
      };
      if (mouse) {
        document.addEventListener("pointermove", move, options);
        document.addEventListener("pointerup", finish, options);
        document.addEventListener("pointercancel", cancel, options);
        canvas.addEventListener("lostpointercapture", cancel, options);
      } else {
        canvas.addEventListener("touchmove", move, {
          ...options,
          passive: false,
        });
        canvas.addEventListener("touchend", finish, {
          ...options,
          passive: false,
        });
        canvas.addEventListener("touchcancel", cancel, options);
      }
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
    document.addEventListener("pointerdown", mouseDown);
    canvas.addEventListener("touchstart", touchStart, { passive: true });
    detach = () => {
      cancel?.();
      document.removeEventListener("pointerdown", mouseDown);
      canvas.removeEventListener("touchstart", touchStart);
    };
  };
}
