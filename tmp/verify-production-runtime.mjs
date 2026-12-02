import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const base = 'https://voyageofwilderness-vow.vercel.app';
await mkdir('.data/production-runtime-verification', { recursive: true });
for (const path of ['/api/health', '/vendor/foundation-markup-checks.mjs', '/gamer/ide', '/c/chc']) {
  try {
    const response = await fetch(base + path, { signal: AbortSignal.timeout(20000) });
    const body = await response.text();
    const result = { path, status: response.status, url: response.url, type: response.headers.get('content-type'), coep: response.headers.get('cross-origin-embedder-policy'), coop: response.headers.get('cross-origin-opener-policy'), bytes: Buffer.byteLength(body) };
    const file = path === '/gamer/ide' ? 'ide.html' : path === '/c/chc' ? 'chc.html' : path.endsWith('.mjs') ? 'markup.mjs' : 'health.json';
    await writeFile('.data/production-runtime-verification/' + file, body);
    if (path.endsWith('.mjs')) {
      const hash = data => createHash('sha256').update(data).digest('hex');
      result.matchesLocal = hash(body) === hash(await readFile('public/vendor/foundation-markup-checks.mjs'));
    }
    if (path === '/api/health') result.body = body;
    console.log(JSON.stringify(result));
  } catch (error) {
    console.log(JSON.stringify({ path, error: error.name, code: error.cause?.code }));
    process.exitCode = 1;
  }
}
