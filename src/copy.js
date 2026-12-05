const dialog = document.getElementById('manual-copy');
const copiedLabel = 'コピーしました';
document.getElementById('close-copy').addEventListener('click', () => dialog.close());

// Orcaの隔離フレームでは、ユーザー操作による同期コピーがサポートされる。
export function copyText(text) {
  let copied = false;
  function write(event) {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
    event.stopImmediatePropagation();
    copied = true;
  }
  document.addEventListener('copy', write, true);
  try {
    if (document.execCommand('copy') && copied) {
      document.getElementById('status').textContent = copiedLabel;
      return true;
    }
  } catch {
    // クリップボードへの書き込みを拒否するクライアントでは選択済みの本文を表示する。
  } finally {
    document.removeEventListener('copy', write, true);
  }
  document.getElementById('status').textContent = '';
  const field = dialog.querySelector('textarea');
  field.value = text;
  if (!dialog.open) dialog.showModal();
  field.focus();
  field.select();
  return false;
}

export function wrapCode(pre, getText) {
  const wrapper = document.createElement('div');
  wrapper.className = 'code-container';
  if (pre.parentNode) pre.replaceWith(wrapper);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy-code';
  button.contentEditable = 'false';
  button.setAttribute('aria-label', 'コードをコピー');
  let resetTimer;
  function showCopied(copied) {
    button.textContent = copied ? copiedLabel : 'コピー';
    button.classList.toggle('copied', copied);
  }
  showCopied(false);
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    clearTimeout(resetTimer);
    const copied = copyText(getText());
    showCopied(copied);
    if (copied) resetTimer = setTimeout(() => showCopied(false), 1500);
  });
  wrapper.append(pre, button);
  return { wrapper, button };
}
