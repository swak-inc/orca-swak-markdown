import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { root, upstream, upstreamRequire } from './upstream.mjs';

const { build } = upstreamRequire('esbuild');
const readShared = path => readFile(resolve(upstream, path), 'utf8');
const alias = {
  'swak/model': resolve(upstream, 'src/live-model.cjs'),
  'swak/code-highlighting': resolve(upstream, 'src/code-highlighting.js'),
  'swak/preview': resolve(upstream, 'src/preview.js'),
  'swak/outline': resolve(upstream, 'src/outline.js'),
  'swak/icons': resolve(upstream, 'dist/icons.json')
};
// 共有モデルの CommonJS とブラウザの ESM が同じ ProseMirror クラスを使うようにする。
for (const name of await readdir(resolve(upstream, 'node_modules'))) {
  if (!name.startsWith('prosemirror-') && name !== 'orderedmap') continue;
  const directory = resolve(upstream, 'node_modules', name);
  const pkg = JSON.parse(await readFile(resolve(directory, 'package.json'), 'utf8'));
  alias[name] = resolve(directory, pkg.module || pkg.main);
}
const built = await build({
  absWorkingDir: root, entryPoints: ['src/editor.js'], alias, bundle: true, write: false,
  external: ['./pdf-export.js'],
  format: 'iife', platform: 'browser', target: 'es2022', minify: true, legalComments: 'none',
  supported: { 'template-literal': false }
});

// Webクライアントのフレームは相対URLを読み込めないため、フォントもHTMLに同梱する。
const katexCss = await readShared('dist/katex/katex.min.css');
const fonts = new Map();
for (const match of katexCss.matchAll(/url\((fonts\/[^)]+\.woff2)\)/g)) {
  const buffer = await readFile(resolve(upstream, 'dist/katex', match[1]));
  fonts.set(match[1], 'url(data:font/woff2;base64,' + buffer.toString('base64') + ') format("woff2")');
}
const mathStyles = katexCss.replace(/src:([^;}]+)/g, (declaration, sources) => {
  const woff2 = sources.match(/url\((fonts\/[^)]+\.woff2)\)/);
  return woff2 ? 'src:' + fonts.get(woff2[1]) : declaration;
});
const styleTag = (css, id) => '<style' + (id ? ' id="' + id + '"' : '') + '>' + css.replace(/<\/style/gi, '<\\/style') + '</style>';
const sharedStyles = ['dist/theme.css', 'media/preview.css', 'media/live.css'];
const styles = [
  styleTag(await readShared('dist/live-vendor.css')),
  styleTag(mathStyles, 'math-styles'),
  styleTag((await Promise.all(sharedStyles.map(readShared))).join('\n'), 'markdown-styles'),
  styleTag(await readFile(resolve(root, 'src/editor.css'), 'utf8'))
].join('\n');
const template = await readFile(resolve(root, 'src/editor.html'), 'utf8');
const html = template
  .replace('<!-- styles -->', () => styles)
  .replace('<!-- script -->', () => '<script>' + built.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>');
await writeFile(resolve(root, 'editor.html'), html);
// 日本語書体とPDF出力はデスクトップでPDF保存を押したときだけ読む。
await build({
  absWorkingDir: root, entryPoints: ['src/pdf-export.js'], outfile: 'pdf-export.js',
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true,
  legalComments: 'inline', supported: { 'template-literal': false }, loader: { '.css': 'text' },
  plugins: [{
    name: 'desktop-pdf-assets',
    setup(builder) {
      builder.onLoad({ filter: /\.ttf$/ }, async ({ path }) => {
        const contents = gzipSync(await readFile(path), { level: 9 });
        // gzipヘッダーのOSバイトを初版の値（macOS）に揃え、Linuxでも同じ配布ファイルを再現する。
        contents[9] = 19;
        return { contents, loader: 'binary' };
      });
    }
  }]
});
const notices = await readShared('dist/THIRD-PARTY-NOTICES.txt');
const lock = JSON.parse(await readFile(resolve(root, 'package-lock.json'), 'utf8'));
const licenses = [notices];
for (const directory of Object.keys(lock.packages).filter(Boolean)) {
  const folder = resolve(root, directory);
  for (const filename of (await readdir(folder)).filter(name => /^licen[sc]e(?:[._-].+)?$/i.test(name)).sort()) {
    licenses.push(directory.slice('node_modules/'.length) + ' / ' + filename + '\n\n' + await readFile(resolve(folder, filename), 'utf8'));
  }
}
await writeFile(resolve(root, 'THIRD-PARTY-NOTICES.txt'), licenses.map(text => text.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim()).join('\n\n') + '\n');
await copyFile(resolve(upstream, 'media/marketplace/icon.png'), resolve(root, 'icon.png'));
