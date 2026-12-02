import fs from 'node:fs';
import { foundationFiles, checkFoundation } from '../lib/academy-foundation-project.js';
const data = JSON.parse(fs.readFileSync('.data/premothan-runtime-audit.json', 'utf8'))[0];
const work = data.works.find(row => !row.archivedAt && row.taskIndex === 2);
const path = 'server/missions/backend/express-middleware.js';
const files = foundationFiles(work), original = files[path];
const fixed = original.replaceAll("req.get('owner')", "req.get('x-owner-id')").replace(/return\s*\n\s*res\.status/, 'return res.status');
for (const [name, source] of Object.entries({ saved: original, headerOnly: original.replaceAll("req.get('owner')", "req.get('x-owner-id')"), returnOnly: original.replace(/return\s*\n\s*res\.status/, 'return res.status'), bothFixed: fixed })) {
  const result = checkFoundation(work, { ...files, [path]: source });
  console.log(JSON.stringify({ name, passed: result.passed, errors: result.checks.flatMap(row => row.errors || []).map(row => ({ field: row.field, found: row.details?.found, fix: row.details?.fix })) }));
}
// Review copy only. No player task, result or progress is changed.
fs.writeFileSync('.data/premothan-middleware-correction.js', fixed);
