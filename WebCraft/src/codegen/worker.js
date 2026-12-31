import { generate, archive } from "./export.js";

self.onmessage = async ({ data: { project, format } }) => {
  try {
    if (format === "zip") {
      const result = await archive(project);
      self.postMessage({ result }, [result.buffer]);
    } else {
      self.postMessage({ result: await generate(project) });
    }
  } catch (error) {
    self.postMessage({
      error: error.message || "Could not generate the site.",
    });
  }
};
