import { foundationReference } from '../lib/academy-foundation-project.js';
import { teamFoundationVersion, assignmentRole } from '../lib/academy-foundation.js';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { foundationRuntimeFiles } from '../lib/foundation-runtime-files.js';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
const root = resolve('.data/foundation-runtime-reference');
const dependencies = {};
for (const level of [1, 2]) {
  const work = { assignmentVersion: teamFoundationVersion, enrollmentId: 'runtime-reference-audit', level, slot: 0, taskIndex: 0, seed: 'runtime-reference-audit' };
  work.missionRole = assignmentRole(work);
  const reference = foundationReference(work);
  Object.assign(dependencies, JSON.parse(reference.files['package.json']).dependencies);
  let files = reference.files;
  if (process.argv.includes('--variants') && level === 1) {
    files = { ...files,
      'public/missions/frontend/semantic-camp.html': files['public/missions/frontend/semantic-camp.html'].replace('id="crew-name" name="crewName" required', 'required name="crewName" id="crew-name"'),
      'public/missions/frontend/bootstrap-cards.html': files['public/missions/frontend/bootstrap-cards.html'].replaceAll('col-12 col-md-6', 'col-md-6 col-12'),
      'public/missions/frontend/camp-layout.css': files['public/missions/frontend/camp-layout.css'].replace('gap: 1rem', 'gap: 16px'),
      'public/missions/frontend/browser-events.js': files['public/missions/frontend/browser-events.js'].replace('  return submit;', ''),
    };
  }
  if (process.argv.includes('--runtime')) files = foundationRuntimeFiles(files, { markupSource: await readFile('public/vendor/foundation-markup-checks.mjs', 'utf8') });
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, `level-${level}`, path);
    await mkdir(resolve(target, '..'), { recursive: true });
    await writeFile(target, content);
  }
}
await writeFile(join(root, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }, null, 2));
if (process.argv.includes('--prepare')) { console.log('Authored reference projects prepared; no player code executed.'); process.exit(0); }
for (const level of [1, 2]) {
  const log = await import('node:fs');
  const output = log.openSync(join(root, `level-${level}.log`), 'w');
  const env = Object.fromEntries(['SystemRoot', 'PATH', 'Path', 'TEMP', 'TMP', 'USERPROFILE'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  const child = spawn(process.execPath, ['--test', ...['contracts', 'browser', 'learning', ...(level === 2 ? ['react'] : [])].map(name => `test/${name}.test.js`)], { cwd: join(root, `level-${level}`), env, stdio: ['ignore', output, output], windowsHide: true });
  const timer = setTimeout(() => child.kill(), 45000);
  const code = await new Promise((resolve, reject) => { child.once('exit', resolve); child.once('error', reject); });
  clearTimeout(timer); log.closeSync(output);
  console.log(JSON.stringify({ level, exit: code, log: join(root, `level-${level}.log`) }));
  if (code !== 0) process.exitCode = 1;
}
