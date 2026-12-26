// The archive is stored in parts, because GitHub refuses files over 100 MB (split on 26 December 2026).
//   data/archive-index.json       everything except the records, plus `parts`: [{file, records, hash}]
//   data/archive/<name>-<n>.json  the records: a watch with 1,000 or more has its own files, the others are filed by
//                                 world region; at most PART_SIZE records in a file, in ID order, so that an import
//                                 rewrites only the files it touches
// Used by the site and by scripts/archive-data.mjs; scripts/archive_data.py reads the same files for Python.
export const PART_SIZE = 4000, OWN_FILE = 1000;

// The order of the archive: newest first, then by ID.
const ids = new Intl.Collator('en');
export const sortRecords = records => records.sort((a, b) => {
  const x = a.date || '', y = b.date || '';
  return x < y ? 1 : x > y ? -1 : ids.compare(a.gid, b.gid);
});

// Records -> [{name, records}], the files they are kept in.
export function splitRecords(records) {
  const count = new Map(), groups = new Map();
  for (const r of records) count.set(r.watch, (count.get(r.watch) || 0) + 1);
  const slug = s => s.toLowerCase().replace(/[^a-z]+/g, '-');
  for (const r of records) {
    const g = count.get(r.watch) >= OWN_FILE ? r.watch : `other-${slug(r.regions?.[0] || 'world')}`;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(r);
  }
  return [...groups.keys()].sort().flatMap(g => {
    const rows = groups.get(g).sort((a, b) => a.gid < b.gid ? -1 : 1), out = [];
    for (let i = 0; i < rows.length; i += PART_SIZE) out.push({name: `${g}-${out.length + 1}`, records: rows.slice(i, i + PART_SIZE)});
    return out;
  });
}

// Index and part contents -> the whole archive.
export function joinArchive(index, lists) {
  const {parts, ...head} = index;
  return {...head, records: sortRecords(lists.flat())};
}
