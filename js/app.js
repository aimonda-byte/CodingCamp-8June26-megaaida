// js/app.js — application logic

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_KEY = "expense_budget_transactions";
const VALID_CATEGORIES = ["Food", "Transport", "Fun"];
const AMOUNT_MIN = 0.01;
const AMOUNT_MAX = 999999999.99;

// ---------------------------------------------------------------------------
// isValidTransaction — standalone guard function
// ---------------------------------------------------------------------------

/**
 * Returns true if `obj` is a well-formed Transaction object.
 *
 * Checks:
 *  - id:       string (any non-empty string is acceptable)
 *  - name:     string, non-empty after trimming
 *  - amount:   finite number, 0.01 – 999,999,999.99, at most two decimal places
 *  - category: one of "Food" | "Transport" | "Fun"
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
function isValidTransaction(obj) {
  if (obj === null || typeof obj !== "object") return false;

  // id — must be a string (value itself is not further constrained here)
  if (typeof obj.id !== "string") return false;

  // name — string, non-empty after trim
  if (typeof obj.name !== "string" || obj.name.trim().length === 0) return false;

  // amount — finite number within range with at most two decimal places
  if (typeof obj.amount !== "number" || !isFinite(obj.amount)) return false;
  if (obj.amount < AMOUNT_MIN || obj.amount > AMOUNT_MAX) return false;
  // Two-decimal-place check: round to 2 dp and compare
  if (Math.round(obj.amount * 100) / 100 !== obj.amount) return false;

  // category — must be one of the three allowed values
  if (!VALID_CATEGORIES.includes(obj.category)) return false;

  return true;
}

// ---------------------------------------------------------------------------
// Storage module
// ---------------------------------------------------------------------------

/**
 * Handles all localStorage I/O.
 *
 * Public surface:
 *   Storage.load()          → { transactions: Transaction[], hadErrors: boolean }
 *   Storage.save(txList)    → void
 *   Storage.available       boolean — set to false when localStorage throws
 *   Storage.onError         function(message) — registered by App.init()
 */
const Storage = {
  /** Set to false if any localStorage operation throws. */
  available: true,

  /**
   * Callback invoked with a human-readable message whenever a storage error
   * occurs. App.init() overwrites this with a function that shows the banner.
   * @type {function(string): void}
   */
  onError: function (message) {
    // default no-op; replaced by App.init()
    void message;
  },

  /**
   * Reads and parses the transaction list from localStorage.
   *
   * - Returns all entries that pass isValidTransaction().
   * - Sets hadErrors to true if any entries were skipped (malformed data).
   * - On localStorage/parse error: sets available=false, calls onError(), and
   *   returns { transactions: [], hadErrors: false } — the error is surfaced via
   *   onError, not hadErrors (hadErrors is reserved for partial/malformed data).
   *
   * @returns {{ transactions: object[], hadErrors: boolean }}
   */
  load: function () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);

      // Nothing stored yet — treat as empty list, no errors
      if (raw === null) {
        return { transactions: [], hadErrors: false };
      }

      const parsed = JSON.parse(raw);

      // Top-level value must be an array
      if (!Array.isArray(parsed)) {
        return { transactions: [], hadErrors: true };
      }

      const valid = [];
      let hadErrors = false;

      for (const item of parsed) {
        if (isValidTransaction(item)) {
          valid.push(item);
        } else {
          hadErrors = true;
        }
      }

      return { transactions: valid, hadErrors };
    } catch (err) {
      this.available = false;
      if (typeof this.onError === "function") {
        this.onError("Could not read from storage: " + (err && err.message ? err.message : String(err)));
      }
      return { transactions: [], hadErrors: false };
    }
  },

  /**
   * Serialises `txList` to JSON and writes it to localStorage.
   *
   * @param {object[]} txList
   * @returns {void}
   */
  save: function (txList) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(txList));
    } catch (err) {
      this.available = false;
      if (typeof this.onError === "function") {
        this.onError("Could not write to storage: " + (err && err.message ? err.message : String(err)));
      }
    }
  },
};

// ---------------------------------------------------------------------------
// Validator module
// ---------------------------------------------------------------------------

/**
 * Pure validation functions for each input field.
 * Every method returns { valid: boolean, error: string }.
 * `error` is an empty string when valid.
 */
