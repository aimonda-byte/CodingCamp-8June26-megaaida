# Implementation Plan: Expense & Budget Visualizer

## Overview

Implement a fully client-side single-page application using plain HTML, CSS, and Vanilla JavaScript. All state is persisted in `localStorage`. The app is composed of a Balance Display, Input Form, Pie Chart (Chart.js), and Transaction List, coordinated via a lightweight custom event bus. All logic lives in `js/app.js` as module-pattern objects.

## Tasks

- [x] 1. Set up project structure and static HTML shell
  - Create `index.html` with semantic structure: `<header>`, `<main>`, balance display `<div id="balance-display">`, `<form id="transaction-form">` with fields and error spans, `<div id="chart-container">` with canvas and placeholder paragraph, `<ul id="transaction-list">`, and a storage banner insertion point
  - Add `<script>` tag for Chart.js CDN (`chart.umd.min.js@4`) before `app.js`
  - Add `<script src="js/app.js" defer></script>`
  - Wire all `id` attributes, `for`/`id` label pairs, `aria-describedby` on inputs, and `aria-label` on delete buttons per accessibility requirements
  - Create empty `css/styles.css` and empty `js/app.js` placeholder files
  - _Requirements: 6.1, 6.2, 6.4_

- [x] 2. Implement Storage module
  - [x] 2.1 Write the `Storage` module in `js/app.js`
    - Implement `Storage.load()` → `{ transactions, hadErrors }`: reads `"expense_budget_transactions"` key, `JSON.parse`s the value, validates it is an array, filters each element through `isValidTransaction()`, and returns valid entries plus a `hadErrors` flag
    - Implement `Storage.save(txList)` → `void`: serializes the array to JSON and writes to `localStorage`
    - Implement `isValidTransaction(obj)` guard checking `id` (string), `name` (string, non-empty), `amount` (number, 0.01–999,999,999.99), `category` (one of Food/Transport/Fun)
    - Wrap both `load` and `save` in `try/catch`; on error set `Storage.available = false` and call `Storage.onError(message)` callback
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 3. Implement Validator module
  - [x] 3.1 Write the `Validator` module in `js/app.js`
    - `Validator.validateItemName(str)` → `{ valid, error }`: rejects empty string, whitespace-only strings (trim check), and strings over 100 characters
    - `Validator.validateAmount(str)` → `{ valid, error }`: rejects non-numeric, zero, negative, > 999,999,999.99, and values with more than two decimal places
    - `Validator.validateCategory(str)` → `{ valid, error }`: rejects values not in `["Food", "Transport", "Fun"]`
    - _Requirements: 1.3, 1.4, 1.5, 1.6_

- [x] 4. Implement EventBus and State modules
  - [x] 4.1 Write the `EventBus` module in `js/app.js`
    - `EventBus.on(event, callback)` → stores callbacks keyed by event name
    - `EventBus.emit(event)` → calls all registered callbacks for the event
    - Single supported event: `"transactions:changed"`
    - _Requirements: (internal architecture)_

  - [x] 4.2 Write the `State` module in `js/app.js`
    - `State.init()`: calls `Storage.load()`, stores the result in-memory; if `hadErrors` is true calls `showDataWarning()`
    - `State.getAll()` → returns copy of the in-memory transactions array
    - `State.addTransaction(tx)`: appends to in-memory array, calls `Storage.save()` if available, emits `"transactions:changed"`
    - `State.deleteTransaction(id)`: filters out the matching id from in-memory array, calls `Storage.save()` if available, emits `"transactions:changed"`
    - Include `generateId()` helper using `crypto.randomUUID()` with fallback
    - _Requirements: 1.7, 2.6, 5.1, 5.2_

- [ ] 5. Checkpoint — Core logic complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement Balance Display and category totals helper
  - [x] 6.1 Write `getCategoryTotals(transactions)` helper in `js/app.js`
    - Reduce the transactions array into an object keyed by category, summing amounts
    - Categories with no transactions should default to `0`
    - _Requirements: 4.2, 4.7_

  - [x] 6.2 Write the `BalanceUI` module in `js/app.js`
    - `BalanceUI.init()`: stores reference to `#balance-display` element; registers `EventBus.on("transactions:changed", BalanceUI.render)`
    - `BalanceUI.render()`: sums all `amount` values from `State.getAll()`, formats with `toFixed(2)`, sets `element.textContent` to `Total Spent: $<amount>`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 7. Implement Input Form UI module
  - [x] 7.1 Write the `FormUI` module in `js/app.js`
    - `FormUI.init()`: binds `"submit"` listener on `#transaction-form`; binds `"input"` listeners on each field to clear the corresponding inline error and `aria-invalid`
    - On submit: call `Validator.validateItemName`, `Validator.validateAmount`, `Validator.validateCategory`; if any fail, set `aria-invalid="true"` and populate the matching `<span class="error-msg">` text, then `return` without saving
    - If all pass: build a `Transaction` object with `generateId()`, call `State.addTransaction(tx)`, then call `form.reset()` and explicitly set `category.value = ""`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

