import { readFile, writeFile } from 'node:fs/promises';
const base = 'https://voyageofwilderness-vow.vercel.app';
for (const name of ['ide.html', 'markup.mjs']) {
  const body = await readFile('.data/production-runtime-verification/' + name, 'utf8');
  const scripts = [...body.matchAll(/<script[^>]*src="([^"]+)"/g)].map(match => match[1]);
  console.log(JSON.stringify({ name, title: body.match(/<title>(.*?)<\/title>/)?.[1], scripts, html: /^\s*</.test(body) }));
  if (name !== 'ide.html') continue;
  let index = 0;
  for (const path of [...new Set(scripts)]) {
    const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(20000) });
    const source = await response.text();
    await writeFile(`.data/production-runtime-verification/chunk-${index++}.js`, source);
    console.log(JSON.stringify({ path, status: response.status, bytes: source.length, runtimeHelper: source.includes('foundation-markup-checks'), newRuntime: source.includes('private runtime disconnected'), sourceWarnings: source.includes('return is on a separate line'), webpack: path.includes('webpack'), mappings: path.includes('webpack') ? source.slice(0, 2200) : undefined }));
  }
}
