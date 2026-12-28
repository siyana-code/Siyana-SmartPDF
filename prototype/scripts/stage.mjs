// Prepares the two folders for a temporary public phone test, one per site.
// Usage: node scripts/stage.mjs <outer page origin> <workspace origin>
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { workspaceHeaders } from './policy.mjs';

const [hostOrigin, workspaceOrigin] = process.argv.slice(2).map((value) => new URL(value).origin);
if (!workspaceOrigin || hostOrigin === workspaceOrigin) throw new Error('Two different origins are needed.');

rmSync('deploy', { recursive: true, force: true });
mkdirSync('deploy/host/samples', { recursive: true });
// CMaps are 170 files needed only for some East Asian PDFs, so the phone test leaves them out.
cpSync('dist', 'deploy/workspace', { recursive: true, filter: (path) => !/[\\/](cmaps|samples)$/.test(path) });

const html = readFileSync('host/index.html', 'utf8');
const empty = '<meta name="workspace-origin" content="">';
if (!html.includes(empty)) throw new Error('host/index.html has no workspace-origin tag.');
writeFileSync('deploy/host/index.html', html
  .replace(empty, `<meta name="workspace-origin" content="${workspaceOrigin}">`)
  .replace('</body>', '<p><a href="/samples/">Get the test files</a></p>\n</body>'));

const samples = [['letter', 250], ['phone-photo', 250], ['bundle-10p', 1000]];
for (const [name] of samples) cpSync(`tests/generated/${name}.pdf`, `deploy/host/samples/${name}.pdf`);
writeFileSync('deploy/host/samples/index.html', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test files</title><h1>Test files</h1>
${samples.map(([name, kb]) => `<p><a download href="${name}.pdf">${name}.pdf</a>, limit ${kb} KB</p>`).join('\n')}
<p><a href="/">Back to the prototype</a></p></html>
`);

const block = (headers) => ['/*', ...Object.entries(headers).map(([key, value]) => `  ${key}: ${value}`)].join('\n');
const common = { 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' };
writeFileSync('deploy/headers.json', JSON.stringify({
  host: block(common),
  workspace: block({ ...common, ...workspaceHeaders(hostOrigin) }),
}, null, 2));