- [x] 8. Implement Transaction List UI module
  - [x] 8.1 Write the `ListUI` module in `js/app.js`
    - `ListUI.init()`: stores reference to `#transaction-list`; registers `EventBus.on("transactions:changed", ListUI.render)`; attaches a single `"click"` event delegation listener on the `<ul>` that checks `event.target.closest(".delete-btn")`, reads `li.dataset.id`, and calls `State.deleteTransaction(id)`
    - `ListUI.render()`: clears the `<ul>` innerHTML; gets `State.getAll()`, reverses a copy for newest-first order; if empty renders `<li class="empty-state">No transactions yet</li>`; otherwise renders one `<li data-id="<id>">` per transaction showing name, `amount.toFixed(2)`, category badge, and `<button class="delete-btn" aria-label="Delete transaction">🗑</button>`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [x] 9. Implement Pie Chart UI module
  - [x] 9.1 Write the `ChartUI` module in `js/app.js`
    - Define `CATEGORY_COLORS` constant: `{ Food: "#FF6384", Transport: "#36A2EB", Fun: "#FFCE56" }`
    - Implement `createChart(canvas, labels, data)` using Chart.js `pie` type with responsive layout, bottom legend, and percentage-formatted tooltip callbacks
    - `ChartUI.init()`: stores references to `#chart-container`, `#spending-chart` canvas, and `#chart-placeholder` paragraph; registers `EventBus.on("transactions:changed", ChartUI.render)`
    - `ChartUI.render()`: calls `getCategoryTotals(State.getAll())`, filters to categories with total `> 0`; if none remain: destroy chart instance (if any), hide canvas, show placeholder; otherwise hide placeholder, show canvas, update existing chart data + `chart.update("none")` or create new instance if none exists
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

- [x] 10. Implement error handling and App bootstrap
  - [x] 10.1 Write storage error and data warning display functions in `js/app.js`
    - `showStorageBanner(message)`: creates `<div role="alert" id="storage-banner">` with the error message, inserts it before `<main>`, applies prominent warning styling; banner is non-dismissable
    - `showDataWarning()`: creates a dismissable warning element and inserts it into the page indicating some data could not be restored
    - _Requirements: 5.4, 5.5_

  - [x] 10.2 Write the `App.init()` bootstrap function in `js/app.js`
    - Initialize modules in order: register `Storage.onError` → `showStorageBanner`; call `State.init()`; initialize `EventBus`; call `BalanceUI.init()`, `FormUI.init()`, `ChartUI.init()`, `ListUI.init()`; emit `"transactions:changed"` to trigger initial render of all four UI components
    - Call `App.init()` at the bottom of `app.js` (inside a `DOMContentLoaded` listener or after `defer` ensures DOM is ready)
    - _Requirements: 2.2, 2.3, 3.2, 4.3, 5.3, 5.4, 5.5_

- [x] 11. Write CSS styles
  - [x] 11.1 Implement layout and component styles in `css/styles.css`
    - Vertical single-column layout: Balance Display at top with `font-size: 2.5rem` (largest on page), then Input Form, then Pie Chart container, then Transaction List
    - Minimum `font-size: 14px` for all body text
    - `#transaction-list`: set `max-height` and `overflow-y: auto` so the list is scrollable when it grows beyond its container
    - Balance Display pinned/visible at top without scrolling in any supported viewport
    - Color palette: use high-contrast colors meeting WCAG AA 4.5:1 ratio for all text/background pairs
    - Style `.field-group` wrappers, `.error-msg` spans (red, small), `.delete-btn` (minimal styling, cursor pointer), `.empty-state` (muted text), `#storage-banner` (prominent warning bar, sticky), category badges for Food/Transport/Fun using `CATEGORY_COLORS`
    - _Requirements: 6.2, 6.3, 2.5, 3.5_

- [ ] 12. Final checkpoint — Integration and wiring
  - Ensure all tests pass and all four UI components (Balance Display, Input Form, Pie Chart, Transaction List) are visible and interactive on page load, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at key integration boundaries
- Property tests use fast-check with a minimum of 100 iterations per property and must be tagged with their design property identifier
- Unit tests validate specific examples and edge cases for pure modules (`Validator`, `Storage`, `State`, `getCategoryTotals`)
- All JavaScript lives in a single `js/app.js` file using the module-pattern (plain object literals with `init` methods)
- Chart.js is loaded from CDN; no build step or npm install is required

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "3.1", "4.1"] },
    { "id": 1, "tasks": ["2.2", "2.3", "3.2", "3.3", "3.4", "4.2"] },
    { "id": 2, "tasks": ["4.3", "4.4", "6.1"] },
    { "id": 3, "tasks": ["6.2", "7.1", "8.1", "9.1"] },
    { "id": 4, "tasks": ["6.3", "6.4", "7.2", "8.2", "9.2", "10.1"] },
    { "id": 5, "tasks": ["10.2", "11.1"] },
    { "id": 6, "tasks": ["10.3"] }
  ]
}
```
