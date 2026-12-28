import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { resolve } from 'node:path';
import { root, upstreamRequire } from '../scripts/upstream.mjs';

const { chromium, expect } = upstreamRequire('@playwright/test');
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openEditor(t, text, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1120, height: 820 }, ...options.viewportOptions });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  const entry = 'https://test.invalid/editor';
  await page.route('**/*', route => {
    if (route.request().url() === entry) return route.fulfill({ path: resolve(root, 'editor.html'), contentType: 'text/html' });
    if (options.pdf && route.request().url() === new URL('pdf-export.js', entry).href) {
      return route.fulfill({ path: resolve(root, 'pdf-export.js'), contentType: 'text/javascript' });
    }
    requests.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(({ text, readonly, dark, pdf }) => {
    let value = text;
    let replace;
    let merging;
    let theme;
    const writes = [];
    const copies = [];
    window.fixture = {
      writes, copies, denyCopy: false,
      replace(next) { value = next; replace(next); },
      conflict(base, next) { value = merging(base, next, value); replace(value); },
      theme(scheme) { document.documentElement.className = scheme; theme({ colorScheme: scheme }); }
    };
    window.orca = {
      on(event, callback) { if (event === 'theme') theme = callback; },
      document: { async session({ merge }) {
        document.documentElement.className = dark ? 'dark' : 'light';
        merging = merge;
        return {
          get value() { return value; },
          get readOnly() { return Boolean(readonly); },
          onReplace(callback) { replace = callback; },
          change(next) { if (!readonly) { value = next; writes.push(next); } }
        };
      } }
    };
    if (pdf) {
      window.fixture.pdfSaves = [];
      window.orca.files = { async saveAs({ data, mimeType, suggestedName }) {
        window.fixture.pdfSaves.push({ mimeType, suggestedName, header: new TextDecoder().decode(data.subarray(0, 5)), size: data.length });
        if (window.fixture.pdfError) throw Object.assign(new Error(), { code: window.fixture.pdfError });
        return { status: window.fixture.pdfResult || 'saved' };
      } };
    }
    const command = document.execCommand.bind(document);
    document.execCommand = name => {
      if (name !== 'copy') return command(name);
      if (window.fixture.denyCopy) return false;
      const clipboardData = new DataTransfer();
      document.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData }));
      copies.push(clipboardData.getData('text/plain'));
      return true;
    };
  }, { text, readonly: options.readonly, dark: options.dark, pdf: options.pdf });
  await page.goto(entry);
  await expect(page.locator(options.readonly ? '#preview' : '.ProseMirror')).toBeVisible();
  t.after(() => { assert.deepEqual(errors, []); assert.deepEqual(requests, []); });
  return page;
}

const fence = String.fromCharCode(96).repeat(3);
const sampleCode = '  const a = 1;\n\n    return a;  \n';
const sample = [fence + 'js', 'first()', fence, '', fence + 'js', sampleCode, fence, ''].join('\n');

test('PDF保存はライブ編集の最新原稿と読み取り専用の閲覧から日本語PDFを渡す', async t => {
  for (const readonly of [false, true]) {
    const page = await openEditor(t, '# 日本語の資料\n\n' + sample, { readonly, pdf: true });
    if (!readonly) {
      await page.locator('.ProseMirror h1').click();
      await page.keyboard.press('End');
      await page.keyboard.insertText('追記');
    }
    await page.getByRole('button', { name: 'PDF保存' }).click();
    await expect(page.locator('#status')).toHaveText('PDFを保存しました');
    const [file] = await page.evaluate(() => window.fixture.pdfSaves);
    assert.equal(file.header, '%PDF-');
    assert.equal(file.mimeType, 'application/pdf');
    assert.ok(file.size > 2000);
    assert.equal(file.suggestedName, readonly ? '日本語の資料.pdf' : '日本語の資料追記.pdf');
  }
});