const Validator = {
  /**
   * Validates the Item Name field.
   *
   * Rules:
   *  - Must not be empty or whitespace-only
   *  - Must not exceed 100 characters
   *
   * @param {string} str
   * @returns {{ valid: boolean, error: string }}
   */
  validateItemName(str) {
    if (typeof str !== "string" || str.trim().length === 0) {
      return { valid: false, error: "Item name is required." };
    }
    if (str.trim().length > 100) {
      return { valid: false, error: "Item name must be 100 characters or fewer." };
    }
    return { valid: true, error: "" };
  },

  /**
   * Validates the Amount field.
   *
   * Rules:
   *  - Must be a numeric string (parseable as a finite number)
   *  - Must be greater than zero
   *  - Must not exceed 999,999,999.99
   *  - Must have at most two decimal places
   *
   * @param {string} str
   * @returns {{ valid: boolean, error: string }}
   */
  validateAmount(str) {
    // Must be a non-empty string that represents a number
    if (typeof str !== "string" || str.trim() === "") {
      return { valid: false, error: "Amount is required." };
    }

    const num = Number(str);

    // Non-numeric (NaN) or infinite values
    if (!isFinite(num) || isNaN(num)) {
      return { valid: false, error: "Amount must be a valid number." };
    }

    // Zero or negative
    if (num <= 0) {
      return { valid: false, error: "Amount must be greater than zero." };
    }

    // Exceeds maximum
    if (num > 999999999.99) {
      return { valid: false, error: "Amount must not exceed 999,999,999.99." };
    }

    // More than two decimal places:
    // Multiply by 100, round, and compare — if they differ the value had extra decimals.
    if (Math.round(num * 100) / 100 !== num) {
      return { valid: false, error: "Amount must have at most two decimal places." };
    }

    return { valid: true, error: "" };
  },

  /**
   * Validates the Category field.
   *
   * Rules:
   *  - Must be one of the allowed values: "Food", "Transport", "Fun"
   *
   * @param {string} str
   * @returns {{ valid: boolean, error: string }}
   */
  validateCategory(str) {
    if (!VALID_CATEGORIES.includes(str)) {
      return { valid: false, error: "Please select a category." };
    }
    return { valid: true, error: "" };
  },
};

// ---------------------------------------------------------------------------
// EventBus module
// ---------------------------------------------------------------------------

/**
 * Minimal publish/subscribe event bus.
 *
 * Supported events:
 *   "transactions:changed" — emitted after any add or delete operation
 *
 * Public surface:
 *   EventBus.on(event, callback)  → void  — registers a callback for the event
 *   EventBus.emit(event)          → void  — calls all callbacks for the event
 */
const EventBus = {
  /** @type {Object.<string, Array<function(): void>>} */
  _listeners: {},

  /**
   * Registers a callback for the given event name.
   * Multiple callbacks can be registered for the same event.
   *
   * @param {string} event
   * @param {function(): void} callback
   * @returns {void}
   */
  on: function (event, callback) {
    if (!this._listeners[event]) {
      this._listeners[event] = [];
    }
    this._listeners[event].push(callback);
  },

  /**
   * Calls all callbacks registered for the given event name.
   * Callbacks are invoked in registration order.
   * If no callbacks are registered for the event, this is a no-op.
   *
   * @param {string} event
   * @returns {void}
   */
  emit: function (event) {
    const callbacks = this._listeners[event];
    if (!callbacks) return;
    for (const cb of callbacks) {
      cb();
    }
  },
};

// ---------------------------------------------------------------------------
// generateId — unique ID helper
// ---------------------------------------------------------------------------

/**
 * Generates a unique string ID for a new transaction.
 *
 * Prefers `crypto.randomUUID()` (available in all modern browsers).
 * Falls back to a combination of `Date.now()` and `Math.random()` for
 * environments where the Web Crypto API is unavailable.
 *
 * @returns {string}
 */
function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback: timestamp in base-36 + random suffix
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ---------------------------------------------------------------------------
// State module
// ---------------------------------------------------------------------------

/**
 * In-memory mirror of the persisted transaction array.
 *
 * Public surface:
 *   State.init()                  → void   — loads from Storage; shows warning if hadErrors
 *   State.getAll()                → Transaction[]  — returns a shallow copy of the array
 *   State.addTransaction(tx)      → void   — appends tx, persists, emits change event
 *   State.deleteTransaction(id)   → void   — removes by id, persists, emits change event
 */
