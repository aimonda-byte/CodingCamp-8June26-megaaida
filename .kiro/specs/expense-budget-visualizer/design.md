# Design Document: Expense & Budget Visualizer

## Overview

The Expense & Budget Visualizer is a fully client-side single-page application built with plain HTML, CSS, and Vanilla JavaScript. It requires no server, no build step, and no frameworks. All state is derived from `localStorage`, which acts as the single source of truth. The UI is composed of four coordinated components — Balance Display, Input Form, Pie Chart, and Transaction List — that stay in sync through a simple publish/subscribe event model driven by state mutations.

### Key Design Decisions

- **No framework, no build tools**: Direct DOM manipulation keeps the dependency surface to zero. Chart.js is loaded via a CDN `<script>` tag in `index.html`.
- **localStorage as single source of truth**: All UI is derived from a single serialized JSON array. There is no in-memory state that diverges from storage (except during the brief synchronous write cycle).
- **Event-driven UI refresh**: A lightweight custom event bus (`AppEvents`) decouples data mutations from UI updates. Any module that mutates storage fires a named event; all UI components listen and re-render.
- **Fail-safe degradation**: localStorage errors are caught at a top-level boundary and surfaced as a persistent banner without crashing the app.

---

## Architecture

```mermaid
flowchart TD
    subgraph Browser
        HTML[index.html]
        CSS[css/styles.css]
        JS[js/app.js]
        LS[(localStorage)]
        ChartJS[Chart.js CDN]
    end

    HTML -->|loads| CSS
    HTML -->|loads| ChartJS
    HTML -->|loads| JS
    JS -->|read/write| LS
    JS -->|render chart| ChartJS
```

### Module Architecture

```mermaid
flowchart LR
    subgraph js/app.js
        Storage[Storage Module]
        Validator[Validator Module]
        State[State Module]
        EventBus[Event Bus]
        BalanceUI[Balance UI]
        FormUI[Form UI]
        ChartUI[Chart UI]
        ListUI[List UI]
    end

    FormUI -->|validate| Validator
    FormUI -->|submit| State
    State -->|read/write| Storage
    State -->|emit| EventBus
    EventBus -->|on change| BalanceUI
    EventBus -->|on change| ChartUI
    EventBus -->|on change| ListUI
    Storage -->|read on boot| State
```

### Event Flow

```mermaid
sequenceDiagram
    participant User
    participant FormUI
    participant Validator
    participant State
    participant Storage
    participant EventBus
    participant BalanceUI
    participant ChartUI
    participant ListUI

    User->>FormUI: submits form
    FormUI->>Validator: validate(fields)
    alt invalid
        Validator-->>FormUI: show inline errors
    else valid
        FormUI->>State: addTransaction(tx)
        State->>Storage: persist(transactions)
        State->>EventBus: emit("transactions:changed")
        EventBus->>BalanceUI: re-render balance
        EventBus->>ChartUI: re-render chart
        EventBus->>ListUI: re-render list
        FormUI->>FormUI: reset fields
    end
```

---

## Components and Interfaces

### File Structure

```
index.html
css/
  styles.css
js/
  app.js
```

All JavaScript lives in a single `js/app.js` file, organised into immediately-invoked module-pattern objects (plain object literals with init methods) to avoid polluting the global scope.

### Module Responsibilities

| Module | Responsibility |
|---|---|
| `Storage` | Read, write, and validate the `localStorage` JSON array. Owns all `try/catch` around storage I/O. |
| `Validator` | Pure validation functions for each field; returns `{ valid: boolean, error: string }`. |
| `State` | In-memory mirror of the persisted array. Exposes `addTransaction`, `deleteTransaction`, `getAll`. Calls `Storage` then `EventBus`. |
| `EventBus` | Minimal pub/sub: `on(event, cb)` and `emit(event)`. Single event: `"transactions:changed"`. |
| `BalanceUI` | Reads `State.getAll()`, sums amounts, updates the DOM element. |
| `FormUI` | Manages form submit, delegates to `Validator`, calls `State.addTransaction`, resets fields. |
| `ChartUI` | Holds the Chart.js instance. On change, aggregates amounts per category and calls `chart.data = …; chart.update()`. |
| `ListUI` | Renders the full transaction list from scratch on each change. Attaches delete button listeners via event delegation. |
| `App` (init) | Bootstraps all modules in order: Storage → State → EventBus → UI modules → emit initial render. |

