export function enablePdfSave(files, getText, renderPreview) {
  const button = document.getElementById('save-pdf');
  const status = document.getElementById('status');
  let prepared;
  button.hidden = false;

  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    const text = getText();
    const retry = prepared?.text === text;
    button.textContent = 'PDF保存';
    try {
      if (!retry) {
        prepared = undefined;
        status.textContent = 'PDFを作成しています…';
        const { createMarkdownPdf } = await import('./pdf-export.js');
        prepared = { text, file: await createMarkdownPdf(renderPreview(text)) };
      }
      status.textContent = '';
      const { status: result } = await files.saveAs(prepared.file);
      status.textContent = result === 'saved' ? 'PDFを保存しました' : '';
      prepared = undefined;
    } catch (error) {
      // 長い文書では、PDFを作り終える前に最初のクリックの有効時間が切れる。
      if (prepared && !retry && error?.code === 'not_permitted') {
        button.textContent = '保存先を選ぶ';
        status.textContent = 'PDFを作成しました';
      } else {
        prepared = undefined;
        status.textContent = error?.code === 'too_large'
          ? 'PDFがOrcaの保存上限（64 MiB）を超えています。'
          : 'PDFを保存できませんでした。もう一度PDF保存を押してください。';
      }
    } finally {
      button.disabled = false;
    }
  });
}