const State = {
  /** @type {object[]} */
  _transactions: [],

  /**
   * Initialises the in-memory store by loading from localStorage.
   *
   * If `Storage.load()` reports `hadErrors: true`, calls `showDataWarning()`
   * to surface a dismissable warning to the user.
   *
   * @returns {void}
   */
  init: function () {
    const { transactions, hadErrors } = Storage.load();
    this._transactions = transactions;
    if (hadErrors) {
      // showDataWarning() is defined later during App bootstrap
      if (typeof showDataWarning === "function") {
        showDataWarning();
      }
    }
  },

  /**
   * Returns a shallow copy of the current in-memory transactions array.
   * Callers receive their own array reference; mutations do not affect State.
   *
   * @returns {object[]}
   */
  getAll: function () {
    return this._transactions.slice();
  },

  /**
   * Appends a new transaction to the in-memory array, persists it to
   * localStorage (if available), and notifies all subscribers.
   *
   * @param {object} tx — a valid Transaction object (id should already be set)
   * @returns {void}
   */
  addTransaction: function (tx) {
    this._transactions.push(tx);
    if (Storage.available) {
      Storage.save(this._transactions);
    }
    EventBus.emit("transactions:changed");
  },

  /**
   * Removes the transaction with the given `id` from the in-memory array,
   * persists the updated list to localStorage (if available), and notifies
   * all subscribers.
   *
   * If no transaction with the given `id` exists, the call is a no-op except
   * that it still emits the change event so the UI stays consistent.
   *
   * @param {string} id
   * @returns {void}
   */
  deleteTransaction: function (id) {
    this._transactions = this._transactions.filter(function (tx) {
      return tx.id !== id;
    });
    if (Storage.available) {
      Storage.save(this._transactions);
    }
    EventBus.emit("transactions:changed");
  },
};

// ---------------------------------------------------------------------------
// getCategoryTotals — helper function
// ---------------------------------------------------------------------------

/**
 * Reduces a transactions array into an object keyed by category, summing
 * the amounts for each. All three valid categories ("Food", "Transport",
 * "Fun") are always present in the result, defaulting to 0.
 *
 * @param {object[]} transactions — array of Transaction objects
 * @returns {{ Food: number, Transport: number, Fun: number }}
 */
function getCategoryTotals(transactions) {
  // Seed the accumulator with all three categories at 0 so they are always
  // present in the result, even when no transactions exist for a category.
  const initial = { Food: 0, Transport: 0, Fun: 0 };

  return transactions.reduce(function (acc, tx) {
    acc[tx.category] = (acc[tx.category] ?? 0) + tx.amount;
    return acc;
  }, initial);
}

// ---------------------------------------------------------------------------
// CATEGORY_COLORS — chart colour map
// ---------------------------------------------------------------------------

const CATEGORY_COLORS = {
  Food:      "#FF6384",
  Transport: "#36A2EB",
  Fun:       "#FFCE56",
};

// ---------------------------------------------------------------------------
// createChart — Chart.js factory helper
// ---------------------------------------------------------------------------

/**
 * Creates and returns a new Chart.js pie chart instance.
 *
 * @param {HTMLCanvasElement} canvas   — the <canvas> element to draw into
 * @param {string[]}          labels   — category names (filtered to those with data)
 * @param {number[]}          data     — parallel array of percentage values
 * @returns {Chart}
 */
function createChart(canvas, labels, data) {
  return new Chart(canvas, {
    type: "pie",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: labels.map(function (l) { return CATEGORY_COLORS[l]; }),
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom" },
        tooltip: {
          callbacks: {
            label: function (ctx) {
              return ctx.label + ": " + ctx.parsed.toFixed(1) + "%";
            },
          },
        },
      },
    },
  });
}

// ---------------------------------------------------------------------------
// BalanceUI module
// ---------------------------------------------------------------------------

/**
 * Manages the Balance Display element (#balance-display).
 *
 * Public surface:
 *   BalanceUI.init()    → void  — caches the DOM element; registers listener
 *   BalanceUI.render()  → void  — reads State, computes total, updates DOM
 */
const BalanceUI = {
  /** @type {HTMLElement|null} */
  _element: null,

  /**
   * Stores a reference to the #balance-display element and registers
   * BalanceUI.render as a listener for the "transactions:changed" event.
   *
   * @returns {void}
   */
  init: function () {
    this._element = document.getElementById("balance-display");
    EventBus.on("transactions:changed", BalanceUI.render.bind(BalanceUI));
  },

  /**
   * Computes the sum of all transaction amounts from State, formats it to
   * two decimal places, and sets the element's text content.
   *
   * Output format: "Total Spent: $<amount>"
   *
   * @returns {void}
   */
  render: function () {
    if (!this._element) return;

    const transactions = State.getAll();
    const total = transactions.reduce(function (sum, tx) {
      return sum + tx.amount;
    }, 0);

    this._element.textContent = "Total Spent: $" + total.toFixed(2);
  },
};

