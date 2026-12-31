import { createElement as h, useRef, useLayoutEffect } from "react";
import { frame } from "../runtime/frame.js";

export function Viewport({ width }) {
  const host = useRef();
  useLayoutEffect(() => {
    const panel = host.current,
      iframe = panel.firstChild;
    function resize() {
      const available = panel.clientWidth;
      if (!available) return;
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
  }, [width]);
  return h(
    "div",
    { className: "frame", ref: host },
    h("iframe", {
      sandbox: "allow-scripts",
      title: "Live preview",
      srcDoc: frame,
    }),
  );
}