### Public Interface Signatures (JSDoc-style)

```js
// Storage
Storage.load()           → Transaction[]   // may throw StorageError
Storage.save(txList)     → void            // may throw StorageError

// Validator
Validator.validateItemName(str)  → { valid: boolean, error: string }
Validator.validateAmount(str)    → { valid: boolean, error: string }
Validator.validateCategory(str)  → { valid: boolean, error: string }

// State
State.init()                      → void   // loads from Storage
State.getAll()                    → Transaction[]
State.addTransaction(tx)          → void
State.deleteTransaction(id)       → void

// EventBus
EventBus.on(event, callback)      → void
EventBus.emit(event)              → void
```

---

## Data Models

### Transaction Object

```js
{
  id:       string,   // crypto.randomUUID() or Date.now() + Math.random() fallback
  name:     string,   // 1–100 characters, trimmed
  amount:   number,   // float, 0.01 – 999999999.99, stored as JS number
  category: string    // "Food" | "Transport" | "Fun"
}
```

### localStorage Schema

- **Key**: `"expense_budget_transactions"`
- **Value**: JSON-serialised `Transaction[]`

```json
[
  { "id": "uuid-1", "name": "Lunch", "amount": 12.50, "category": "Food" },
  { "id": "uuid-2", "name": "Bus ticket", "amount": 2.00, "category": "Transport" }
]
```

The array is stored in insertion order (oldest first). The UI renders it in reverse (newest first) by reversing a copy at read time — the storage order is never changed.

### Category Totals (derived, not stored)

```js
// Computed on demand from State.getAll()
function getCategoryTotals(transactions) {
  return transactions.reduce((acc, tx) => {
    acc[tx.category] = (acc[tx.category] ?? 0) + tx.amount;
    return acc;
  }, {});
}
// e.g. { Food: 45.50, Transport: 12.00, Fun: 0 }
```

---

## UI Layout / Component Design

```
┌─────────────────────────────────────────────┐
│  💰 Total Spent: $124.50   ← Balance Display │
│  (largest font, always visible)              │
├─────────────────────────────────────────────┤
│  [ Item Name     ] [ Amount ] [ Category ▼] │
│                                  [ Add ]    │
│  Inline error messages per field            │  ← Input Form
├─────────────────────────────────────────────┤
│                                             │
│         [  PIE CHART  ]                     │  ← Chart (Chart.js canvas)
│   ● Food 60%  ● Transport 30%  ● Fun 10%   │
│                                             │
├─────────────────────────────────────────────┤
│  ┌────────────────────────────────────────┐ │
│  │ Lunch            $12.50   Food   [🗑] │ │
│  │ Bus ticket        $2.00  Transport [🗑]│ │  ← Transaction List (scrollable)
│  │  ... (scrollable)                      │ │
│  └────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

### Balance Display

- `<div id="balance-display">` at the top of `<main>`
- Font size: `2.5rem` (largest on the page)
- Text: `Total Spent: $<amount>` — amount always formatted with `toFixed(2)`
- Updated by `BalanceUI.render()` which sets `element.textContent`

### Input Form

- `<form id="transaction-form">`
- Fields: `<input type="text" id="item-name" maxlength="100">`, `<input type="number" id="amount" step="0.01" min="0.01">`, `<select id="category">` with `<option value="">Select…</option>` then Food/Transport/Fun
- Each field is wrapped in a `<div class="field-group">` that contains a `<span class="error-msg">` for inline errors
- Errors are set by toggling `aria-invalid="true"` on the input and populating the `<span>` text
- On reset: `form.reset()` plus explicit setting of `category.value = ""`

### Pie Chart

- `<div id="chart-container">` wrapping either a `<canvas id="spending-chart">` or `<p id="chart-placeholder">No spending data yet</p>`
- `ChartUI` keeps a reference to the `Chart` instance; on data change it calls `chart.data.datasets[0].data = newValues; chart.data.labels = newLabels; chart.update("none")` for a no-animation quick refresh
- When all category totals are zero: destroy the chart instance (if any), hide canvas, show placeholder `<p>`
- When totals become non-zero again: hide placeholder, show canvas, (re)create chart

### Transaction List

- `<ul id="transaction-list">` with `max-height` and `overflow-y: auto` in CSS
- Each item: `<li data-id="<uuid>">` containing name, formatted amount, category badge, and a `<button class="delete-btn" aria-label="Delete transaction">🗑</button>`
- Event delegation: single `"click"` listener on `<ul>` checks `event.target.closest(".delete-btn")`, reads `li.dataset.id`, calls `State.deleteTransaction(id)`
- Empty state: if `transactions.length === 0`, renders `<li class="empty-state">No transactions yet</li>`

---

## Chart.js Integration

### Loading

Chart.js is loaded from CDN in `index.html` before `app.js`:

```html
<script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"></script>
<script src="js/app.js" defer></script>
```

### Chart Configuration

```js
const CATEGORY_COLORS = {
  Food:      "#FF6384",
  Transport: "#36A2EB",
  Fun:       "#FFCE56",
};

