import printCss from './print.css';

// PDFの座標はポイント、ブラウザーの組版はCSSピクセル。ObsidianのA4標準余白に合わせる。
export const paper = { width: 595.276, height: 841.89, left: 51.75, top: 52.5, right: 63, bottom: 51.75 };
const ptPerPixel = 72 / 96;
const width = Math.floor((paper.width - paper.left - paper.right) / ptPerPixel);
const height = Math.floor((paper.height - paper.top - paper.bottom) / ptPerPixel);
const gap = 32;
const stride = width + gap;
const serializer = new XMLSerializer();

function printContent(rendered) {
  const template = document.createElement('template');
  template.innerHTML = rendered;
  const source = template.content;
  for (const node of source.querySelectorAll('script, style, link, meta, base, iframe, object, embed, video, audio, button, source')) node.remove();
  for (const img of source.querySelectorAll('img')) {
    img.removeAttribute('srcset');
    if (!/^data:image\//i.test(img.getAttribute('src') || '')) img.replaceWith(img.alt || '画像');
  }
  for (const detail of source.querySelectorAll('details')) detail.open = true;

  const article = document.createElement('article');
  article.className = 'markdown-body markdown-preview-view';
  const title = source.querySelector('h1')?.textContent.trim();
  for (const block of Array.from(source.childNodes)) {
    if (block.nodeType === Node.TEXT_NODE && !block.textContent.trim()) continue;
    const wrapper = document.createElement('div');
    wrapper.append(block);
    article.append(wrapper);
  }
  return { article, title: title || 'Swak Markdown' };
}

export async function layoutPrintDocument(rendered) {
  const { article, title } = printContent(rendered);
  const stage = document.createElement('div');
  stage.setAttribute('aria-hidden', 'true');
  stage.inert = true;
  stage.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none;';
  const shadow = stage.attachShadow({ mode: 'closed' });
  const body = document.createElement('body');
  body.lang = 'ja';
  body.className = 'vscode-body vscode-light';
  body.style.setProperty('--paper-width', width + 'px');
  body.style.setProperty('--paper-height', height + 'px');
  body.style.setProperty('--paper-gap', gap + 'px');
  const style = document.createElement('style');
  const math = article.querySelector('.katex') ? document.getElementById('math-styles').textContent : '';
  style.textContent = math + '\n' + document.getElementById('markdown-styles').textContent + '\n' + printCss;
  const print = document.createElement('section');
  print.className = 'print';
  print.append(article);
  body.append(style, print);
  shadow.append(body);
  document.body.append(stage);
  try {
    await Promise.all(Array.from(article.querySelectorAll('img'), img => img.decode().catch(() => img.replaceWith(img.alt || '画像'))));
    article.getBoundingClientRect();
    await document.fonts.ready;
    const pageCount = Math.max(1, Math.round((article.scrollWidth + gap) / stride));
    const origin = article.getBoundingClientRect();
    const locate = rect => {
      const dx = rect.left - origin.left;
      const page = Math.min(pageCount - 1, Math.max(0, Math.floor((dx + gap / 2) / stride)));
      return { page, x: paper.left + (dx - page * stride) * ptPerPixel, y: paper.top + (rect.top - origin.top) * ptPerPixel,
        width: rect.width * ptPerPixel, height: rect.height * ptPerPixel };
    };
    const pages = Array.from({ length: pageCount }, () => ({ text: [], links: [] }));
    const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || node.parentElement.closest('[aria-hidden="true"], .katex-mathml')) continue;
      addTextLines(node, locate, pages);
    }
    for (const input of article.querySelectorAll('input[type="checkbox"]')) {
      const box = locate(input.getBoundingClientRect());
      pages[box.page].text.push({ ...box, size: box.height, value: input.checked ? '[x]' : '[ ]' });
    }
    for (const math of article.querySelectorAll('.katex')) {
      const mathml = math.querySelector('math');
      // 閲覧用のサニタイズでannotationのタグが外れた場合、元の数式はmathの末尾のテキストに残る。
      const last = mathml?.lastChild;
      const value = math.querySelector('annotation')?.textContent
        || (last?.nodeType === Node.TEXT_NODE ? last.textContent.trim() : mathml?.textContent);
      if (!value) continue;
      const box = locate(math.getBoundingClientRect());
      const size = parseFloat(getComputedStyle(math).fontSize) * ptPerPixel;
      pages[box.page].text.push({ ...box, size, value });
    }
    for (const anchor of article.querySelectorAll('a[href]')) {
      const url = anchor.getAttribute('href');
      if (!/^(https?:\/\/|mailto:)/i.test(url)) continue;
      for (const rect of anchor.getClientRects()) {
        const box = locate(rect);
        if (box.width && box.height) pages[box.page].links.push({ ...box, url });
      }
    }
    // CSSと本文を一度だけ直列化する。各ページで同じ組版の表示位置だけを移す。
    return { title, pages, markup: serializer.serializeToString(body) };
  } finally {
    stage.remove();
  }
}

function addTextLines(node, locate, pages) {
  const range = document.createRange();
  const text = node.textContent;
  const style = getComputedStyle(node.parentElement);
  const size = parseFloat(style.fontSize) * ptPerPixel;
  for (let start = 0; start < text.length;) {
    range.setStart(node, start);
    range.setEnd(node, text.length);
    let end = text.length;
    if (range.getClientRects().length > 1) {
      // 折り返し、段組み、明示改行で分かれた最初の行の末尾を求める。
      let first = start + 1;
      let last = end;
      while (first < last) {
        const mid = Math.ceil((first + last) / 2);
        range.setEnd(node, mid);
        if (range.getClientRects().length <= 1) first = mid;
        else last = mid - 1;
      }
      end = first;
      range.setEnd(node, end);
    }
    const rect = range.getClientRects()[0];
    const value = text.slice(start, end).replace(/[\r\n]+$/g, '');
    if (rect?.width && value.trim()) {
      const box = locate(rect);
      pages[box.page].text.push({ ...box, size, value });
    }
    start = end;
  }
}

export async function paintPrintPage(markup, index) {
  const scale = 600 / 96;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + canvas.width + '" height="' + canvas.height
    + '" viewBox="0 0 ' + width + ' ' + height + '"><foreignObject width="100%" height="100%">'
    + '<div xmlns="http://www.w3.org/1999/xhtml" lang="ja" style="transform:translateX(' + (-index * stride) + 'px)">'
    + markup + '</div></foreignObject></svg>';
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  try {
    await image.decode();
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PDF用のページを描画できませんでした');
    return { image: await blob.arrayBuffer(), width: width * ptPerPixel, height: height * ptPerPixel };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