// ---------------------------------------------------------------------------
// FormUI module
// ---------------------------------------------------------------------------

/**
 * Manages the Transaction Input Form (#transaction-form).
 *
 * Public surface:
 *   FormUI.init()           → void  — caches DOM refs, binds event listeners
 *   FormUI._handleSubmit()  → void  — validates, builds transaction, saves it
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8
 */
const FormUI = {
  /** @type {HTMLFormElement|null} */
  _form: null,
  /** @type {HTMLInputElement|null} */
  _itemNameInput: null,
  /** @type {HTMLInputElement|null} */
  _amountInput: null,
  /** @type {HTMLSelectElement|null} */
  _categorySelect: null,
  /** @type {HTMLElement|null} */
  _itemNameError: null,
  /** @type {HTMLElement|null} */
  _amountError: null,
  /** @type {HTMLElement|null} */
  _categoryError: null,

  /**
   * Caches references to all form fields and error spans, then binds:
   *   - "submit" on the form → FormUI._handleSubmit
   *   - "input"  on each field → clears that field's error and aria-invalid
   *
   * @returns {void}
   */
  init: function () {
    this._form           = document.getElementById("transaction-form");
    this._itemNameInput  = document.getElementById("item-name");
    this._amountInput    = document.getElementById("amount");
    this._categorySelect = document.getElementById("category");

    this._itemNameError  = document.getElementById("item-name-error");
    this._amountError    = document.getElementById("amount-error");
    this._categoryError  = document.getElementById("category-error");

    // Submit handler
    this._form.addEventListener("submit", this._handleSubmit.bind(this));

    // Clear errors on input / change so the user gets immediate feedback
    this._itemNameInput.addEventListener("input", function () {
      this._itemNameError.textContent = "";
      this._itemNameInput.removeAttribute("aria-invalid");
    }.bind(this));

    this._amountInput.addEventListener("input", function () {
      this._amountError.textContent = "";
      this._amountInput.removeAttribute("aria-invalid");
    }.bind(this));

    this._categorySelect.addEventListener("input", function () {
      this._categoryError.textContent = "";
      this._categorySelect.removeAttribute("aria-invalid");
    }.bind(this));
  },

  /**
   * Handles form submission:
   *   1. Prevents default browser submission.
   *   2. Runs all three validators.
   *   3. If any fail: marks the field aria-invalid and shows the error message.
   *   4. If all pass: builds a Transaction, saves it via State, resets the form.
   *
   * @param {Event} event
   * @returns {void}
   */
  _handleSubmit: function (event) {
    event.preventDefault();

    const nameResult     = Validator.validateItemName(this._itemNameInput.value);
    const amountResult   = Validator.validateAmount(this._amountInput.value);
    const categoryResult = Validator.validateCategory(this._categorySelect.value);

    let hasErrors = false;

    if (!nameResult.valid) {
      this._itemNameInput.setAttribute("aria-invalid", "true");
      this._itemNameError.textContent = nameResult.error;
      hasErrors = true;
    }

    if (!amountResult.valid) {
      this._amountInput.setAttribute("aria-invalid", "true");
      this._amountError.textContent = amountResult.error;
      hasErrors = true;
    }

    if (!categoryResult.valid) {
      this._categorySelect.setAttribute("aria-invalid", "true");
      this._categoryError.textContent = categoryResult.error;
      hasErrors = true;
    }

    if (hasErrors) {
      return; // Do NOT save the transaction
    }

    // All fields are valid — build and persist the transaction
    const tx = {
      id:       generateId(),
      name:     this._itemNameInput.value.trim(),
      amount:   parseFloat(this._amountInput.value),
      category: this._categorySelect.value,
    };

    State.addTransaction(tx);

    // Reset the form and ensure the select returns to its unselected state
    this._form.reset();
    this._categorySelect.value = "";
  },
};

// ---------------------------------------------------------------------------
// ListUI module
// ---------------------------------------------------------------------------

/**
 * Manages the Transaction List element (#transaction-list).
 *
 * Public surface:
 *   ListUI.init()    → void  — caches the DOM element; registers listener; attaches delegated click
 *   ListUI.render()  → void  — clears and re-renders the full list from State
 *
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6
 */
