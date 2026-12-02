import { writeFile } from 'node:fs/promises';
const base = 'https://voyageofwilderness-vow.vercel.app';
const stamp = Date.now();
const page = await fetch(`${base}/gamer/ide?production_verify=${stamp}`, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
const html = await page.text();
await writeFile('.data/production-runtime-verification/fresh-ide.html', html);
const scripts = [...new Set([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(match => match[1]))];
const records = [{ path: '/gamer/ide', status: page.status, headers: Object.fromEntries(['cache-control','age','x-vercel-cache','cross-origin-opener-policy','cross-origin-embedder-policy'].map(key => [key,page.headers.get(key)])) }];
for (const path of ['/vendor/foundation-markup-checks.mjs', ...scripts.filter(path => /main-app|webpack|3074-|9559-/.test(path))]) {
  const url = new URL(path, base);
  url.searchParams.set('production_verify', stamp);
  const response = await fetch(url, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
  const body = await response.text();
  records.push({ path, status: response.status, type: response.headers.get('content-type'), bytes: body.length, html: /^\s*</.test(body), cache: response.headers.get('x-vercel-cache'), age: response.headers.get('age') });
}
await writeFile('.data/production-runtime-verification/fresh-report.json', JSON.stringify(records,null,2));
console.log(JSON.stringify(records));
