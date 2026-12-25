'use strict';

const vscode = require('vscode');

const SUPPORTED_LANGS = new Set([
  'html',
  'javascript',
  'javascriptreact',
  'typescriptreact',
  'vue',
  'svelte'
]);

// Canonical Tailwind utility group order (0 = layout ... 10 = custom/unknown)
const GROUP_RULES = [
  { order: 0, re: /^(block|inline-block|inline|flex|inline-flex|grid|inline-grid|table|hidden|contents|flow-root|static|fixed|absolute|relative|sticky|inset-|top-|right-|bottom-|left-|z-|overflow-|float-|clear-)/ },
  { order: 1, re: /^(flex-|grid-cols-|grid-rows-|col-|row-|gap-|space-[xy]-|justify-|items-|content-|self-|place-|order-|auto-cols-|auto-rows-)/ },
  { order: 2, re: /^(p-|px-|py-|pt-|pr-|pb-|pl-|m-|mx-|my-|mt-|mr-|mb-|ml-|-m)/ },
  { order: 3, re: /^(w-|min-w-|max-w-|h-|min-h-|max-h-|size-|aspect-)/ },
  { order: 4, re: /^(font-|text-|leading-|tracking-|whitespace-|break-|truncate|uppercase|lowercase|capitalize|normal-case|italic|not-italic|underline|no-underline|line-through|tabular-nums|antialiased|subpixel-antialiased)/ },
  { order: 5, re: /^(bg-|from-|via-|to-|fill-|stroke-|accent-|caret-)/ },
  { order: 6, re: /^(border|rounded|divide-|ring-|outline)/ },
  { order: 7, re: /^(shadow|opacity-|mix-blend-|blur|brightness-|contrast-|grayscale|backdrop-|filter)/ },
  { order: 8, re: /^(transition|duration-|ease-|delay-|animate-|transform|scale-|rotate-|translate-|skew-|origin-|cursor-|pointer-events-|select-|resize|scroll-|snap-)/ }
];

// Variant priority (base -> dark -> responsive -> interaction)
const RESPONSIVE_PREFIXES = ['sm', 'md', 'lg', 'xl', '2xl'];

function classifyToken(token) {
  const parts = token.split(':');
  const utility = parts[parts.length - 1];
  const variants = parts.slice(0, -1);

  let variantWeight = 0;
  if (variants.length > 0) {
    const first = variants[0];
    const respIdx = RESPONSIVE_PREFIXES.indexOf(first);
    if (first === 'dark') {
      variantWeight = 1;
    } else if (respIdx !== -1) {
      variantWeight = 2 + respIdx;
    } else {
      variantWeight = 10;
    }
  }

  let groupOrder = 9;
  for (const rule of GROUP_RULES) {
    if (rule.re.test(utility)) {
      groupOrder = rule.order;
      break;
    }
  }

  return { variantWeight, groupOrder, utility, raw: token };
}

function processClassString(rawClasses, shouldSort) {
  const tokens = rawClasses.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { result: rawClasses, removed: 0, changed: false };

  const seen = new Set();
  const unique = [];
  let removed = 0;

  for (const t of tokens) {
    if (seen.has(t)) {
      removed += 1;
    } else {
      seen.add(t);
      unique.push(t);
    }
  }

  const ordered = shouldSort
    ? unique
        .map(classifyToken)
        .sort((a, b) => {
          if (a.variantWeight !== b.variantWeight) return a.variantWeight - b.variantWeight;
          if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
          return a.raw.localeCompare(b.raw);
        })
        .map((item) => item.raw)
    : unique;

  const result = ordered.join(' ');
  return { result, removed, changed: result !== rawClasses.trim() };
}

