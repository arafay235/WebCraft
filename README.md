# WebCraft

[Open WebCraft](https://arafay235.github.io/WebCraft/) · [Editor guide](WebCraft/README.md) · [Test report](WebCraft/TEST-REPORT.md)

Build multi-page websites with visual blocks. Drag a block onto the workbench, edit its properties and see the result in the live preview. Open Blueprint to see the React and CSS behind your design.

![The WebCraft editor with a block workbench and live preview](WebCraft/screenshots/WebCraft-0.png)

## Save and share a project

WebCraft saves your work in the current browser. Choose **Download project JSON** to back it up or move it to another device. **Export ZIP** produces a standalone Vite and React project along with an editable copy of your site.

## Run locally

Use Node.js 24 and npm. From the repository root, run

```sh
cd WebCraft
npm ci
npm run dev
```

For offline use, download and extract the repository, then open `WebCraft/offline.html`. Keep the adjacent assets and folders in place. Windows launchers are in [WebCraft-tools](WebCraft-tools/).

## Build and publish

From the WebCraft directory, run `npm run lint`, `npm test` and `npm run build`. Run `npm run offline` to refresh the downloadable editor after changing its source.

The [Pages workflow](.github/workflows/deploy.yml) checks each push to `main`, builds the app and publishes the contents of `WebCraft/dist` to GitHub Pages.
