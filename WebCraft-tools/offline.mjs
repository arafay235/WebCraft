import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
process.chdir(fileURLToPath(new URL("../WebCraft/", import.meta.url)));
const { build } = createRequire(
  new URL("../WebCraft/package.json", import.meta.url),
)("esbuild");
const common = {
  bundle: true,
  write: false,
  target: "es2022",
  minify: true,
};
// A file:// page cannot import a module worker. Bundle a local copy for a Blob worker.
const worker = await build({
  ...common,
  entryPoints: ["src/codegen/worker.js"],
});
const result = await build({
  ...common,
  entryPoints: ["src/main.ts"],
  define: {
    "process.env.NODE_ENV": '"production"',
    WEBCRAFT_WORKER: JSON.stringify(worker.outputFiles[0].text),
    "import.meta.url": '"file:///"',
  },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
fs.writeFileSync(
  "offline.html",
  fs
    .readFileSync("index.html", "utf8")
    .replace(
      '<script type="module" src="./src/main.ts"></script>',
      () => "<script>" + js + "</script>",
    ),
);
