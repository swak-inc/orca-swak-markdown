import { DOMSerializer } from 'prosemirror-model';
import icons from 'swak/icons';
import { wrapCode } from './copy.js';

function setAttributes(view, getPos, changes) {
  const pos = getPos();
  if (!view.editable || typeof pos !== 'number') return;
  const current = view.state.doc.nodeAt(pos);
  if (current) view.dispatch(view.state.tr.setNodeMarkup(pos, null, { ...current.attrs, ...changes }));
}

function codeBlock(node) {
  let current = node;
  const { dom: pre, contentDOM } = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node));
  const { wrapper, button } = wrapCode(pre, () => current.textContent);
  return {
    dom: wrapper, contentDOM,
    update(next) {
      if (!current.sameMarkup(next)) return false;
      current = next;
      return true;
    },
    stopEvent: event => button.contains(event.target),
    ignoreMutation: change => button.contains(change.target)
  };
}

function listItem(node, view, getPos) {
  let current = node;
  const dom = document.createElement('li');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.contentEditable = 'false';
  input.className = 'task-list-item-checkbox';
  input.setAttribute('aria-label', 'タスクの完了状態');
  const contentDOM = document.createElement('div');
  contentDOM.className = 'swak-list-content';
  dom.append(input, contentDOM);
  function paint() {
    input.hidden = current.attrs.checked === null;
    input.checked = current.attrs.checked === true;
    input.disabled = !view.editable;
    dom.classList.toggle('task-list-item', !input.hidden);
  }
  input.addEventListener('change', () => setAttributes(view, getPos, { checked: input.checked }));
  paint();
  return {
    dom, contentDOM,
    update(next) {
      if (next.type !== current.type) return false;
      current = next;
      paint();
      return true;
    },
    stopEvent: event => event.target === input,
    ignoreMutation: change => change.target === input || (change.target === dom && change.type === 'attributes')
  };
}

function callout(node, view, getPos) {
  let current = node;
  let collapsed = node.attrs.fold === '-';
  const dom = document.createElement('div');
  dom.className = 'callout';
  const header = document.createElement('div');
  header.className = 'callout-title';
  header.contentEditable = 'false';
  const icon = document.createElement('span');
  icon.className = 'callout-title-icon';
  const title = document.createElement('input');
  title.className = 'callout-title-inner';
  title.setAttribute('aria-label', 'コールアウトのタイトル');
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = 'swak-fold';
  fold.setAttribute('aria-label', 'コールアウトを開閉');
  const contentDOM = document.createElement('div');
  contentDOM.className = 'callout-content';
  header.append(icon, title, fold);
  dom.append(header, contentDOM);
  function paint() {
    const { kind, title: label, fold: folding } = current.attrs;
    dom.dataset.callout = kind;
    icon.innerHTML = Object.hasOwn(icons, kind) ? icons[kind] : icons.note;
    if (title.value !== label) title.value = label;
    title.placeholder = kind;
    title.readOnly = !view.editable;
    fold.hidden = !folding;
    fold.textContent = collapsed ? '›' : '⌄';
    fold.setAttribute('aria-expanded', String(!collapsed));
    contentDOM.hidden = collapsed;
  }
  title.addEventListener('input', () => setAttributes(view, getPos, { title: title.value }));
  fold.addEventListener('click', () => { collapsed = !collapsed; paint(); });
  paint();
  return {
    dom, contentDOM,
    update(next) {
      if (next.type !== current.type) return false;
      if (next.attrs.fold !== current.attrs.fold) collapsed = next.attrs.fold === '-';
      current = next;
      paint();
      return true;
    },
    stopEvent: event => header.contains(event.target),
    ignoreMutation: change => header.contains(change.target) || change.type === 'attributes'
  };
}

export const nodeViews = { code_block: codeBlock, list_item: listItem, callout };
