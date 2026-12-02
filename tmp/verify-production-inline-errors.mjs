import { writeFile } from 'node:fs/promises';
const base = 'https://voyageofwilderness-vow.vercel.app';
const page = await fetch(`${base}/gamer/ide?inline_error_verify=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
const html = await page.text();
const webpack = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(match=>match[1]).find(path=>path.includes('/webpack-'));
if (!webpack) throw Error('Production page did not include its client manifest');
const manifestResponse = await fetch(new URL(webpack,base), { signal: AbortSignal.timeout(20000) });
if (!manifestResponse.ok) { console.log(JSON.stringify({page:page.status,manifest:manifestResponse.status,webpack,ready:false})); process.exit(1); }
const manifest = await manifestResponse.text();
const hash = manifest.match(/1574:"([a-f0-9]+)"/)?.[1];
if (!hash) throw Error('Foundation runtime chunk is not in this deployment');
const path = `/_next/static/chunks/1574.${hash}.js`;
const response = await fetch(base+path,{signal:AbortSignal.timeout(20000)});
const source = await response.text();
const result = {page:page.status,manifest:manifestResponse.status,chunk:path,chunkStatus:response.status,
  inlineCodeErrors:source.includes('Tests found code errors'), fileButton:source.includes('Open '),
  staleErrors:source.includes('These errors are from the previous run'), environmentSeparate:source.includes('environment-error'),
  diagnosticsPanel:source.includes('foundation-runtime-diagnostics'), totals:source.includes('passed')&&source.includes('failed')};
await writeFile('.data/production-runtime-verification/inline-error-client.js',source);
await writeFile('.data/production-runtime-verification/inline-error-result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