function createChart(canvas, labels, data) {
  return new Chart(canvas, {
    type: "pie",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: labels.map(l => CATEGORY_COLORS[l]),
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom" },
        tooltip: {
          callbacks: {
            label: ctx => `${ctx.label}: ${ctx.parsed.toFixed(1)}%`
          }
        }
      }
    }
  });
}
```

### Update Strategy

On every `"transactions:changed"` event:

1. Compute category totals via `getCategoryTotals(State.getAll())`
2. Filter out categories with total `<= 0`
3. If filtered list is empty → show placeholder, destroy chart
4. Otherwise → update existing chart instance data and call `chart.update("none")`; create new instance only if none exists or was destroyed

---

## Error Handling

### localStorage Unavailability

- `Storage.load()` and `Storage.save()` are wrapped in `try/catch`
- On any error, `Storage` sets an internal `available = false` flag and fires `Storage.onError(message)`
- `App.init()` registers `Storage.onError` → calls `showStorageBanner(message)`
- `showStorageBanner` creates a `<div role="alert" id="storage-banner">` inserted before `<main>`, styled as a prominent warning bar
- The banner is never removed during the session (non-dismissable per requirement 5.4)
- All subsequent `State.addTransaction` / `State.deleteTransaction` calls still update in-memory state (so the UI works for the session) but skip the `Storage.save()` call

### Malformed localStorage Data

- `Storage.load()` attempts `JSON.parse(raw)` and validates that the result is an array
- Each element is validated with a `isValidTransaction(obj)` guard function checking required fields and types
- Invalid entries are skipped; valid entries are returned
- If any were skipped, `Storage.load()` returns `{ transactions: valid[], hadErrors: true }`
- `App.init()` checks `hadErrors` and calls `showDataWarning()` to display a dismissable warning message

### Validation Error Display

- Errors appear inline, immediately below each field
- `aria-invalid="true"` is set on the invalid field for screen-reader accessibility
- `aria-describedby` on each input points to its error `<span>` id
- Errors are cleared on the next `"input"` event on the respective field

### ID Generation

```js
function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for older browsers
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Whitespace and empty item names are rejected

*For any* string composed entirely of whitespace characters (or the empty string), submitting it as an `Item_Name` SHALL be rejected by the Validator, and the transaction list SHALL remain unchanged.

**Validates: Requirements 1.4**

---

### Property 2: Invalid amount values are rejected