test('A4のPDFにSwakの帯とコード背景を描画し、章ごとに改ページしてリンクと検索用文字を残す', async t => {
  const text = ['# 第一章', '', '## 手順', '', fence + 'js', 'const value = 7;', fence, '',
    '> [!tip]- 確認', '> 印刷に含める本文', '', '# 第二章', '', '[参照先](https://example.org/)', ''].join('\n');
  const page = await openEditor(t, text, { pdf: true, readonly: true, dark: true });
  await page.evaluate(() => {
    window.fixture.paintedPages = [];
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      const thumb = document.createElement('canvas');
      thumb.width = Math.floor(this.width / 8);
      thumb.height = Math.floor(this.height / 8);
      const ctx = thumb.getContext('2d');
      ctx.drawImage(this, 0, 0, thumb.width, thumb.height);
      const pixels = ctx.getImageData(0, 0, thumb.width, thumb.height).data;
      const colors = new Set();
      for (let i = 0; i < pixels.length; i += 4) colors.add((pixels[i] << 16) | (pixels[i+1] << 8) | pixels[i+2]);
      window.fixture.paintedPages.push([0x0b3d63, 0xf0fdf4, 0xf1f5f9].map(color => colors.has(color)));
      return encode.call(this, callback, ...args);
    };
    const save = window.orca.files.saveAs;
    window.orca.files.saveAs = async file => {
      const pdf = new TextDecoder('latin1').decode(file.data);
      window.fixture.pdfLayout = { pages: Array.from(pdf.matchAll(/\/Type \/Page\b/g)).length,
        hasText: pdf.includes('/ToUnicode'), hasLink: pdf.includes('https://example.org/') };
      return save(file);
    };
  });
  await page.locator('#save-pdf').click();
  await expect(page.locator('#status')).toHaveText('PDFを保存しました');
  assert.deepEqual(await page.evaluate(() => window.fixture.pdfLayout), { pages: 2, hasText: true, hasLink: true });
  assert.deepEqual(await page.evaluate(() => window.fixture.paintedPages), [[true, true, true], [true, false, false]]);
  await expect(page.locator('#preview details.callout')).not.toHaveAttribute('open', '');
  await expect(page.locator('body')).toHaveClass(/vscode-dark/);
  assert.deepEqual(await page.evaluate(() => window.fixture.writes), []);
});

test('PDF保存のキャンセル・操作待ち・失敗後に再試行でき、本文を上書きしない', async t => {
  const page = await openEditor(t, '# 一版', { pdf: true });
  const button = page.locator('#save-pdf');
  await page.evaluate(() => { window.fixture.pdfError = 'not_permitted'; });
  await button.click();
  await expect(button).toHaveText('保存先を選ぶ');
  await page.evaluate(() => { window.fixture.pdfError = null; window.fixture.pdfResult = 'cancelled'; });
  await button.click();
  await expect(page.locator('#status')).toBeEmpty();
  await expect(button).toBeEnabled();
  await page.evaluate(() => { window.fixture.replace('# 二版'); window.fixture.pdfError = 'too_large'; });
  await button.click();
  await expect(page.locator('#status')).toContainText('保存上限');
  await page.evaluate(() => { window.fixture.pdfError = null; window.fixture.pdfResult = 'saved'; });
  await button.click();
  await expect(page.locator('#status')).toHaveText('PDFを保存しました');
  assert.deepEqual(await page.evaluate(() => window.fixture.pdfSaves.map(x => x.suggestedName)),
    ['一版.pdf', '一版.pdf', '二版.pdf', '二版.pdf']);
  assert.deepEqual(await page.evaluate(() => window.fixture.writes), []);
  const web = await openEditor(t, '# Web');
  await expect(web.locator('#save-pdf')).toBeHidden();
});

test('コールアウトの構文色は編集・閲覧で一致し、Orcaの配色変更に追従する', async t => {
  const script = ['function count() {', '  // 表示用', '  const unit = "<件>&";', '  return 42;', '}'].join('\n');
  const text = [
    '> [!note]+ 接続用プログラム', '> ' + fence + 'gas title="見本"',
    ...script.split('\n').map(line => '> ' + line), '> ' + fence, '',
    fence + 'unknown-language', 'return 42;', fence, '', fence, 'return 42;', fence, ''
  ].join('\n');
  const page = await openEditor(t, text);
  const tokens = ['keyword', 'title.function_', 'string', 'number', 'comment'];
  let lightColors;
  for (const scheme of ['light', 'dark']) {
    await page.evaluate(scheme => window.fixture.theme(scheme), scheme);
    let liveColors;
    for (const mode of ['live', 'preview']) {
      await page.locator('[data-mode="' + mode + '"]').click();
      const pane = page.locator('main:visible');
      const block = pane.locator('.callout .code-container');
      const code = block.locator('pre > code');
      const colors = [];
      for (const token of tokens) {
        colors.push(await code.locator('.hljs-' + token).first().evaluate(el => getComputedStyle(el).color));
      }
      assert.equal(new Set(colors).size, tokens.length);
      if (mode === 'live') liveColors = colors;
      else assert.deepEqual(colors, liveColors);
      if (scheme === 'light') lightColors = colors;
      else assert.ok(colors.every((color, index) => color !== lightColors[index]));
      await expect(code).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      const background = scheme === 'light' ? 'rgb(241, 245, 249)' : 'rgb(30, 41, 59)';
      await expect(block.locator('pre')).toHaveCSS('background-color', background);
      for (const index of [1, 2]) {
        await expect(pane.locator('pre > code').nth(index).locator('span')).toHaveCount(0);
      }
      await block.hover();
      await block.getByRole('button', { name: 'コードをコピー' }).click();
      assert.equal(await page.evaluate(() => window.fixture.copies.at(-1)), script);
    }
  }
  assert.deepEqual(await page.evaluate(() => window.fixture.writes), []);
});

