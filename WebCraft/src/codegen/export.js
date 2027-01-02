import { bindings } from "../blocks/logic.js";
import { blockKind } from "../editor/fields.js";
import { toCode } from "./tree.js";
import { baseCSS, navigationCSS } from "../runtime/frame.js";
import { snapshot } from "./snapshot.js";
const css = (style) =>
  Object.entries(style)
    .map(
      ([k, v]) =>
        k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()) + ": " + v + ";",
    )
    .join("\n");
// Each page owns its hooks. Switching pages unmounts the previous component.
function siteRouter(project) {
  const routes = project.pages
    .map(
      ({ id, name }, i) =>
        "{id:" +
        JSON.stringify(id) +
        ",name:" +
        JSON.stringify(name) +
        ",component:Page" +
        (i + 1) +
        "}",
    )
    .join(",");
  const nav = project.navigation
    ? `<nav className="wc-nav" aria-label="Pages">
   {pages.map(page=><a key={page.id} href={"#/"+page.id} aria-current={page===active?"page":undefined}>{page.name}</a>)}
  </nav>`
    : "";
  const revealCurrentLink = project.navigation
    ? `const menu=document.querySelector(".wc-nav");
      const current=menu.querySelector("[aria-current]");
      function revealActive(){ menu.scrollTop=current.offsetTop-10; }
      revealActive();
      const observer=new ResizeObserver(revealActive);
      observer.observe(menu);
      return ()=>observer.disconnect();`
    : "";
  return `
  const pages=[${routes}]
  function currentPage(){
    return pages.find(page=>window.location.hash==="#/"+page.id) || pages[0]
  }
  export default function App(){
    const [active,setActive]=useState(currentPage)
    useEffect(()=>{
      function navigate(){setActive(currentPage())}
      window.addEventListener("hashchange",navigate)
      return ()=>window.removeEventListener("hashchange",navigate)
    },[])
    useEffect(()=>{
      document.title=active.name+" · "+${JSON.stringify(project.name)}
      window.scrollTo(0,0)
      ${revealCurrentLink}
    },[active])
    const Screen=active.component
    return <>${nav}<Screen/></>
  }`;
}
export async function generate(project, media = new Map()) {
  // Keep binary files out of the code viewer and write each upload once.
  function mediaRef(src) {
    if (!src.startsWith("data:")) return;
    if (media.has(src)) return media.get(src).name;
    const match =
      /^data:(image\/(?:jpeg|png|gif|webp|avif)|video\/(?:mp4|webm|ogg|quicktime));base64,/i.exec(
        src,
      );
    if (!match || !/^[A-Za-z0-9+/]+={0,2}$/.test(src.slice(match[0].length)))
      return;
    const name = "media" + (media.size + 1);
    const ext = match[1]
      .split("/")[1]
      .toLowerCase()
      .replace("quicktime", "mov");
    media.set(src, {
      name,
      file: "media/" + name + "." + ext,
      offset: match[0].length,
    });
    return name;
  }
  const multiple = project.pages.length > 1;
  const marks = new Map(),
    names = new Map(),
    rules = [baseCSS];
  if (multiple && project.navigation) rules.push(navigationCSS);
  let index = 0,
    hasHooks = false;
  const components = project.pages.map(({ root }, i) => {
    const ctx = bindings({ ...project, root });
    ctx.mediaRef = mediaRef;
    for (const v of ctx.vars.values()) {
      if (multiple) {
        v.name = "page" + (i + 1) + "Value" + v.index;
        v.set = "setPage" + (i + 1) + "Value" + v.index;
      }
      if (project.nodes[v.id].type === "MakeVariable")
        marks.set(v.id, "[" + v.name + ",");
    }
    const hooks = [...ctx.vars.values()]
      .map(
        (v) =>
          "const [" + v.name + ", " + v.set + "]=useState(" + v.value + ");",
      )
      .join("\n");
    if (hooks) hasHooks = true;
    const jsx = toCode(
      project,
      root,
      (node, d, mods) => {
        const name = blockKind(node).toLowerCase() + "-" + ++index;
        for (const item of [node, ...mods]) names.set(item.id, name);
        rules.push("." + name + "{" + css(d.style) + "}");
        if (d.hover) rules.push("." + name + ":hover{" + css(d.hover) + "}");
        return name;
      },
      ctx,
    );
    const declaration = multiple
      ? "function Page" + (i + 1)
      : "export default function App";
    return declaration + "(){" + hooks + "return (" + jsx + ");}";
  });
  const imports = multiple
    ? 'import {useState,useEffect} from "react";'
    : hasHooks
      ? 'import {useState} from "react";'
      : "";
  const { formatSource } = await import("./format.js");
  const { code, styles } = await formatSource(
    imports +
      [...media.values()]
        .map(
          ({ name, file }) =>
            "\nimport " + name + ' from "./' + file + '?url";',
        )
        .join("") +
      '\nimport "./styles.css";\n' +
      components.join("\n\n") +
      (multiple ? siteRouter(project) : ""),
    rules.join("\n"),
  );
  return { code, styles, names, marks };
}
export async function archive(project) {
  const media = new Map();
  const [{ code, styles }, { default: JSZip }] = await Promise.all([
    generate(project, media),
    import("jszip"),
  ]);
  const zip = new JSZip();
  for (const [src, { file, offset }] of media)
    zip.file("src/" + file, src.slice(offset), { base64: true });
  zip.file("webcraft.json", snapshot(project));
  zip.file(
    "package.json",
    JSON.stringify(
      {
        name: "my-site",
        private: true,
        type: "module",
        scripts: { dev: "vite", build: "vite build" },
        dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" },
        devDependencies: { vite: "^6.3.5", "@vitejs/plugin-react": "^4.4.1" },
      },
      null,
      2,
    ),
  );
  zip.file(
    "vite.config.js",
    "import react from '@vitejs/plugin-react'\nexport default { base: './', plugins: [react()] }\n",
  );
  zip.file(
    "index.html",
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><title>' +
      project.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
      '</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>',
  );
  zip.file(
    "src/main.jsx",
    "import { createRoot } from 'react-dom/client'\nimport App from './App.jsx'\n\ncreateRoot(document.getElementById('root')).render(<App />)\n",
  );
  zip.file("src/App.jsx", code);
  zip.file("src/styles.css", styles);
  zip.file(
    "README.md",
    "# My site\n\nRun `npm install` and `npm run dev` with Node 22+. Run `npm run build` for deployment. To edit the original blocks, choose Import project in WebCraft and select the entire ZIP or webcraft.json. Edits to the generated React and CSS files do not change the saved blocks. Multi-page sites use hash links such as #/about. No server routing configuration is required.",
  );
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
