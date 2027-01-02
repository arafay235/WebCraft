// A base URL can be a GitHub Pages subdirectory or a direct editor link.
export function editorUrl(base) {
  const url = new URL(base);
  if (url.protocol === "file:" || url.pathname.endsWith("/editor.html"))
    return url.href;
  if (url.pathname.endsWith("/index.html"))
    url.pathname = url.pathname.slice(0, -10);
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  url.pathname += "editor.html";
  return url.href;
}