test('コードの編集で色を更新し、コピー・保存・Undoに装飾を混ぜない', async t => {
  const source = [fence + 'js', 'const value = 42;', fence, '', 'コードに続く本文', ''].join('\n');
  const page = await openEditor(t, source);
  const code = page.locator('.ProseMirror pre > code');
  await code.locator('.hljs-number').dblclick();
  await page.keyboard.insertText('"変更"');
  await expect(code.locator('.hljs-string')).toHaveText('"変更"');
  assert.equal(await page.evaluate(() => window.fixture.writes.at(-1)), source.replace('42', '"変更"'));
  await page.locator('.ProseMirror .copy-code').click();
  assert.equal(await page.evaluate(() => window.fixture.copies.at(-1)), 'const value = "変更";');
  await code.click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect(code.locator('.hljs-number')).toHaveText('42');
  assert.equal(await page.evaluate(() => window.fixture.writes.at(-1)), source);
});

test('ライブ編集と閲覧で、押したブロックの本文と空白を正確にコピーする', async t => {
  const page = await openEditor(t, sample);
  for (const mode of ['live', 'preview']) {
    await page.locator('[data-mode="' + mode + '"]').click();
    const block = page.locator('main:visible .code-container').nth(1);
    await block.hover();
    const copy = block.getByRole('button', { name: 'コードをコピー' });
    await expect(copy).toHaveCSS('opacity', '1');
    await copy.focus();
    await page.keyboard.press('Enter');
    await expect(copy).toHaveText('コピーしました');
    assert.equal(await page.evaluate(() => window.fixture.copies.at(-1)), sampleCode);
  }
  assert.deepEqual(await page.evaluate(() => window.fixture.writes), []);
});

test('ボタンが押した瞬間に沈み、成功表示は最後に押してから元に戻る', async t => {
  const longCode = sampleCode + 'x'.repeat(160);
  const page = await openEditor(t, sample.replace(sampleCode, longCode), { dark: true });
  await page.clock.install();
  const blocks = page.locator('.ProseMirror .code-container');
  const block = blocks.nth(1);
  const copy = block.getByRole('button', { name: 'コードをコピー' });
  await copy.hover();
  await page.mouse.down();
  await expect(copy).not.toHaveCSS('transform', 'none');
  await expect(copy).not.toHaveCSS('box-shadow', 'none');
  await expect(copy).toHaveText('コピー');
  assert.deepEqual(await page.evaluate(() => window.fixture.copies), []);
  await page.mouse.up();
  await expect(copy).toHaveText('コピーしました');
  await expect(copy).toHaveCSS('color', 'rgb(137, 223, 172)');
  await expect(blocks.first().locator('button')).toHaveText('コピー');
  const code = block.locator('pre > code');
  assert.ok(await code.evaluate(el => {
    el.scrollLeft = el.scrollWidth;
    return el.scrollLeft > 0;
  }));
  const codeBounds = await code.boundingBox();
  const buttonBounds = await copy.boundingBox();
  assert.ok(codeBounds.x + codeBounds.width <= buttonBounds.x);
  await page.mouse.move(0, 0);
  await expect(copy).toHaveCSS('opacity', '1');
  await page.clock.fastForward(900);
  await copy.focus();
  await page.keyboard.press('Space');
  await page.clock.fastForward(800);
  await expect(copy).toHaveText('コピーしました');
  await page.clock.fastForward(800);
  await expect(copy).toHaveText('コピー');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await copy.hover();
  await page.mouse.down();
  await expect(copy).toHaveCSS('transform', 'none');
  await expect(copy).not.toHaveCSS('box-shadow', 'none');
  await page.mouse.move(0, 0);
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => window.fixture.copies), [longCode, longCode]);
  assert.deepEqual(await page.evaluate(() => window.fixture.writes), []);
});

test('実打鍵・コピー直後の本文とUndo、チェックボックス、CRLFを維持する', async t => {
  const page = await openEditor(t, (sample + '\n- [ ] 確認\n').replaceAll('\n', '\r\n'));
  const code = page.locator('.ProseMirror pre > code').first();
  await code.click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.insertText(' + 2');
  await page.locator('.ProseMirror .copy-code').first().click();
  assert.equal(await page.evaluate(() => window.fixture.copies.at(-1)), 'first() + 2');
  await code.click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect(code).toHaveText('first()');
  await page.getByRole('checkbox', { name: 'タスクの完了状態' }).click();
  const latest = await page.evaluate(() => window.fixture.writes.at(-1));
  assert.match(latest, /- \[x\] 確認/);
  assert.doesNotMatch(latest, /(?<!\r)\n|コピー/);
});