// Match class="..." or className="..." or class='...' (skipping template expressions)
const CLASS_ATTR_RE = /\b(className|class)\s*=\s*(["'])([^"'{}]+)\2/g;

function transformDocumentText(text, shouldSort) {
  let groupsChanged = 0;
  let duplicatesRemoved = 0;

  const updated = text.replace(CLASS_ATTR_RE, (full, attr, quote, value) => {
    const out = processClassString(value, shouldSort);
    duplicatesRemoved += out.removed;
    if (out.changed || out.removed > 0) {
      groupsChanged += 1;
      return `${attr}=${quote}${out.result}${quote}`;
    }
    return full;
  });

  return { updated, groupsChanged, duplicatesRemoved };
}

function analyzeText(text) {
  let totalAttributes = 0;
  let totalTokens = 0;
  const freq = new Map();
  CLASS_ATTR_RE.lastIndex = 0;

  let m;
  while ((m = CLASS_ATTR_RE.exec(text)) !== null) {
    totalAttributes += 1;
    const tokens = m[3].trim().split(/\s+/).filter(Boolean);
    totalTokens += tokens.length;
    for (const t of tokens) {
      freq.set(t, (freq.get(t) || 0) + 1);
    }
  }

  const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  return { totalAttributes, totalTokens, uniqueCount: freq.size, top };
}

let statusBarItem;
let outputChannel;

function updateStatusBar() {
  if (!statusBarItem) return;
  const cfg = vscode.workspace.getConfiguration('tailwindOrganizer');
  if (!cfg.get('showStatusBar', true)) {
    statusBarItem.hide();
    return;
  }

  const editor = vscode.window.activeTextEditor;
  if (!editor || !SUPPORTED_LANGS.has(editor.document.languageId)) {
    statusBarItem.hide();
    return;
  }

  const stats = analyzeText(editor.document.getText());
  statusBarItem.text = `$(symbol-color) TW: ${stats.totalTokens} (${stats.uniqueCount} unique)`;
  statusBarItem.tooltip = 'Click to sort & deduplicate Tailwind classes in this file';
  statusBarItem.show();
}

async function applyTransform(editor, shouldSort) {
  const doc = editor.document;
  const fullText = doc.getText();
  const { updated, groupsChanged, duplicatesRemoved } = transformDocumentText(fullText, shouldSort);

  if (updated === fullText) {
    vscode.window.showInformationMessage('Tailwind Organizer: Classes are already clean and organized.');
    return;
  }

  const start = doc.positionAt(0);
  const end = doc.positionAt(fullText.length);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(doc.uri, new vscode.Range(start, end), updated);
  await vscode.workspace.applyEdit(edit);

  const label = shouldSort ? 'Organized' : 'Deduplicated';
  vscode.window.showInformationMessage(
    `Tailwind Organizer: ${label} ${groupsChanged} class attribute(s) (removed ${duplicatesRemoved} duplicate${duplicatesRemoved === 1 ? '' : 's'}).`
  );
  updateStatusBar();
}

function activate(context) {
  outputChannel = vscode.window.createOutputChannel('Tailwind Class Organizer');

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'tailwindOrganizer.sortFile';
  context.subscriptions.push(statusBarItem, outputChannel);

  context.subscriptions.push(
    vscode.commands.registerCommand('tailwindOrganizer.sortFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return vscode.window.showWarningMessage('Open a file first to sort Tailwind classes.');
      await applyTransform(editor, true);
    }),

    vscode.commands.registerCommand('tailwindOrganizer.removeDuplicates', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return vscode.window.showWarningMessage('Open a file first to clean duplicate classes.');
      await applyTransform(editor, false);
    }),

    vscode.commands.registerCommand('tailwindOrganizer.analyzeFile', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return vscode.window.showWarningMessage('Open a file first to analyze Tailwind usage.');
      const stats = analyzeText(editor.document.getText());
      outputChannel.clear();
      outputChannel.appendLine(`Tailwind Class Report — ${editor.document.fileName}`);
      outputChannel.appendLine('--------------------------------------------------');
      outputChannel.appendLine(`Class attributes : ${stats.totalAttributes}`);
      outputChannel.appendLine(`Total tokens     : ${stats.totalTokens}`);
      outputChannel.appendLine(`Unique utilities : ${stats.uniqueCount}`);
      outputChannel.appendLine('');
      outputChannel.appendLine('Top Repeated Classes:');
      if (stats.top.length === 0) {
        outputChannel.appendLine('  (none found)');
      } else {
        for (const [cls, count] of stats.top) {
          outputChannel.appendLine(`  ${String(count).padStart(3)}x  ${cls}`);
        }
      }
      outputChannel.show(true);
    }),

    vscode.workspace.onWillSaveTextDocument((event) => {
      const cfg = vscode.workspace.getConfiguration('tailwindOrganizer');
      if (!cfg.get('sortOnSave', false)) return;
      if (!SUPPORTED_LANGS.has(event.document.languageId)) return;

      const text = event.document.getText();
      const { updated } = transformDocumentText(text, true);
      if (updated === text) return;

      const fullRange = new vscode.Range(
        event.document.positionAt(0),
        event.document.positionAt(text.length)
      );
      event.waitUntil(Promise.resolve([vscode.TextEdit.replace(fullRange, updated)]));
    }),

    vscode.window.onDidChangeActiveTextEditor(updateStatusBar),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (vscode.window.activeTextEditor && event.document === vscode.window.activeTextEditor.document) {
        updateStatusBar();
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('tailwindOrganizer.showStatusBar')) updateStatusBar();
    })
  );

  updateStatusBar();
}

function deactivate() {}

module.exports = { activate, deactivate };