const ListUI = {
  /** @type {HTMLUListElement|null} */
  _ul: null,

  /**
   * Stores a reference to the #transaction-list element, registers
   * ListUI.render as a listener for the "transactions:changed" event,
   * and attaches a single delegated click listener for delete buttons.
   *
   * @returns {void}
   */
  init: function () {
    this._ul = document.getElementById("transaction-list");

    // Re-render whenever the transaction data changes
    EventBus.on("transactions:changed", ListUI.render.bind(ListUI));

    // Delegated click: handle delete button presses anywhere in the list
    this._ul.addEventListener("click", function (event) {
      const btn = event.target.closest(".delete-btn");
      if (!btn) return; // click was not on a delete button

      const li = btn.closest("li");
      if (!li) return;

      const id = li.dataset.id;
      if (id) {
        State.deleteTransaction(id);
      }
    });
  },

  /**
   * Clears the list and re-renders it from scratch using the current
   * State. Transactions are displayed in reverse-chronological order
   * (newest first). Renders an empty-state message when there are none.
   *
   * Each list item contains:
   *   - Transaction name
   *   - Amount formatted to two decimal places
   *   - Category badge
   *   - A delete button with aria-label
   *
   * @returns {void}
   */
  render: function () {
    if (!this._ul) return;

    // Clear existing content
    this._ul.innerHTML = "";

    const transactions = State.getAll();

    // Reverse a copy so newest entries appear first (do not mutate State's array)
    const reversed = transactions.slice().reverse();

    if (reversed.length === 0) {
      const emptyItem = document.createElement("li");
      emptyItem.className = "empty-state";
      emptyItem.textContent = "No transactions yet";
      this._ul.appendChild(emptyItem);
      return;
    }

    for (const tx of reversed) {
      const li = document.createElement("li");
      li.dataset.id = tx.id;

      li.innerHTML =
        '<span class="tx-name">' + escapeHtml(tx.name) + "</span>" +
        '<span class="tx-amount">$' + tx.amount.toFixed(2) + "</span>" +
        '<span class="tx-category badge" data-category="' + escapeHtml(tx.category) + '">' + escapeHtml(tx.category) + "</span>" +
        '<button class="delete-btn" aria-label="Delete transaction">&#x1F5D1;</button>';

      this._ul.appendChild(li);
    }
  },
};

/**
 * Escapes HTML special characters in a string to prevent XSS when
 * injecting user-supplied content via innerHTML.
 *
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------------
// showStorageBanner — non-dismissable storage error banner (Requirement 5.4)
// ---------------------------------------------------------------------------

/**
 * Creates a non-dismissable alert banner and inserts it before <main>.
 *
 * The banner uses role="alert" so screen readers announce it immediately.
 * It is given id="storage-banner" so it can be targeted by CSS and to
 * prevent duplicate banners if called more than once.
 *
 * @param {string} message — human-readable description of the storage error
 * @returns {void}
 */
function showStorageBanner(message) {
  // Avoid creating a second banner if one already exists
  if (document.getElementById("storage-banner")) return;

  const banner = document.createElement("div");
  banner.setAttribute("role", "alert");
  banner.id = "storage-banner";
  banner.textContent = "⚠ Storage unavailable: " + message + " Your data cannot be saved this session.";

  const main = document.querySelector("main");
  if (main && main.parentNode) {
    main.parentNode.insertBefore(banner, main);
  } else {
    // Fallback: prepend to body if <main> is not found
    document.body.insertBefore(banner, document.body.firstChild);
  }
}

// ---------------------------------------------------------------------------
// showDataWarning — dismissable partial-restore warning (Requirement 5.5)
// ---------------------------------------------------------------------------

/**
 * Creates a dismissable warning element and inserts it at the top of <main>
 * (or before <main> if <main> is not present).
 *
 * Called when Storage.load() returns { hadErrors: true }, indicating that
 * some entries in localStorage were malformed and had to be skipped.
 *
 * @returns {void}
 */
