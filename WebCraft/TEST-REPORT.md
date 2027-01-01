# WebCraft test report

I tested the editor with fresh browser profiles and disposable projects. The checks used the production build, the offline HTML file, a downloaded React ZIP and a separately installed copy of that ZIP. They ran locally on Windows with Node 24.19.0 and npm 12.2.3.

## Large projects on desktop

The desktop stress test uses a fresh Chrome profile at 1440 by 900, with the live preview visible. It applies a twofold CPU slowdown, a 10 Mbps download limit and 40 ms latency. The starter transferred 208 KB in the local production build, including fonts and both header images. The previous release transferred 349 KB under the same settings.

| Pages | Total blocks | Active page | First workbench frame | Select | Outline move | Mouse drag through saved drop |
| --- | --- | --- | --- | --- | --- | --- |
| 12 | 2,150 | 500 | 2.11 s | 23 ms | 37 ms | 1,005 ms |
| 3 | 3,000 | 2,800 | 2.22 s | 21 ms | 56 ms | 815 ms |
| 100 | 3,000 | 525 | 2.26 s | 22 ms | 39 ms | 811 ms |

These local samples depend on machine load. The first frame measurement ends when the workbench has mounted a child block. Selection and Outline timings are medians through layout for nine actions after one warm-up. Mouse timings include 18 separate automated pointer updates, waiting for a valid target and checking the saved order. They measure the whole gesture, including automation overhead. The untimed checks also cover cancelling with Escape, moving between containers, preserving unrelated preview elements through moves and undo, switching to the last page and reloading.

A separate run without throttling measured 7.2 ms median selection time with 2,800 active blocks. Only 30 workbench blocks initially mounted. The test scrolled to a distant block, selected it from the preview and Outline, dragged a block in a newly visible section, then verified that a React export and a concurrent edit retained their respective versions.

Run these commands in PowerShell from WebCraft with Chrome installed. Leave PERF_LIMIT unset for only the starter and 12-page project. Set EDITOR_URL to the published editor to check a deployment.

```powershell
npm.cmd run build
$env:PERF_LIMIT = "1"
npm.cmd run test:desktop-performance
```

## Large projects on phones

All 40 model, storage, file and preview tests passed in the mobile performance review. The new storage tests compare each immediate save with the full project, exercise imports with reused IDs and check that a drag leaves other pages and the undo history intact.

The following sample used the local production build in Chrome with a 390 by 844 touch viewport, a fourfold CPU slowdown, a 4 Mbps download limit and 80 ms of latency. The starter workbench opened in 3.79 seconds. Both large projects transferred 183 KB on initial load and mounted 30 workbench blocks near the starting position. The projects contained text and nested cards, with page roots included in the totals.

| Pages | Total blocks | Active page | First frame with blocks | Select | Reorder | Reorder after visiting View |
| --- | --- | --- | --- | --- | --- | --- |
| 12 | 2,150 | 500 | 5.29 s | 33 ms | 49 ms | 43 ms |
| 3 | 3,000 | 2,800 | 5.69 s | 23 ms | 99 ms | 154 ms |

The interaction columns show the median of nine button actions measured through layout after one warm-up. The test also reports time through the next animation frame, including the worst sample across all ten actions. The slowest reorder reached the next frame in 211 ms on the 12-page site and 269 ms on the 3-page site. These numbers vary with host load. A separate long-press gesture uses ten touch updates and checks the saved order, preview order, undo, page change and reload. Its duration includes browser automation overhead. The regular touch suite also checks swipes and cancelled drags.

To repeat these tests and a third case with 3,000 blocks over 100 pages, run these commands from WebCraft in PowerShell with Chrome installed. Omit PERF_LIMIT for just the starter and 12-page cases. Set EDITOR_URL to the deployed URL to test a published build in a temporary browser profile.

```powershell
npm.cmd run build
$env:PERF_LIMIT = "1"
npm.cmd run test:phone-performance
```

## Earlier results

All 37 model, file and preview tests passed with no skips in the performance review. Lint, the production build, the offline bundle and all six Edge browser scripts passed. The label and recovery checks in tests/clarity.mjs also passed in Chrome. The browser checks below include the earlier full testing round. The standalone installation and Firefox checks were part of that earlier round.

