// Read and write the archive, which is kept in parts (see public/archive-parts.js).
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {joinArchive, splitRecords} from '../public/archive-parts.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const readJson = f => JSON.parse(readFileSync(f, 'utf8'));
export const hashOf = text => createHash('sha256').update(text).digest('hex').slice(0, 12);

export function readArchive(dir = publicDir) {
  const index = readJson(path.join(dir, 'data/archive-index.json'));
  return joinArchive(index, index.parts.map(p => readJson(path.join(dir, 'data', p.file))));
}

export function writeArchive({records, ...head}, dir = publicDir) {
  const data = path.join(dir, 'data'), folder = path.join(data, 'archive');
  mkdirSync(folder, {recursive: true});
  const parts = splitRecords(records).map(({name, records: rows}) => {
    const file = `archive/${name}.json`, text = '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n';
    const at = path.join(data, file);
    if (!existsSync(at) || readFileSync(at, 'utf8') !== text) writeFileSync(at, text);
    return {file, records: rows.length, hash: hashOf(text)};
  });
  // Files of an earlier split that no longer hold any records.
  const keep = new Set(parts.map(p => path.basename(p.file)));
  for (const f of readdirSync(folder)) if (f.endsWith('.json') && !keep.has(f)) rmSync(path.join(folder, f));
  writeFileSync(path.join(data, 'archive-index.json'), JSON.stringify({...head, parts}, null, 1) + '\n');
  // The whole archive in one file, for local tools and for the deployed copy. Not in version control.
  writeFileSync(path.join(data, 'archive.json'), JSON.stringify({...head, records}) + '\n');
  return parts;
}
