import { build } from "esbuild";
// Bundle the actual ZIP entry point and mounted files for a browser reloadable test site.
export async function serveExport(page, zip) {
  const result = await build({
    stdin: {
      contents: await zip.file("src/main.jsx").async("string"),
      loader: "jsx",
      resolveDir: process.cwd(),
    },
    plugins: [
      {
        name: "archive",
        setup(context) {
          context.onResolve(
            { filter: /^\.\/(App\.jsx|styles\.css)$/ },
            (args) => ({
              path: "src/" + args.path.slice(2),
              namespace: "archive",
            }),
          );
          context.onLoad(
            { filter: /.*/, namespace: "archive" },
            async (args) => ({
              contents: await zip.file(args.path).async("string"),
              loader: args.path.endsWith("css") ? "css" : "jsx",
              resolveDir: process.cwd(),
            }),
          );
        },
      },
    ],
    outdir: "out",
    bundle: true,
    write: false,
    jsx: "automatic",
  });

  const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;
  const css = result.outputFiles.find((f) => f.path.endsWith(".css")).text;
  const html = (await zip.file("index.html").async("string")).replace(
    "</head>",
    '<link rel="stylesheet" href="/styles.css"></head>',
  );
  await page.route("http://webcraft.test/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const [contentType, body] =
      path === "/src/main.jsx"
        ? ["text/javascript", js]
        : path === "/styles.css"
          ? ["text/css", css]
          : ["text/html", html];
    return route.fulfill({ contentType, body });
  });
  await page.goto("http://webcraft.test/");
}
