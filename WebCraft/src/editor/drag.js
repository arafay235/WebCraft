const positionKey = "webcraft.workbench.positions";

// Remember view coordinates across reloads of this tab only. A project
// imported from a file never depends on the size of another user's screen.
export function readPositions(project) {
  const positions = new Map();
  try {
    const saved = JSON.parse(sessionStorage.getItem(positionKey));
    if (Array.isArray(saved))
      for (const entry of saved) {
        if (!Array.isArray(entry)) continue;
        const [id, point] = entry;
        if (
          typeof id !== "string" ||
          !Object.hasOwn(project.nodes, id) ||
          !point
        )
          continue;
        if (
          ![point.x, point.y].every(
            (v) => Number.isFinite(v) && v >= 0 && v <= 1000000,
          )
        )
          continue;
        let item = project.nodes[id];
        while (item.parent) item = project.nodes[item.parent];
        if (item.id === point.root) positions.set(id, point);
      }
  } catch {
    /* A blocked or invalid session store leaves the page in normal order. */
  }
  return positions;
}

// Workbench coordinates are local to this editor session. A detached view
// still has one real parent, so moving it around never changes the website.
export function workspace(store) {
  store.subscribe(({ positions }, prev) => {
    if (positions === prev.positions) return;
    try {
      if (positions.size)
        sessionStorage.setItem(positionKey, JSON.stringify([...positions]));
      else sessionStorage.removeItem(positionKey);
    } catch {
      /* The layout still works in memory. */
    }
  });

  function place(id, point) {
    const { project, positions } = store.getState();
    const next = new Map(positions);
    if (point) {
      next.delete(id);
      next.set(id, { x: point.x, y: point.y, root: project.root });
    } else if (!next.delete(id)) return;
    store.setState({ positions: next, selected: id });
  }
  function tidy() {
    const { project, positions } = store.getState();
    const next = new Map(positions);
    for (const [id, p] of positions)
      if (p.root === project.root) next.delete(id);
    store.setState({ positions: next });
    document.querySelector(".canvas")?.scrollTo(0, 0);
  }
  function putBack(id) {
    place(id, null);
    requestAnimationFrame(() =>
      document.getElementById("slot-" + id)?.firstElementChild?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      }),
    );
  }
  return { place, tidy, putBack };
}
// The real tree stays mounted while dragging. A small, inert copy follows
// the grab point and the original slots remain stable under the pointer.
function lift(bar, canvas) {
  const ghost = document.createElement("div");
  ghost.className = "ghost held";
  ghost.inert = true;
  ghost.setAttribute("aria-hidden", "true");
  const block = bar.closest(".block");
  const zoom = Number(canvas.querySelector(".stack").style.zoom) || 1;
  const bounds = (block || bar).getBoundingClientRect();
  if (block) {
    // Do not copy a large or windowed subtree on pickup. Its header
    // already shows the number of blocks travelling with it.
    const compact = bounds.height > Math.min(380, canvas.clientHeight * 0.66);
    const copy = block.cloneNode(!compact);
    if (compact) copy.append(bar.cloneNode(true));
    copy.classList.remove("selected", "linked");
    copy.style.width = bounds.width / zoom + "px";
    const blockStyle = getComputedStyle(block);
    for (const name of [
      "--leaf-bar",
      "--row-bar",
      "--slot-height",
      "--indent-bottom",
    ]) {
      ghost.style.setProperty(name, blockStyle.getPropertyValue(name));
    }
    const summary = copy.querySelector(".summary");
    if (summary)
      summary.style.maxWidth =
        bar.querySelector(".summary").getBoundingClientRect().width / zoom +
        "px";
    ghost.append(copy);
    ghost.style.setProperty("--scale", zoom);
  } else {
    const chip = document.createElement("div");
    chip.className =
      "block inventoryLift " +
      [...bar.classList].filter((name) => name !== "tile").join(" ");
    chip.append(
      bar.querySelector(".badge").cloneNode(true),
      bar.querySelector("strong").cloneNode(true),
    );
    ghost.append(chip);
  }
  for (const el of ghost.querySelectorAll("[id],[data-source],[data-return]")) {
    el.removeAttribute("id");
    el.removeAttribute("data-source");
    el.removeAttribute("data-return");
  }
  document.body.append(ghost);
  return ghost;
}

