import {cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {readArchive} from './archive-data.mjs';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, '_site');
// Only this repository's generated build folder is replaced.
rmSync(out, {recursive: true, force: true});
mkdirSync(out, {recursive: true});
cpSync(path.join(root, 'public'), out, {recursive: true, filter: src => !src.endsWith('.DS_Store')});
writeFileSync(path.join(out, '.nojekyll'), '');
// GitHub Pages lets browsers cache files for 10 minutes. Tag the stylesheet and scripts with a hash of their
// contents so a visitor gets the new design as soon as it is deployed, not after the cache runs out.
const assets = readdirSync(out).filter(f => /\.(js|css)$/.test(f));
const hash = createHash('sha256');
for (const f of assets.sort()) hash.update(f).update(readFileSync(path.join(out, f)));
const v = hash.digest('hex').slice(0, 10);
for (const f of assets.filter(f => f.endsWith('.js'))) {
  const file = path.join(out, f);
  writeFileSync(file, readFileSync(file, 'utf8').replace(/(from\s+'\.\/[\w-]+\.js)'/g, `$1?v=${v}'`).replace(/(import\('\.\.?\/[\w./-]+\.js)'\)/g, `$1?v=${v}')`));
}
// Feed updates track actual records, excluding timestamps that change on every rebuild.
const archive = readArchive(out + path.sep);
writeFileSync(path.join(out, 'data/archive.json'), JSON.stringify(archive) + '\n');   // one-file copy, for pages opened before a deploy and for checks
const revision = createHash('sha256').update(JSON.stringify(archive.records)).digest('hex').slice(0, 20);
writeFileSync(path.join(out, 'data/feed-version.json'), JSON.stringify({revision}));
const index = path.join(out, 'index.html');
writeFileSync(index, readFileSync(index, 'utf8')
  .replace('<html ', '<html data-feed-version="' + revision + '" ')
  .replace(/(href|src)="([\w-]+\.(?:css|js))"/g, `$1="$2?v=${v}"`));
console.log('Built Global Sand and Gravel Watch into _site/.');