function showDataWarning() {
  // Avoid duplicate warnings
  if (document.getElementById("data-warning")) return;

  const warning = document.createElement("div");
  warning.id = "data-warning";
  warning.setAttribute("role", "status");

  const text = document.createElement("span");
  text.textContent = "⚠ Some previously saved data could not be restored due to corrupted entries. Valid transactions have been loaded.";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "data-warning-close";
  closeBtn.setAttribute("aria-label", "Dismiss warning");
  closeBtn.textContent = "✕";
  closeBtn.addEventListener("click", function () {
    warning.remove();
  });

  warning.appendChild(text);
  warning.appendChild(closeBtn);

  const main = document.querySelector("main");
  if (main) {
    main.insertBefore(warning, main.firstChild);
  } else {
    document.body.insertBefore(warning, document.body.firstChild);
  }
}

// ---------------------------------------------------------------------------
// ChartUI module
// ---------------------------------------------------------------------------

/**
 * Manages the spending pie chart using Chart.js.
 *
 * Public surface:
 *   ChartUI.init()    → void  — caches DOM refs; registers listener
 *   ChartUI.render()  → void  — recomputes category totals and updates chart
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7
 */
const ChartUI = {
  /** @type {HTMLElement|null} */
  _container: null,
  /** @type {HTMLCanvasElement|null} */
  _canvas: null,
  /** @type {HTMLParagraphElement|null} */
  _placeholder: null,
  /** @type {Chart|null} */
  _chart: null,

  /**
   * Stores references to the chart container, canvas, and placeholder
   * elements, then registers ChartUI.render as a listener for the
   * "transactions:changed" event.
   *
   * @returns {void}
   */
  init: function () {
    this._container   = document.getElementById("chart-container");
    this._canvas      = document.getElementById("spending-chart");
    this._placeholder = document.getElementById("chart-placeholder");

    EventBus.on("transactions:changed", ChartUI.render.bind(ChartUI));
  },

  /**
   * Recomputes category totals from State, filters to categories with
   * total > 0, then either:
   *   - Shows the placeholder and destroys the chart instance (when no
   *     categories have spending), or
   *   - Hides the placeholder, shows the canvas, and updates/creates the
   *     Chart.js pie chart.
   *
   * @returns {void}
   */
  render: function () {
    if (!this._canvas || !this._placeholder) return;

    const totals = getCategoryTotals(State.getAll());

    // Filter to only categories with spending > 0
    const activeCategories = Object.keys(totals).filter(function (cat) {
      return totals[cat] > 0;
    });

    if (activeCategories.length === 0) {
      // No spending data — destroy any existing chart and show placeholder
      if (this._chart) {
        this._chart.destroy();
        this._chart = null;
      }
      this._canvas.style.display = "none";
      this._placeholder.style.display = "";
      return;
    }

    // Compute total spending for percentage calculations
    const grandTotal = activeCategories.reduce(function (sum, cat) {
      return sum + totals[cat];
    }, 0);

    const labels = activeCategories;
    const data   = activeCategories.map(function (cat) {
      return (totals[cat] / grandTotal) * 100;
    });

    // Hide placeholder, show canvas
    this._placeholder.style.display = "none";
    this._canvas.style.display = "";

    if (this._chart) {
      // Update existing chart in-place (no animation for snappy feel)
      this._chart.data.labels                    = labels;
      this._chart.data.datasets[0].data          = data;
      this._chart.data.datasets[0].backgroundColor = labels.map(function (l) {
        return CATEGORY_COLORS[l];
      });
      this._chart.update("none");
    } else {
      // Create a fresh chart instance
      this._chart = createChart(this._canvas, labels, data);
    }
  },
};

// ---------------------------------------------------------------------------
// App module — bootstraps all modules in order (Requirements 2.2, 2.3, 3.2,
// 4.3, 5.3, 5.4, 5.5)
// ---------------------------------------------------------------------------

/**
 * Top-level application bootstrap.
 *
 * Initialisation order:
 *   1. Register Storage.onError → showStorageBanner (so any load-time error
 *      is surfaced before anything reads from storage).
 *   2. State.init() — loads transactions from localStorage; calls
 *      showDataWarning() internally if hadErrors is true.
 *   3. BalanceUI.init(), FormUI.init(), ChartUI.init(), ListUI.init() —
 *      each module caches its DOM references and subscribes to EventBus.
 *   4. EventBus.emit("transactions:changed") — triggers the initial render of
 *      all four UI components so the page reflects persisted data on load.
 */
const App = {
  init() {
    Storage.onError = showStorageBanner;
    State.init();
    BalanceUI.init();
    FormUI.init();
    ChartUI.init();
    ListUI.init();
    EventBus.emit("transactions:changed");
  }
};

document.addEventListener("DOMContentLoaded", App.init.bind(App));