In the earlier testing round, Node reported 77.51% line, 91.71% branch and 93.57% function coverage for the source modules loaded by the model and file tests. The measurement excludes code that runs only in the browser, including most editor interactions. It cannot be read as a percentage of the whole application tested.

## Live desktop and touch review

The [published editor](https://webcraft.arafay.dev/) can run the same browser checks as the local production build. Tests use isolated browser profiles. The exported React app runs from the downloaded ZIP in a temporary browser fixture.

| Finding | Fix and regression check |
| --- | --- |
| A swipe over a block could change the order of the page. | A swipe scrolls without changing the saved tree. A 300 ms hold starts a deliberate touch drag. Tests check both gestures and undo. |
| Quest controls extended behind the navigation at 667 by 320. | Landscape phones use adjacent inventory and quest panels. Other short layouts allow scrolling. Checks cover 17 sizes in portrait and landscape. |
| Floating zoom covered blocks on smaller screens. | The workbench toolbar contains zoom, the page picker and Blueprint. Tests check the controls for overlap. |
| Losing the connection during the first Blueprint download blanked the editor. | A message stays in the code panel. The test blocks only that download, continues editing, reconnects and checks the saved text and code on reload. |
| Enter started dragging instead of activating a block. Preview dropped keyboard focus on close. | Enter selects or inserts, Space starts a keyboard move and Escape cancels it. The test checks that focus returns to Preview. |
| Phones downloaded a hidden 93,622-byte wordmark. | The image and preload now use the same width condition. Tests check that no request occurs on a phone and that the image loads on a wider display. |

### Mobile editing

The phone tests use Chromium with Pixel settings and Playwright WebKit with iPhone settings. The Chromium tests include continuous swipe and long-press gestures. Both engines exercise taps, editing, navigation, rotation, downloads and recovery. A simulated reduction in visible height covers an on-screen keyboard that leaves the layout viewport unchanged. These tests cannot verify a physical phone, native keyboard, Safari or Android download manager.

| Reproduction | Expected behavior |
| --- | --- |
| Tap ordinary text in View, then tap another block. | The first tap opens Edit and the next selects the new block. Links still navigate. |
| Clear the font size and type 24. Clear it again and leave the field. | The saved size stays at 24. Clearing the input does not save a minimum value. |
| Tap the slider slightly above the track and edit a hex colour. | The slider has a 44 px touch area. Browsers without a native colour input display a swatch beside the editable hex field. |
| Open Outline, select a block, edit and return to Blocks. | Hidden outline rows are removed during editing. The selected row is restored on return. |
| Search at 740 × 190 or create a page with only 290 px visible. | The search result, page name and confirmation controls remain reachable. The new page survives a reload. |

Install the matching WebKit browser once with `node node_modules/playwright-core/cli.js install webkit` to run the optional WebKit checks.

To repeat the live checks from the WebCraft folder, use a new PowerShell session. Close it or clear EDITOR_URL before returning to local tests.

```powershell
$env:EDITOR_URL = "https://webcraft.arafay.dev/"
npm.cmd run test:browser
npm.cmd run test:experience
npm.cmd run test:webkit
$env:PERF_PHONE=1
npm.cmd run test:performance
```

PERF_PHONE adds three simulated phone loads at 390 by 844 with 4× CPU slowdown, 4 Mbps download speed and 80 ms latency. The first paint can show the opening status. The workbench measurement records when the first editable block is in the document. The phone preview is created on the first visit to View or Preview. The performance script also reports desktop load events, transfer sizes and editing times. Before these fixes, on the published site with 12 pages and 2,150 blocks, the median selection took 6.6 ms and the median text input through layout took 17.3 ms. There were 500 blocks on the active page and nine samples per measurement. Results depend on network conditions, cache and machine load.

## Logic and wording review

- Checked the names of all 30 block types in Outline, Workbench, the selection path, the Tinker panel and the corresponding help. Compared 242 displayed field labels across the test project with the block settings. Checked the controls for changing orientation, variable operations and link types separately.
- Confirmed that a second tab could previously replace a more recent edit. Tested saving with two tabs, cancelling a replacement, opening the saved version and confirming a replacement. A damaged save stayed available to download on a 320-pixel screen. Autosave checks for changes before writing. It does not merge simultaneous edits.
- Confirmed that moving a block to its current position keeps Redo. Delayed edits to a removed block are ignored.
- Checked that the profile quests target one card and the counter quest considers all click actions. Checked that revealing a button above the active button preserves keyboard focus, and that project naming and navigation settings preserve preview counters.
- Reproduced and fixed an export failure where a repeated link had identical text and URL. Template substitution now changes only the displayed text.
- Reviewed the [desktop counter controls](screenshots/Counter-controls.png) and [phone controls](screenshots/Counter-mobile.png).

## Earlier findings and fixes

| Finding | Change | Verification |
| --- | --- | --- |
| The editor allowed a 101st level of nested blocks. The saved project then failed validation on reopen. Moving a group could put its children past the same limit. | The editor now checks the full group before a move. Inserting, moving, pasting and opening a file use the same depth limit. | The last valid level (100 below the root) opens correctly. New additions, moves and pastes past that limit leave the original tree intact. Direct imports of over-deep trees are rejected. |
| A freshly hosted React export requested a missing favicon from the site root. Chrome logged an HTTP 404. | The ZIP includes an explicit empty browser icon. A site owner can replace it with a custom icon. | Tested the exported HTML and loaded a rebuilt site in Chrome with console error checks enabled. |

## What was checked

| Area | Evidence |
| --- | --- |
| Editor build | ESLint, TypeScript checks as configured by the project, a production Vite build, and a fresh offline bundle. |
| Blocks and files | All 30 block types, modifier order, nested content, copy, paste, duplicate, JSON and ZIP round trips, previous single-page files, Unicode, emoji and multiline text. |
| Reliability | A seeded 500-iteration mix of edits and navigation, with inapplicable actions skipped. Validated the selection and autosave after dispatch, checked reopening at intervals, then replayed 60 undo and redo steps. Checked the 3,000-block import limit. |
| Error handling | Invalid JSON, corrupt archives, absent or duplicate project entries, invalid block data and oversized files. Browser checks verified that three rejected imports preserved current edits. Simulated a browser storage write failure and recovered the edit using a downloaded JSON file. |
| Editing | Dragging into a gap, selection, inline edit and cancellation, Outline, reusable blocks, focus mode, field changes, keyboard shortcuts and Blueprint highlighting. |
| Learning | All four quests, locked inventory items, theme and sound preferences, variable renaming, counter updates, conditionals and repeated content. |
| Pages | Add, duplicate, rename, delete, set home, hide navigation, internal links, buttons, autosave, re-import, undo and redo. Checked a ten-page phone menu, hash URLs, unknown routes, direct reload and browser Back and Forward. |
| Responsive layout | Simulated touch and reduced motion. Checked the page menu, header and document bounds at 320×640, 360×740, 390×844, 412×915, 640×320, 740×360, 768×1024, 820×1180, 1024×768, 1280×720 and 1440×900. |
| Preview and export | Used a two-page fixture covering all 30 types. Compared the 29 initially rendered elements inside the page, including text, tags, link targets, sizes and selected computed styles at 375, 768 and 1280 pixels. Compared again after a click changed conditional content. Verified hover, links, buttons and page state reset. |

## Browser checks

- **Edge 159** ran the main browser suite against the local build and offline editor, including the browser-mounted exported app.
- **Chrome 159** compared the production editor with a separately installed and built ZIP. Recovery and touch checks also ran in Chrome.
- **Firefox 162** ran a separate smoke test. It checked startup, page creation, persistence and switching in both editors. In the standalone React build it checked direct entry, a return button, a counter, a conditional, an internal link and the tab title.

## Startup and test reliability

One local rerun took longer than the original five-second page load limit. The tests now allow up to 60 seconds for navigation and 15 seconds for interactions. Drag insertion and the border preview wait for their expected results instead of sleeping for fixed intervals. This change does not establish a page speed target.

One Chrome run timed out looking for multilingual text after switching back to Home. The same workflow had passed in an earlier run. I separated this check into reading the saved text, waiting for the page selection, and comparing the exact text of the original preview block. All three checks passed on rerun. The original timeout remains unexplained. I did not observe lost content.

## Performance review

I ran the previous and optimized production builds back to back in local Edge sessions at 1440 by 900. Each build used the same generated project of 12 pages and 2,150 blocks, including 500 on the first page. These are observations from one Windows computer. The timing results depend on the machine, browser and system load.

| Measure | Previous build | Optimized build |
| --- | ---: | ---: |
| Header logo and wordmark, combined | 8,284,436 bytes | 165,458 bytes |
| Initial JavaScript before network compression | 2,564,544 bytes | 365,798 bytes |
| Median browser load event, three fresh profiles | 546 ms | 189 ms |
| Median selection through layout, nine selections | 39.6 ms | 7.1 ms |
| Median text input through layout, nine edits | 46.8 ms | 19.5 ms |
| Median input to next animation frame | 55.6 ms | 27.0 ms |
| Median time to switch pages and see the new preview, four switches | 494.5 ms | 189.5 ms |

The load event measures startup with the default project. The editing tests use the larger fixture. Input measurements include the editor layout and synchronous autosave. The preview updates separately. Switching times include browser automation. The benchmark reports resource totals from browser timing entries, which can include separate requests for the same image. The header row above counts each file once.

Both original PNGs are unchanged. I compared their decoded pixels with the full-size WebP copies at 2048 by 2048 and 2700 by 1472. All alpha values and all RGB values for pixels with nonzero alpha were identical. WebP can discard hidden color in fully transparent pixels. The full-size copies total 2,953,140 bytes. The editor displays the 256 by 256 and 896 by 488 versions, plus a separate 64 by 64 browser icon.

All three projects at the 3,000-block limit passed. The initial workbench mounted 30 blocks in each case.

| Pages | Blocks on the first page | Median selection | Median text input |
| ---: | ---: | ---: | ---: |
| 100 | 525 | 10.8 ms | 28.6 ms |
| 16 | 1,500 | 7.4 ms | 25.5 ms |
| 2 | 2,850 | 10.0 ms | 31.5 ms |

The checks covered scrolling to a distant block, selection from both preview and Outline, a drag within a newly visible section, undo, page changes, live edits and reload. The 16-page test also exported the full site while editing. The ZIP retained the earlier text and the reloaded editor retained the later change.

The offline edition bundles its libraries and the background worker to run from a local file. Its loading characteristics differ from the production server. The large test fixtures use text and nested cards. External media and large repeat lists can add more work.


## How to repeat

From the WebCraft folder, with dependencies installed and Edge available, run the following in PowerShell.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run offline
npm.cmd run test:browser
npm.cmd run test:experience
npm.cmd run test:performance
```

To repeat the 16-page test, open a new PowerShell session in WebCraft and run the commands below. For the 100-page case, use 100, 25 and 525 for the first three settings. For two pages, use 2, 150 and 2850. Leave PERF_EXPORT unset for those two cases.

```powershell
$env:PERF_PAGES=16
$env:PERF_BLOCKS=100
$env:PERF_FIRST=1500
$env:PERF_EXPORT=1
npm.cmd run test:performance
```

The browser command includes the parity, recovery and label checks. The model and file checks include the resilience and logic tests. For optional Chrome checks, set `$env:BROWSER_CHANNEL = "chrome"` and run `node tests/parity.mjs` and `node tests/recovery.mjs`. Use `node tests/clarity.mjs` to check interface text, focus and autosave recovery. By default these run against the offline editor. The independent install and Firefox smoke check were separate from the default suite.

To repeat the independent build check, set `PARITY_ZIP` to a new output file before running the parity test. Extract the ZIP in a clean folder, run `npm install` and `npm run build`, then serve the exported `dist` folder locally. Set `PARITY_URL` to that site and `EDITOR_URL` to the served WebCraft build before running the parity test again. Use a dedicated local test server and the same fixture for this check.

## Scope and remaining checks

These were automated checks on one Windows installation. Phone and tablet tests used browser emulation. Physical devices, Safari, screen-reader usability and live third-party map and video services remain unverified. The [beginner study](USABILITY.md) still requires real participants. No participant results were assumed.

The production build emitted non-blocking warnings about comments in Zod. npm reported that it skipped the esbuild post-install script in the temporary ZIP installation. The installed build tool still produced a working site on this machine.
