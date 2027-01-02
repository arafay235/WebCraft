# WebCraft

Build a website visually and export a standalone Vite + React app. Keep WebCraft and WebCraft-tools side by side.

## Home, user guide and editor

Start the local server with `npm run dev`. The root opens a one-screen landing page. Choose **Try demo** to experiment without changing your saved project, or pick any of the four coloured blocks to open its guide entry. Bookmark `editor.html` to go straight to the builder, or open `guide.html` for searchable instructions and all 30 blocks. From the editor, the WebCraft logo opens the home page and **Project menu → User guide** opens the guide in another tab.

For a local file preview without a server, double-click `index.html` or `guide.html`. Their editor links use `offline.html`. Keep the adjacent resource and source folders intact. A browser may keep separate saves for local files, the development server and the published site. Download project JSON to transfer your project.

After changing the site scripts or editor, run `npm run offline` to refresh the offline bundles. Run `npm run build` and `npm run test:site` to test the three entry points with Chrome. Use `node tests/site.mjs --webkit` with the matching Playwright WebKit installation for a second browser engine.

## Start on Windows

- Open offline.html directly or run Open-offline.bat. Keep the resources folder and src/editor/style.css in place. This build includes the editor libraries. External media still needs a connection.
- Run-local.bat installs the dependencies and starts the development server. Use Node.js 22.12+ and npm. Leave the terminal open and press Ctrl+C to stop.
- Build.bat checks TypeScript and builds dist. Preview-build.bat serves the build. Test.bat runs the model and file tests. Lint.bat checks the source. Refresh-offline.bat bundles the current editor into offline.html.

## Find your way around

Inventory and Outline share the left panel. Open a category to see its blocks. The arrow next to the project name opens the project menu for file operations, sound and theme. WebCraft starts in night mode. The home page, guide and editor share your saved theme on the same site.

Blocks size themselves to their content. Drag a block or a group onto the dotted workbench to move it freely while keeping its place on the site. Use **Snap back** to return one group or **Tidy up** to restore the current page. Drag the Page header to move its stack. This tab remembers the arrangement for each page across reloads. To change the actual site, drop into a highlighted gap or a compatible container.

Use Focus mode beside the zoom controls to hide both side panels. Escape returns to the regular layout. The Tinker panel can also collapse independently. Hover over a block or preview element to find its counterpart. Double-click a workbench block to focus its first editable field. Zoom controls sit in the Workbench toolbar. With the keyboard, use Enter to select or add a block. To move it, press Space, use the arrow keys, then press Space to drop or Escape to cancel.

On tablets, the panel icon in the Workbench header switches between the block library and live preview.

### Editing on a phone

- **Blocks** keeps categories on the left. Tap an item to add it, or use search across categories. Open **Outline** to move a block to a different container.
- **Build** lets you select and rearrange blocks. Use the up and down arrows to reorder siblings, or hold a block briefly to drag it. Swipe to scroll. Tap **Add block** inside an empty container to fill it. The **…** menu includes duplicate, copy, paste and save for reuse.
- **View** lets you tap content such as text or an image to edit it. Page links still navigate. Use the full **Preview** to try the site without editing.
- **Edit** keeps the page above the controls in portrait and beside them in landscape. Tap another block in the preview to change the selection. Expand the controls for more room, or tap **Done** to return to the previous panel. When the screen gets very short, the fields take priority.

The code icon in **Build** opens Blueprint.

## Pages and navigation

- Open the current page name beside **Workbench** (on phones, tap **Build** first). Choose **New page**, or use **Inventory > Layout > Page**. New pages start with an editable heading.
- Use the same menu to switch pages, rename or duplicate the current page, make it the home page, or delete it. Renaming changes the navigation label and leaves the page content and address intact. Deleting a page redirects its linked blocks to the home page. Undo restores the page and links.
- Adding a second page shows a navigation bar on the site. To design your own navigation, select a **Link** or **Button** block, choose a page under **Tinker panel > Destination**, and turn off **Show navigation on site** in the page menu.
- Follow links in **World view** or **Preview** to switch pages. Select linked blocks on the workbench or in Outline to edit them. Each page has its own blocks and variables. Interactive values reset when you leave a page.
- Autosave and project files remember the last page you edited. Existing single-page projects open as Home. The exported React app starts on the home page and uses addresses like `#/about` so direct links, reloads and browser history work on static hosting.

## Keeping your work safe

Use the sun or moon in the top bar to change the editor and Blueprint theme together. Hover or focus an Inventory row for help. Drag a block back to Inventory to delete it, or hold and drop it onto Blocks on a phone. Undo restores the entire group.

Choose an Image or Video block to browse for a file, or drop a file directly on the workbench. Embedded media stays on this device, travels with project downloads and is packaged in `src/media` in the React export. Keep uploads within 7 MB per project or paste a direct URL for larger media.

WebCraft saves locally in this browser. To keep an independent copy, choose **Download project JSON** from the project menu. Going home from the editor also offers to download an editable `.webcraft.json` backup. Choose **Import project** on the home page or in the project menu to reopen that file or a `.webcraft.zip` export. The editor checks the format and shows the project name, version, pages and block count before you confirm. It reads the ZIP’s `webcraft.json` file, so changes made directly to exported code stay separate.

If a different tab has saved newer content, autosave pauses in this tab. Select the **Unsaved** warning or open the project menu. Download your draft to keep both versions. **Open saved version** loads the browser's copy. **Save this version** asks before replacing it. These actions apply to the whole site.

If WebCraft cannot read a previous save, you can use **Download original save** to keep the raw data for recovery. It remains protected while you edit. If storage is unavailable, download your work before closing the tab.

## Make a profile page