*For any* amount value that is non-numeric, zero, negative, greater than 999,999,999.99, or has more than two decimal places, the Validator SHALL reject it and the transaction list SHALL remain unchanged.

**Validates: Requirements 1.5**

---

### Property 3: Serialization round-trip preserves all transaction data

*For any* array of valid `Transaction` objects, serializing to JSON and deserializing SHALL produce an equivalent array — every field (`id`, `name`, `amount`, `category`) preserved with no loss or mutation.

**Validates: Requirements 5.1, 5.3**

---

### Property 4: Balance equals sum of all transaction amounts

*For any* set of transactions stored in localStorage, the value displayed in `Balance_Display` SHALL equal the arithmetic sum of all `amount` fields, formatted to two decimal places.

**Validates: Requirements 3.1, 3.3, 3.4**

---

### Property 5: Category totals are correctly derived

*For any* set of transactions, the sum assigned to each category in the pie chart SHALL equal the sum of `amount` values for all transactions belonging to that category, and categories with a total of zero SHALL be excluded.

**Validates: Requirements 4.2, 4.7**

---

### Property 6: Deletion removes exactly the targeted transaction

*For any* transaction list and any transaction `id` in that list, deleting by that `id` SHALL produce a list of length `n-1` that contains all original transactions except the one with the matching `id`.

**Validates: Requirements 2.6, 5.2**

---

### Property 7: Adding a valid transaction increases the list length by exactly one

*For any* existing transaction list and any valid `Transaction` input, calling `addTransaction` SHALL produce a list of length `n+1` where the new entry is the most recently added element.

**Validates: Requirements 1.7, 2.4**

---

## Testing Strategy

### Dual Testing Approach

The application's pure logic modules (`Validator`, `Storage`, `State`, `getCategoryTotals`) are well-suited to automated testing. UI rendering modules depend on the DOM and Chart.js, making them appropriate for example-based and integration tests.

### Property-Based Tests

Use **fast-check** (JavaScript property-based testing library) with a minimum of **100 iterations** per property.

Each test is tagged with its design property:

| Tag | Property |
|---|---|
| `Feature: expense-budget-visualizer, Property 1: whitespace rejection` | Validator rejects whitespace names |
| `Feature: expense-budget-visualizer, Property 2: invalid amount rejection` | Validator rejects bad amounts |
| `Feature: expense-budget-visualizer, Property 3: serialization round-trip` | JSON encode/decode identity |
| `Feature: expense-budget-visualizer, Property 4: balance equals sum` | Balance computation correctness |
| `Feature: expense-budget-visualizer, Property 5: category totals` | Category aggregation correctness |
| `Feature: expense-budget-visualizer, Property 6: deletion removes one` | State delete invariant |
| `Feature: expense-budget-visualizer, Property 7: addition grows list by one` | State add invariant |

### Unit / Example-Based Tests

- `Validator.validateItemName` with exactly empty string, max-length boundary (100 chars), 101 chars
- `Validator.validateAmount` with `0`, `0.001` (3 decimals), `1000000000` (over max), `"abc"`
- `Storage.load()` with malformed JSON → returns `{ transactions: [], hadErrors: true }`
- `Storage.load()` with partial data (one valid, one invalid entry) → returns valid entry only
- `App` renders empty-state message when localStorage is empty on load
- `App` renders placeholder in chart container when no transactions exist

### Integration Tests (Manual / Browser)

- Add 3 transactions across all categories → verify balance, chart segments, and list
- Refresh page → verify all data restored correctly
- Delete a transaction → verify balance updates, chart redraws, list removes entry
- Fill `localStorage` to quota → verify storage-unavailable banner appears
- Load with corrupted localStorage entry → verify warning and partial restore

### Accessibility Checks

- All form inputs have `<label>` with matching `for`/`id`
- Error messages use `aria-live="polite"` regions
- Delete buttons have descriptive `aria-label` attributes
- Colour contrast passes WCAG AA (4.5:1 minimum) — verified with browser DevTools or axe
