import { readFileSync } from "node:fs";
export default {
  plugins: [
    {
      name: "font-license",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "assets/DM-Sans-LICENSE.txt",
          source: readFileSync(
            new URL("./resources/DM-Sans-LICENSE.txt", import.meta.url),
          ),
        });
      },
    },
  ],
  base: "./",
  worker: { format: "es" },
  build: { target: "es2022", minify: "esbuild" },
};
