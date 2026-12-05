import { EditorState, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { exampleSetup } from 'prosemirror-example-setup';
import { tableEditing, goToNextCell } from 'prosemirror-tables';
import { keymap } from 'prosemirror-keymap';
import { schema, parseDocument, serializeDocument } from 'swak/model';
import { codeHighlighting } from 'swak/code-highlighting';
import { renderPreview } from 'swak/preview';
import { createOutline } from 'swak/outline';
import { nodeViews } from './nodes.js';
import { copyText, wrapCode } from './copy.js';
import { openMarkdownSession } from './document.js';
import { enablePdfSave } from './pdf-button.js';

const editor = document.getElementById('editor');
const preview = document.getElementById('preview');
const notice = document.getElementById('notice');
const modeButtons = document.querySelectorAll('[data-mode]');
let session;
let model;
let view;

const outline = createOutline({
  getRoot: () => preview.hidden ? view?.dom : preview,
  onNavigate(heading) {
    if (!preview.hidden || !view?.editable) return;
    const position = view.state.doc.resolve(view.posAtDOM(heading, 0));
    view.dispatch(view.state.tr.setSelection(TextSelection.near(position)));
    view.focus();
  }
});

function showPreview(text) {
  preview.innerHTML = renderPreview(text);
  for (const code of preview.querySelectorAll('pre > code')) {
    // Markdown-it の末尾の区切りLFを除き、明示した末尾空行とインデントは保持する。
    wrapCode(code.parentElement, () => code.textContent.replace(/\n$/, ''));
  }
}

function switchMode(mode) {
  if (!session || (mode === 'live' && (!view || session.readOnly || !notice.hidden))) return;
  const live = mode === 'live';
  editor.hidden = !live;
  preview.hidden = live;
  for (const button of modeButtons) {
    const active = button.dataset.mode === mode;
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', String(active));
  }
  if (!live) showPreview(session.value);
  outline.refresh();
}

function load(text) {
  notice.hidden = true;
  const readonly = session.readOnly;
  document.getElementById('readonly').hidden = !readonly;
  const liveButton = document.querySelector('[data-mode="live"]');
  liveButton.disabled = readonly;
  try {
    model = parseDocument(text);
    const state = EditorState.create({
      doc: model.doc,
      plugins: [
        keymap({ Tab: goToNextCell(1), 'Shift-Tab': goToNextCell(-1) }),
        ...exampleSetup({ schema, menuBar: false }), tableEditing(), codeHighlighting
      ]
    });
    if (view) {
      view.updateState(state);
    } else {
      view = new EditorView(editor, {
        state, nodeViews, editable: () => !session.readOnly,
        attributes: { class: 'markdown-body', 'aria-label': 'Swak ライブ編集', spellcheck: 'false' },
        dispatchTransaction(transaction) {
          if (session.readOnly && transaction.docChanged) return;
          view.updateState(view.state.apply(transaction));
          if (!transaction.docChanged) return;
          session.change(serializeDocument(view.state.doc, model.originals, model.eol));
          outline.refresh();
        }
      });
    }
  } catch {
    notice.textContent = 'この記法は閲覧で表示します。編集するにはOrcaのソース表示を選んでください。';
    notice.hidden = false;
    liveButton.disabled = true;
  }
  if (readonly || !notice.hidden || !preview.hidden) switchMode('preview');
  else outline.refresh();
}

function preserveDraft(text) {
  const section = document.createElement('details');
  section.className = 'draft-recovery';
  section.open = true;
  const summary = document.createElement('summary');
  summary.textContent = '同時に更新されました。手元の下書きを確認';
  const draft = document.createElement('textarea');
  draft.readOnly = true;
  draft.value = text;
  draft.setAttribute('aria-label', '競合した手元の下書き');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '下書きをコピー';
  button.addEventListener('click', () => copyText(text));
  section.append(summary, draft, button);
  document.getElementById('recovery').append(section);
}

function theme(colorScheme) {
  const dark = colorScheme === 'dark';
  document.body.classList.toggle('vscode-dark', dark);
  document.body.classList.toggle('vscode-light', !dark);
}

async function start() {
  const host = window.orca;
  host.on('theme', ({ colorScheme }) => theme(colorScheme));
  session = await openMarkdownSession(host, preserveDraft);
  theme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  load(session.value);
  if (host.files?.saveAs) enablePdfSave(host.files, () => session.value, renderPreview);
  session.onReplace(load);
  for (const button of modeButtons) {
    button.addEventListener('click', () => switchMode(button.dataset.mode));
  }
  document.addEventListener('click', event => {
    const anchor = event.target.closest?.('a[href]');
    if (!anchor || (!editor.contains(anchor) && !preview.contains(anchor))) return;
    event.preventDefault();
    const href = anchor.getAttribute('href');
    if (href.startsWith('#')) {
      document.getElementById(href.slice(1))?.scrollIntoView();
    } else if (/^https?:\/\//i.test(href) && host.shell) {
      host.shell.openExternal(href).catch(() => {
        document.getElementById('status').textContent = 'リンクを開けませんでした';
      });
    }
  });
}

start().catch(() => {
  notice.textContent = '文書を開けませんでした。Orcaのソース表示に切り替えてください。';
  notice.hidden = false;
});
