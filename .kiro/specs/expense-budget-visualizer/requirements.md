# Requirements Document
able list of all transactions, and renders a live pie chart showing spending distribution by category. All data is persisted in the browser's Local Storage, requiring no backend server or external accounts.

The app is built with HTML, CSS, and Vanilla JavaScript only, and is designed to work as a standalone web page or browser extension in modern browsers.

---

## Glossary

- **App**: The Expense & Budget Visualizer web application.
- **Transaction**: A single expense entry consisting of an Item Name, Amount, and Category.
- **Item_Name**: A non-empty text label describing the expense (e.g., "Lunch", "Bus ticket"), maximum 100 characters.
- **Amount**: A positive numeric value between 0.01 and 999,999,999.99 (at most two decimal places) representing the cost of a transaction.
- **Category**: One of three fixed values — `Food`, `Transport`, or `Fun` — used to classify a transaction.
- **Transaction_List**: The scrollable UI component that displays all stored transactions in reverse-chronological order (most recently added first).
- **Balance_Display**: The UI element at the top of the page that shows the current total of all transaction amounts, formatted to two decimal places.
- **Pie_Chart**: The visual chart component that shows the proportion of spending per Category using Chart.js or an equivalent library.
- **Local_Storage**: The browser's `localStorage` API used to persist transaction data client-side.
- **Input_Form**: The HTML form used to capture Item_Name, Amount, and Category from the user.
- **Validator**: The client-side logic that checks Input_Form fields before a transaction is saved.

---

## Requirements

### Requirement 1: Transaction Input

**User Story:** As a user, I want to enter expense details through a form, so that I can record my spending quickly without any account setup.

#### Acceptance Criteria

1. THE Input_Form SHALL contain a text field for Item_Name, a numeric field for Amount, and a dropdown selector for Category.
2. THE Input_Form SHALL present Category as a selection with exactly the options: `Food`, `Transport`, and `Fun`.
3. THE Input_Form SHALL enforce a maximum length of 100 characters on the Item_Name field.
4. WHEN the user submits the Input_Form with an empty Item_Name field, THE Validator SHALL display an inline error message on the Item_Name field and SHALL NOT save the transaction.
5. WHEN the user submits the Input_Form with an Amount that is non-numeric, zero, negative, greater than 999,999,999.99, or has more than two decimal places, THE Validator SHALL display an inline error message on the Amount field and SHALL NOT save the transaction.
6. WHEN the user submits the Input_Form without selecting a Category, THE Validator SHALL display an inline error message on the Category field and SHALL NOT save the transaction.
7. WHEN all fields pass validation, THE App SHALL assign a unique identifier to the transaction, save the transaction (Item_Name, Amount, Category, and unique identifier) to Local_Storage, and add it to the Transaction_List.
8. WHEN a transaction is successfully saved, THE Input_Form SHALL reset the Item_Name and Amount fields to empty and the Category selector to its unselected state.

---

### Requirement 2: Transaction List

**User Story:** As a user, I want to see all my recorded transactions in a list, so that I can review my spending history at a glance.

#### Acceptance Criteria

1. THE Transaction_List SHALL display all stored transactions in reverse-chronological order (most recently added first), each showing its Item_Name, Amount formatted to two decimal places, and Category.
2. WHEN the App loads and Local_Storage contains no transactions, THE Transaction_List SHALL display an empty-state message (e.g., "No transactions yet").
3. WHEN the App loads and Local_Storage contains one or more transactions, THE Transaction_List SHALL render all stored transactions in reverse-chronological order without requiring user interaction.
4. WHEN a new transaction is added, THE Transaction_List SHALL prepend the new entry at the top of the list without requiring a page reload.
5. WHILE the Transaction_List height exceeds its visible container height, THE Transaction_List SHALL be scrollable so that all entries remain accessible.
6. WHEN the user activates the delete control for a transaction, THE App SHALL remove that transaction from Local_Storage and from the Transaction_List immediately.

---

### Requirement 3: Total Balance Display

