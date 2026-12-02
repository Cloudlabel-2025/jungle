import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base = 'https://voyageofwilderness-vow.vercel.app';
const mapping = await readFile('.data/production-runtime-verification/chunk-17.js', 'utf8');
const checks = [];
for (const id of [1574, 3050]) {
  const hash = mapping.match(new RegExp(`${id}:"([a-f0-9]+)"`))?.[1];
  if (!hash) throw Error('Runtime chunk is not present in the deployed manifest');
  const path = `/_next/static/chunks/${id}.${hash}.js`;
  const response = await fetch(base + path, { signal: AbortSignal.timeout(20000) });
  const source = await response.text();
  await writeFile(`.data/production-runtime-verification/runtime-${id}.js`, source);
  checks.push({ path, status: response.status, bytes: source.length,
    helperAsset: source.includes('/vendor/foundation-markup-checks.mjs'),
    requestTimeout: source.includes('No HTTP response within 4 seconds'),
    middlewarePositiveTest: source.includes('owner header reaches the protected route'),
    disconnectedRecovery: source.includes('private runtime disconnected'),
    semanticChecks: source.includes('markup.mjs') });
}
const response = await fetch(base + '/vendor/foundation-markup-checks.mjs', { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
const asset = Buffer.from(await response.arrayBuffer());
await writeFile('.data/production-runtime-verification/deployed-markup.mjs', asset);
const localAsset = await readFile('public/vendor/foundation-markup-checks.mjs');
let firstDifference = 0;
while (firstDifference < Math.min(asset.length,localAsset.length) && asset[firstDifference] === localAsset[firstDifference]) firstDifference++;
const hash = data => createHash('sha256').update(data).digest('hex');
checks.push({ path: '/vendor/foundation-markup-checks.mjs', status: response.status, type: response.headers.get('content-type'), bytes: asset.length,
  matchesTestedAsset: hash(asset) === hash(localAsset),
  firstDifference: firstDifference < asset.length ? { offset: firstDifference, deployed: asset.subarray(Math.max(0,firstDifference-80),firstDifference+120).toString(), local: localAsset.subarray(Math.max(0,firstDifference-80),firstDifference+120).toString() } : null });
await writeFile('.data/production-runtime-verification/confirmed-runtime.json', JSON.stringify(checks,null,2));
console.log(JSON.stringify(checks));
