import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const files = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));

test('the version is the same everywhere', () => assert.equal(JSON.parse(read('package.json')).version, JSON.parse(read('.claude-plugin/plugin.json')).version));
test('there is nothing to install', () => { const p = JSON.parse(read('package.json')); assert.equal(p.dependencies, undefined); assert.equal(p.devDependencies, undefined); });
test('every file the code asks for is there', () => {
  for (const f of [...files('app'), ...files('lib'), ...files('scripts')].filter((x) => /\.m?js$/.test(x))) for (const [, to] of read(f).matchAll(/from '(\.[^']+)'/g)) assert.ok(fs.existsSync(path.join(ROOT, path.dirname(f), to)), `${f} asks for ${to}`);
});
test('the only web address in the code is this computer', () => {
  const allowed = /^https?:\/\/(127\.0\.0\.1|localhost|www\.w3\.org\/2000\/svg|claude\.ai)/;
  for (const f of [...files('app'), ...files('lib'), ...files('scripts')].filter((x) => /\.(m?js|html|css)$/.test(x))) for (const [u] of read(f).replaceAll('\\', '').matchAll(/https?:\/\/[^\s'"`)]+/g)) assert.match(u, allowed, f);
});
test('each command names itself and points at a script that exists', () => {
  for (const d of fs.readdirSync(path.join(ROOT, 'skills'))) {
    const s = read(`skills/${d}/SKILL.md`);
    assert.match(s, new RegExp(`^---\\nname: ${d}\\ndescription: .+`));
    for (const [, to] of s.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([^"\s]+)/g)) assert.ok(fs.existsSync(path.join(ROOT, 'skills', d, to)), `${d}: ${to}`);
  }
});
