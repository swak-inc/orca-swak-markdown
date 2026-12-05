import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const upstream = resolve(process.env.SWAK_MARKDOWN_SOURCE || resolve(root, '../vscode-swak-markdown'));
const revision = '3b94e3a2f446bd8159226d7f2c810c852d8a5eb8';
const actual = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (actual !== revision) {
  throw new Error('Swak Markdown 1.1.7 のコミット ' + revision + ' を SWAK_MARKDOWN_SOURCE に指定してください。');
}
export const upstreamRequire = createRequire(resolve(upstream, 'package.json'));