// The gap below a child records its insertion index, including in a
// virtualized group. Use the bar edges to make narrow slots easier to hit.
function nearbyGap(block, y) {
  const below = block.nextElementSibling;
  if (!below?.classList.contains("gap")) return null;
  const rect = block.firstElementChild.getBoundingClientRect();
  const slot = below.id.slice(5);
  const middle = rect.top + rect.height / 2;
  return y >= middle
    ? slot
    : slot.slice(0, slot.lastIndexOf(":") + 1) +
        (Number(slot.split(":")[1]) - 1);
}

export function blockDrag(target) {
  let detach;
  return (canvas) => {
    detach?.();
    if (!canvas) return;
    let cancel;
    function pointerDown(e) {
      if (e.pointerType === "touch" || e.button !== 0 || !e.isPrimary) return;
      const button = e.target.closest("button[data-source]");
      if (button) start(e, button, true);
    }
    function touchStart(e) {
      cancel?.();
      const bar = e.target.closest("button[data-source]");
      if (bar && e.touches.length === 1) start(e, bar, false);
    }
    function start(e, bar, pointer) {
      cancel?.();
      const source = bar.dataset.source;
      const page = bar.hasAttribute("data-page");
      const block = bar.closest(".block");
      const body = block || bar;
      const stage = canvas.querySelector(".stack");
      const events = new AbortController();
      const options = { signal: events.signal };
      let point = pointer ? e : e.touches[0],
        ghost,
        frame,
        previous,
        previousEdge,
        deleteZone,
        grabX,
        grabY;
      const { clientX: x, clientY: y } = point;
      const timer = pointer ? null : setTimeout(pickUp, 300);

      function pickUp() {
        if (!bar.isConnected || !canvas.clientHeight) return cancel();
        if (pointer) {
          canvas.setPointerCapture(e.pointerId);
          window.getSelection()?.removeAllRanges();
        }
        const rect = bar.getBoundingClientRect();
        grabX = block ? x - rect.left : 50;
        grabY = block ? y - rect.top : 20;
        ghost = lift(bar, canvas);
        canvas.classList.add("dragging");
        body.classList.add("holding");
        draw();
      }
      function destination() {
        const { clientX, clientY } = point;
        const hit = document.elementFromPoint(clientX, clientY);
        if (!hit) return {};
        if (block && !page) {
          const remove = hit.closest("[data-delete-zone]");
          if (remove) return { zone: "@delete", remove };
        }
        if (!canvas.contains(hit)) return {};
        const slot = hit.closest(".gap,.block,.returnBlock");
        const zoom = Number(stage.style.zoom) || 1;
        if (
          page ||
          !slot ||
          (body.contains(hit) &&
            body.parentElement?.classList.contains("loose"))
        ) {
          const rect = stage.getBoundingClientRect();
          return {
            zone: "@free",
            x: Math.max(8, Math.round((clientX - grabX - rect.left) / zoom)),
            y: Math.max(8, Math.round((clientY - grabY - rect.top) / zoom)),
          };
        }
        if (slot.dataset.return)
          return slot.dataset.return === source ? { zone: "@home" } : {};
        if (body.contains(slot)) return {};
        const zone = slot.id.slice(5);
        if (slot.classList.contains("gap")) return { zone };
        const edge = nearbyGap(slot, clientY);
        if (edge) {
          const box = slot.getBoundingClientRect();
          const snap = Math.min(12, box.height / 4);
          if (clientY - box.top < snap || box.bottom - clientY < snap)
            return { zone: edge };
        }
        return { zone, edge };
      }

      function draw() {
        frame = 0;
        const { clientX, clientY } = point;
        const bounds = canvas.getBoundingClientRect(),
          next = destination();
        if (next.remove !== deleteZone) {
          deleteZone?.classList.remove("deleting");
          deleteZone = next.remove;
          deleteZone?.classList.add("deleting");
          ghost.classList.toggle("discard", !!deleteZone);
        }
        if (next.zone !== previous || next.edge !== previousEdge) {
          target(source, next.zone, false, next);
          ghost.classList.toggle(
            "snapping",
            !!canvas.querySelector(".gap.valid"),
          );
        }
        previous = next.zone;
        previousEdge = next.edge;
        canvas.classList.toggle("hintAbove", clientY > bounds.bottom - 155);
        ghost.style.transform =
          "translate3d(" +
          (clientX - grabX) +
          "px," +
          (clientY - grabY - (pointer ? 0 : 24)) +
          "px,0) scale(var(--scale,1))";
        if (
          clientX < bounds.left ||
          clientX > bounds.right ||
          clientY < bounds.top ||
          clientY > bounds.bottom
        )
          return;
        const edge = (v, min, max) =>
          v < min + 32 ? -10 : v > max - 32 ? 10 : 0;
        const dx = edge(clientX, bounds.left, bounds.right);
        const dy = edge(clientY, bounds.top, bounds.bottom);
        if (dx || dy) {
          const { scrollLeft, scrollTop } = canvas;
          canvas.scrollBy(dx, dy);
          if (
            canvas.scrollLeft !== scrollLeft ||
            canvas.scrollTop !== scrollTop
          )
            frame = requestAnimationFrame(draw);
        }
      }

      function move(event) {
        if (pointer) {
          if (event.pointerId !== e.pointerId) return;
          if (!(event.buttons & 1)) return cancel();
          point = event;
        } else {
          if (event.touches.length !== 1) return cancel();
          point = event.touches[0];
        }
        if (!ghost) {
          if (
            Math.hypot(point.clientX - x, point.clientY - y) > (pointer ? 5 : 8)
          ) {
            if (pointer) pickUp();
            else cancel();
          }
          return;
        }
        if (event.cancelable) event.preventDefault();
        if (!frame) frame = requestAnimationFrame(draw);
      }
      function finish(event) {
        if (pointer && event.pointerId !== e.pointerId) return;
        if (!ghost) return cancel();
        point = pointer ? event : event.changedTouches[0] || point;
        if (event.cancelable) event.preventDefault();
        const next = destination();
        cancel();
        if (next.zone) target(source, next.zone, true, next);
      }
      cancel = () => {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        events.abort();
        if (ghost) {
          canvas.classList.remove("dragging", "hintAbove");
          if (pointer && canvas.hasPointerCapture(e.pointerId))
            canvas.releasePointerCapture(e.pointerId);
          deleteZone?.classList.remove("deleting");
          ghost.remove();
          body.classList.remove("holding");
          target(null, null);
        }
        cancel = null;
      };
      if (pointer) {
        document.addEventListener("pointermove", move, options);
        document.addEventListener("pointerup", finish, options);
        document.addEventListener("pointercancel", cancel, options);
        canvas.addEventListener("lostpointercapture", cancel, options);
      } else {
        const touchOptions = { ...options, passive: false };
        document.addEventListener("touchmove", move, touchOptions);
        document.addEventListener("touchend", finish, touchOptions);
        document.addEventListener("touchcancel", cancel, options);
      }
      window.addEventListener("blur", cancel, options);
      window.addEventListener("resize", cancel, options);
      window.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "Escape" && ghost) {
            event.preventDefault();
            event.stopPropagation();
            cancel();
          }
        },
        { ...options, capture: true },
      );
    }
    document.addEventListener("pointerdown", pointerDown);
    document.addEventListener("touchstart", touchStart, { passive: true });
    detach = () => {
      cancel?.();
      document.removeEventListener("pointerdown", pointerDown);
      document.removeEventListener("touchstart", touchStart);
    };
  };
}
