import { PDFDocument } from 'pdfkit';
import { toBytes } from 'pdfkit/output';
import searchFont from '@expo-google-fonts/biz-udgothic/400Regular/BIZUDGothic_400Regular.ttf';
import { layoutPrintDocument, paintPrintPage, paper } from './print.js';

let font;
function loadSearchFont() {
  font ??= new Response(new Blob([searchFont]).stream().pipeThrough(new DecompressionStream('gzip')))
    .arrayBuffer().catch(error => { font = undefined; throw error; });
  return font;
}

export async function createMarkdownPdf(html) {
  const [layout, fontData] = await Promise.all([layoutPrintDocument(html), loadSearchFont()]);
  const pdf = new PDFDocument({ size: [paper.width, paper.height], margin: 0, autoFirstPage: false, font: null,
    info: { Title: layout.title, Creator: 'Swak Markdown' } });
  const result = toBytes(pdf);
  pdf.registerFont('Search', fontData);
  try {
    for (const [index, page] of layout.pages.entries()) {
      const painted = await paintPrintPage(layout.markup, index);
      pdf.addPage();
      pdf.image(painted.image, paper.left, paper.top, { width: painted.width, height: painted.height });
      // 表示と同じ位置・幅で全文検索、選択、コピーできる透明な文字を置く。
      pdf.save().fillOpacity(0).font('Search');
      for (const run of page.text) {
        pdf.fontSize(run.size);
        const advance = pdf.widthOfString(run.value);
        if (advance) pdf.text(run.value, run.x, run.y, { lineBreak: false, horizontalScaling: 100 * run.width / advance });
      }
      pdf.restore();
      for (const link of page.links) pdf.link(link.x, link.y, link.width, link.height, link.url);
    }
  } finally {
    pdf.end();
  }
  const data = await result;
  const name = layout.title.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return { data, mimeType: 'application/pdf',
    suggestedName: Array.from(name || 'Swak Markdown').slice(0, 60).join('') + '.pdf' };
}
