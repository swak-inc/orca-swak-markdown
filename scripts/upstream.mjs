import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const upstream = resolve(process.env.SWAK_MARKDOWN_SOURCE || resolve(root, '../vscode-swak-markdown'));
const revision = '31d6e17bcb16114b6654d0771bcba8f1d2f75c3c';
const actual = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (actual !== revision) {
  throw new Error('Swak Markdown 1.1.8+ のコミット ' + revision + ' を SWAK_MARKDOWN_SOURCE に指定してください。');
}
export const upstreamRequire = createRequire(resolve(upstream, 'package.json'));
