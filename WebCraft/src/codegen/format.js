import { format } from "prettier/standalone";
import babel from "prettier/plugins/babel";
import estree from "prettier/plugins/estree";
import postcss from "prettier/plugins/postcss";

export async function formatSource(jsx, css) {
  const code = await format(jsx, { parser: "babel", plugins: [babel, estree] });
  const styles = await format(css, { parser: "css", plugins: [postcss] });
  return { code, styles };
}