**User Story:** As a user, I want to see my total spending at a glance, so that I always know how much I have spent in total.

#### Acceptance Criteria

1. THE Balance_Display SHALL show the sum of the Amount values of all transactions in Local_Storage, formatted to two decimal places with a currency symbol.
2. WHEN the App loads, THE Balance_Display SHALL compute and render the total from all stored transactions before any user interaction.
3. WHEN a transaction is added, THE Balance_Display SHALL update to reflect the new total within 100 milliseconds of the transaction being saved.
4. WHEN a transaction is deleted, THE Balance_Display SHALL update to reflect the revised total within 100 milliseconds of the deletion.
5. THE Balance_Display SHALL be positioned at the top of the page and remain visible without scrolling on any supported browser viewport.
6. WHEN Local_Storage contains no transactions, THE Balance_Display SHALL show a total of 0.00.

---

### Requirement 4: Spending Distribution Chart

**User Story:** As a user, I want to see a pie chart of my spending by category, so that I can understand where my money is going visually.

#### Acceptance Criteria

1. THE Pie_Chart SHALL render one segment per Category whose net sum of transaction Amounts is greater than zero.
2. THE Pie_Chart SHALL derive each segment's value from the sum of all transaction Amounts for that Category.
3. WHEN the App loads, THE Pie_Chart SHALL render based on all transactions stored in Local_Storage before any user interaction.
4. WHEN a transaction is added or deleted, THE Pie_Chart SHALL update automatically to reflect the current spending distribution without a page reload.
5. IF no transactions exist or all Category net sums are zero or less, THEN THE Pie_Chart SHALL display a placeholder message (e.g., "No spending data yet") in place of the chart.
6. THE Pie_Chart SHALL display each segment's Category name and its percentage share of total spending as a visible label or legend entry.
7. Categories with a net transaction Amount sum of zero or less SHALL be excluded from the Pie_Chart.

---

### Requirement 5: Data Persistence

**User Story:** As a user, I want my transactions to be saved between sessions, so that I do not lose my expense history when I close or refresh the browser tab.

#### Acceptance Criteria

1. WHEN a transaction is saved, THE App SHALL write the transaction's Item_Name, Amount, Category, and unique identifier to Local_Storage as a serialized JSON array.
2. WHEN a transaction is deleted, THE App SHALL remove that transaction's entry from the JSON array in Local_Storage.
3. WHEN the App loads, THE App SHALL read all transactions from Local_Storage and restore the Transaction_List, Balance_Display, and Pie_Chart in the same reverse-chronological order they were originally saved.
4. IF Local_Storage is unavailable or throws an error during a read or write operation, THEN THE App SHALL display a non-dismissable warning banner informing the user that data cannot be persisted, and the warning SHALL remain visible for the duration of the session.
5. IF Local_Storage contains malformed or partial transaction data on load, THEN THE App SHALL skip the malformed entries, load all valid entries, and display a warning message indicating that some data could not be restored.

---

### Requirement 6: Layout and Visual Design

**User Story:** As a user, I want a clean and readable interface, so that the app is easy to use without any learning curve.

#### Acceptance Criteria

1. THE App SHALL be structured using a single HTML file, a single CSS file inside a `css/` directory, and a single JavaScript file inside a `js/` directory.
2. THE App SHALL apply a clear vertical layout with the Balance_Display at the top (using the largest font size among all components), followed by the Input_Form, then the Pie_Chart, then the Transaction_List.
3. THE App SHALL use a minimum font size of 14px for all body text and maintain a color contrast ratio of at least 4.5:1 (WCAG AA) between text and its background throughout the interface.
4. WHEN viewed on a modern browser (Chrome, Firefox, Edge, Safari), THE App SHALL render without layout errors or broken styles.
5. WHEN loaded on a connection of 25 Mbps or faster, THE App SHALL complete its initial load such that all four UI components (Balance_Display, Input_Form, Pie_Chart, Transaction_List) are visible and interactive within 3 seconds.