test('見出し、目次、プロパティ、13種のコールアウト、表をライト・ダークで読む', async t => {
  const kinds = ['note', 'abstract', 'info', 'example', 'todo', 'tip', 'success', 'warning', 'question', 'danger', 'failure', 'bug', 'quote'];
  const text = ['---','title: 見本','---','','# 仕様','','## 機能','','### 確認','',
    '==対象==','','| 検査 | 判定 |','| :--- | :--- |','| 表示 | 済 |','',
    ...kinds.flatMap(kind => ['> [!' + kind + ']- 補足', '> 本文', ''])].join('\n');
  const page = await openEditor(t, text);
  await expect(page.locator('#outline-list')).toContainText('機能');
  await expect(page.locator('.ProseMirror [data-callout]')).toHaveCount(13);
  await page.getByRole('button', { name: '閲覧', exact: true }).click();
  await expect(page.locator('#preview .swak-properties')).toContainText('見本');
  await expect(page.locator('#preview [data-callout]')).toHaveCount(13);
  await expect(page.locator('#preview table')).toContainText('済');
  await expect(page.locator('#preview mark')).toHaveText('対象');
  const heading = page.locator('#preview h1');
  await expect(heading).toHaveCSS('background-color', 'rgb(11, 61, 99)');
  await page.evaluate(() => window.fixture.theme('dark'));
  await expect(page.locator('body')).toHaveClass(/vscode-dark/);
  assert.deepEqual(await page.evaluate(() => window.fixture.writes), []);
});

test('読み取り専用・外部更新・狭幅のタッチ表示で本文をコピーする', async t => {
  const page = await openEditor(t, '', { readonly: true, viewportOptions: { viewport: { width: 390, height: 844 }, hasTouch: true } });
  await expect(page.getByRole('button', { name: 'ライブ編集' })).toBeDisabled();
  await page.evaluate(text => window.fixture.replace(text), sample);
  const copy = page.locator('#preview .copy-code').first();
  await expect(copy).toHaveCSS('opacity', '1');
  await copy.tap();
  await expect(copy).toHaveText('コピーしました');
  await expect(copy).toHaveCSS('color', 'rgb(23, 98, 62)');
  const buttonBounds = await copy.boundingBox();
  const codeBounds = await page.locator('#preview pre > code').first().boundingBox();
  assert.ok(buttonBounds.y + buttonBounds.height <= codeBounds.y);
  assert.deepEqual(await page.evaluate(() => window.fixture.copies), ['first()']);
  assert.deepEqual(await page.evaluate(() => window.fixture.writes), []);
});

test('直前のコピーが成功していても、拒否時は成功表示を戻して手動コピーを開く', async t => {
  const page = await openEditor(t, sample);
  const copy = page.locator('.ProseMirror .copy-code').first();
  await copy.click();
  await expect(copy).toHaveText('コピーしました');
  await page.evaluate(() => { window.fixture.denyCopy = true; });
  await copy.click();
  const field = page.getByRole('dialog').getByRole('textbox');
  await expect(field).toHaveValue('first()');
  await expect(copy).toHaveText('コピー');
  await expect(page.locator('#status')).toHaveText('');
  assert.deepEqual(await field.evaluate(el => [el.selectionStart, el.selectionEnd]), [0, 7]);
  await page.getByRole('button', { name: '閉じる', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('並行更新では外部の版を表示し手元の下書きも回収できる', async t => {
  const page = await openEditor(t, '本文');
  await page.locator('.ProseMirror p').click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.insertText('追記');
  await page.evaluate(() => window.fixture.conflict('本文', '外部の原稿'));
  await expect(page.locator('.ProseMirror')).toHaveText('外部の原稿');
  await expect(page.getByRole('textbox', { name: '競合した手元の下書き' })).toHaveValue(/本文追記/);
  await page.getByRole('button', { name: '下書きをコピー' }).click();
  assert.match(await page.evaluate(() => window.fixture.copies.at(-1)), /本文追記/);
});

test('表セル内の<br>はライブ編集でもタグ表示にせず改行として描画し、編集後も<br>で保存する', async t => {
  const text = '| 案件 | 内訳 |\n| :--- | :--- |\n| テスト校 | A: 10件<br>B: 2件<br />C: 1件 |\n';
  const page = await openEditor(t, text);
  await expect(page.locator('.ProseMirror table .swak-raw-inline')).toHaveCount(0);
  const brCount = await page.locator('.ProseMirror table td br:not(.ProseMirror-trailingBreak)').count();
  assert.equal(brCount, 2);
  await page.locator('.ProseMirror table td').first().click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.insertText('更新');
  const saved = await page.evaluate(() => window.fixture.writes.at(-1));
  assert.ok(saved.includes('| テスト校更新 | A: 10件<br>B: 2件<br>C: 1件 |'), saved);
  assert.ok(!saved.includes('\\<br>'), saved);
});
