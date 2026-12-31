import { createElement as h, useRef, useState, useLayoutEffect } from "react";
import { frame } from "../runtime/frame.js";

export function Viewport({ width }) {
  const host = useRef();
  // Wait for a visible panel before starting the sandbox and loading its media.
  // Keep it mounted afterwards so changing tabs preserves interactive state.
  const [mounted, mount] = useState(
    () => window.matchMedia("(min-width: 760px)").matches,
  );
  useLayoutEffect(() => {
    const panel = host.current,
      iframe = panel.firstChild;
    function resize() {
      const available = panel.clientWidth;
      if (!available) return;
      if (!iframe) {
        mount(true);
        return;
      }
      const size = width || available;
      const scale = Math.min(1, available / size);
      iframe.style.width = size + "px";
      iframe.style.height = Math.ceil(panel.clientHeight / scale) + "px";
      iframe.style.transform = "scale(" + scale + ")";
      iframe.style.left = Math.max(0, (available - size) / 2) + "px";
    }
    const observer = new ResizeObserver(resize);
    observer.observe(panel);
    resize();
    return () => observer.disconnect();
  }, [width, mounted]);
  return h(
    "div",
    { className: "frame", ref: host },
    mounted &&
      h("iframe", {
        sandbox: "allow-scripts",
        title: "Live preview",
        srcDoc: frame,
      }),
  );
}
