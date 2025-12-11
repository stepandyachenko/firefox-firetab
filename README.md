# FireTab New Tab (Firefox)

Custom neon new tab with search, suggestions, weather, clock, local to-dos, draggable hot tabs, and a flexible CSS customization modal.

## Features
- Search bar with Go; Enter uses current tab, Shift+Enter opens new tab. Middle-click Go also opens new tab.
- Suggestions (Google) with toggle; shift-click or middle-click a suggestion opens in new tab.
- Weather widget (top-left), clock (top-center), to-dos (top-right, local storage).
- Hot tabs as draggable blobs; hover shows edit/remove; middle-click opens in new tab.
- Customize modal: add unlimited CSS blocks, enable/disable each, rename via double-click, and edit with tab-to-spaces.

## Install (temporary load)
1) Firefox → `about:debugging#/runtime/this-firefox`
2) **Load Temporary Add-on…** → select `manifest.json`
3) Open a new tab to view FireTab.

## Using the UI
- Search: Enter/Go for current tab; Shift+Enter or middle-click Go for new tab.
- Suggestions: Arrow/Enter or click; Shift+click or middle-click for new tab.
- Weather: set location via input; persists.
- To-dos: add, mark done/undo, toggle completed.
- Hot tabs: click to open, middle-click for new tab, drag to reorder, edit/remove on hover.

## CSS Customization (Customize modal)
- Open via pencil button beside the add-hot-tab “+” at bottom center.
- Add CSS block: click **+ Add CSS block**. A new block appears with:
  - Name (double-click title to edit; ✓ to save).
  - Enable toggle.
  - CSS textarea (Tab inserts two spaces; full-width).
- Remove a block: click **Remove**.
- Save: click **Save** to persist and apply; blocks are stored locally.
- Tip: Write full selectors/rules, e.g.:
  - `.card { border: 1px solid red; }`
  - `.hot-tab { filter: grayscale(1); }`
  - `body { background: #000; }`

## Development notes
- Manifest v2, overrides new tab via `chrome_url_overrides.newtab`.
- Suggestions: Google (`suggestqueries.google.com`).
- Weather: Open-Meteo (`api.open-meteo.com`) current weather.
- No build step; edit files and reload via `about:debugging`.

