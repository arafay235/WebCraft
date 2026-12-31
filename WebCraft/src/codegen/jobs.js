// Each task gets a worker so pending code requests can be cancelled immediately
// without interrupting an export. The offline build embeds the worker source.
let embedded;
function createWorker() {
  if (typeof WEBCRAFT_WORKER !== "undefined") {
    embedded ??= URL.createObjectURL(
      new Blob([WEBCRAFT_WORKER], { type: "text/javascript" }),
    );
    return new Worker(embedded);
  }
  return new Worker(new URL("./worker.js", import.meta.url), {
    type: "module",
  });
}

export async function buildSite(project, format, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const worker = createWorker();
  let abort;
  return new Promise((resolve, reject) => {
    abort = () => reject(signal.reason);
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }) =>
      data.error ? reject(new Error(data.error)) : resolve(data.result);
    worker.onerror = () =>
      reject(
        new Error(
          "Could not load the code generator. Reopen WebCraft and try again.",
        ),
      );
    worker.postMessage({ project, format });
  }).finally(() => {
    signal?.removeEventListener("abort", abort);
    worker.terminate();
  });
}
