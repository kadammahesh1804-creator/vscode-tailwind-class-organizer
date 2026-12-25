# Tailwind Class Organizer (Free VS Code Extension)

A **100% free, zero-dependency** VS Code extension that sorts and deduplicates Tailwind CSS classes inside HTML, JSX, TSX, Vue, and Svelte files — instant even on 4GB RAM PCs.

## Features

- **Canonical Sort & Deduplicate (`Ctrl+Alt+T` / `Cmd+Alt+T`):** Groups classes logically:
  `Layout → Flex/Grid → Spacing → Sizing → Typography → Colors → Borders → Effects → Motion → Dark Mode → Responsive (sm–2xl) → States (hover/focus/etc.)`.
- **Remove Duplicates Only:** Clean repeated utilities without changing your custom order.
- **Usage Analyzer:** Opens a report in the Output panel showing total class attributes, unique utilities, and top repeated classes.
- **Live Status Bar Counter:** Displays Tailwind token counts for the active file (click it to sort).
- **Optional Format on Save:** Disabled by default; enable via `"tailwindOrganizer.sortOnSave": true`.
- **Zero bloat:** Pure Vanilla JavaScript, zero `node_modules`, zero build step.

## Run Locally (Zero Install)

1. Open this folder in **VS Code**.
2. Press **`F5`** to launch the Extension Development Host.
3. Open any HTML or JSX file and press **`Ctrl+Alt+T`** (`Cmd+Alt+T` on macOS) or click the `TW:` status bar item.

## Commands

| Command | Description |
| --- | --- |
| `Tailwind Organizer: Sort & Deduplicate Classes in File` | Sort & deduplicate all `class`/`className` attributes |
| `Tailwind Organizer: Remove Duplicate Classes Only` | Strip duplicate utilities without reordering |
| `Tailwind Organizer: Analyze Class Usage` | Print class usage stats to the Output panel |

## License

MIT — Built by [Mahesh Kadam](https://github.com/kadammahesh1804-creator).