1. Select the page in Outline. Switch to Inventory, open Layout and add a Card. Click a tile to add it to the selected container or drag it onto a block or gap. Search covers every category.
2. Add an Image, Heading, Paragraph and Link inside the card. Select items on the workbench, in Outline or in the live preview. Edit content and layout in the Tinker panel. Width and height use pixels. A zero value means automatic sizing, except that a media block with zero width fills the available width. Choose a position other than static to show offsets.
3. Select the card and attach Style blocks. Later modifiers override earlier ones for the same property. The Tinker panel lists which properties each modifier controls. Reorder them with the Outline arrows. Use **Move into** to choose a new parent block.
4. Open Blueprint on the workbench to inspect App.jsx and styles.css. The selected block's line is highlighted. Modifiers share their host's line.
5. Download project JSON in the project menu saves your editable project. Export ZIP downloads an independent app. Extract the archive, run `npm install` then `npm run dev` in the extracted directory. Use `npm run build` for a production build.
6. Import project accepts a WebCraft JSON file or a ZIP containing webcraft.json. Import replaces the current site and can be undone. Changes autosave locally for the current browser and origin. Undo history resets on reload. Hand edits to exported JSX do not update the saved block data.

Ctrl+Z and Ctrl+Y undo and redo outside text fields. Delete removes a block and its descendants. The root stays in place. External links and maps stay inactive in the preview. Use When Clicked and Set Variable to make a button interactive.

## Editing and reusing blocks

- The path below the workbench lets you select a parent. A horizontal group is labelled Row and a vertical group is labelled Column. Change Direction to switch between them. Use arrows next to branches in Outline to collapse or expand them. Selecting a hidden descendant on the workbench or in World view reveals its path.
- Use the toolbar below the canvas to duplicate, copy, paste or bookmark a block. Duplicate inserts a sibling. Paste adds a child where accepted, or tries the selected block's parent. Each copy includes nested content, styles and events. A copied button references variables by name. Add its page-level variable separately if necessary.
- The bookmark saves a named snapshot to Inventory → Saved, available across projects in the same browser and origin. Inserted copies can be edited independently. Removing a saved item leaves existing copies intact. The library stays local and is separate from exported project files.
- Double-click Text, Heading or Paragraph in World view. Press Enter or click away to commit, Shift+Enter to insert a line and Escape to cancel. Use Tinker for repeated content. Expanded Preview is for testing.
- Use Fit, Desktop (1280 px), Tablet (768 px) and Phone (375 px) to preview layouts at different viewport widths. Large previews scale down to fit the editor. These controls do not create per-device style overrides.
- In Tinker, expand Size, spacing & position for additional controls. Type a six-digit hex colour including the # sign, then press Enter. Blueprint includes a Copy code button for the current file.

### Keyboard shortcuts

Outside of text fields, Ctrl+D duplicates a block, Ctrl+C and Ctrl+V copy and paste within the editor, and Ctrl+K focuses inventory search. Ctrl+S downloads a project JSON file. Use Command in place of Ctrl on macOS.

## Quests and interactions

Open **Quests** and choose Profile card. Use Find to jump to the suggested inventory block, then click the highlighted tile. The editor checks your page as you work. Complete all four quests to earn stars. Free build starts on to keep the whole inventory available for existing projects. Turn it off in Quests to unlock categories as you progress. Expand **Learn about** in Tinker for help with the selected block. The sun or moon toggles day and night themes. Sound starts muted. Preferences and stars stay in this browser.

To build a counter manually, add Make Variable and Show Variable from State. Add a Button from Text and set **Button label** to Like. With the Button selected, choose When Clicked from Events, then Set Variable from State. Use the same variable throughout and choose **Add** and set **Amount to add** to 1. Click Like in World view. Open Blueprint for the generated React hooks. Set Variable also supports setting a number and toggling between 0 and 1. Edit a declaration to rename references. An undeclared variable starts at zero. Preview values reset when you change the page’s blocks or leave the page. Renaming the project and changing the navigation bar keep the current values.

Put content inside If to display it conditionally. Repeat uses the first 50 lines, one item per line. Add Text inside Repeat and use {{item}} in the text. Keep Repeat blocks separate. Variables are shared across repeated items.

See [the first-time user test](USABILITY.md) for the remaining human review.

## Large projects and artwork

A site can contain up to 3,000 blocks across all pages. On long pages, WebCraft draws the groups around your scroll position. Use Outline or click in World view to jump to a distant block. The live preview displays the current page, and Blueprint and Export ZIP include the whole site. An export uses the version from the moment you started it, so later edits are saved separately.

The original brand PNGs remain in resources alongside full-resolution lossless WebP copies. The header uses smaller high-density copies named brand-mark-header.webp and brand-name-header.webp. Keep those files, favicon.png and the font with the offline editor. The production build includes only the display assets.

## Test results

See the [test report](TEST-REPORT.md) for browser coverage, fixes, known limits and instructions for repeating the checks.

## Development and hosting

From WebCraft run `npm ci`, `npm test`, `npm run lint`, `npm run build` and `npm run offline`. Run `npm run test:browser` and `npm run test:experience` with Microsoft Edge installed after building both editions. To test the published site instead, set EDITOR_URL to the full GitHub Pages URL in a fresh terminal. Set EXPORTED to the local URL of an exported starter project to compare its rendered layout as well.

After building, run `npm run test:performance` to measure startup, editing and switching pages in an isolated Edge profile. The [test report](TEST-REPORT.md) includes larger test settings.

[Open WebCraft on GitHub Pages](https://arafay235.github.io/WebCraft/). The [deployment workflow](../.github/workflows/deploy.yml) checks the app and publishes the contents of WebCraft/dist on pushes to main. For Netlify, use WebCraft as the base directory and dist as the publish directory.
