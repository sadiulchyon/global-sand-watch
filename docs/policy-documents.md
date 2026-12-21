# Policy documents (policy-documents-v1)

`policy/documents/<id>.json` lists the primary documents collected on how each country governs sand and gravel extraction: statutes, rules, gazette notices, ministry guidelines, court judgments and audits. `node scripts/build-policy.mjs` turns them into `public/data/policy.json` for the site's Policies page. The comparative analysis built on these documents is kept privately for now (owner, 7 December 2026).

Each file: `{schemaVersion, country, watch, updated, documents: [...], retiredIds: [...]}`. Each document:

| Field | Notes |
|---|---|
| `sid` | Stable ID `<ISO3>-P<nn>`; never reused. Removed IDs are kept in `retiredIds` with the reason. |
| `title`, `originalTitle` | English title; title as published if not English. |
| `issuer`, `docType`, `number`, `jurisdiction` | Who issued it, what kind of document, its official number, national or state. |
| `date`, `dateKind`, `dateQuote` | Date as shown on the page, what it is, and the text it was read from (checked verbatim by `tools/literature/verify.py`). |
| `status` | `In force`, `Amended`, `Repealed`, `Draft` or `Unknown`, as far as was established. |
| `url`, `evidenceUrl`, `language` | Where the text was read. |
| `host` | Set when the text is read from a non-government host because no government copy is open (owner, 7 December 2026), for example a parliamentary monitoring group. Never used for pages closed by robots.txt. |
| `subjects` | Subjects the document was read for, from the provisions quoted from it when the collection was checked (owner, 15 December 2026): `legal_basis`, `licensing`, `extraction_rules`, `assessment`, `monitoring`, `penalties`, `enforcement`, `trade_revenue`, `communities`, `alternatives`. Only the tags are public; the quotes and summaries stay private. |
| `note`, `recordId` | Notes on the copy used; the archive record for the same document. |

Every address was opened, its robots.txt allowed `Claude-User`, and its date and quoted passages were re-checked by the page checker when it was collected.

## Key insights (`policy/insights.json`)

Counts from the private comparison of provisions, shown at the top of the Policies overview (owner, 15 December 2026). It is written by `tools/policy/insights.py` in the private analysis files, never by hand, and merged into `public/data/policy.json` by `scripts/build-policy.mjs`, which checks it against the documents.

- `coverage`: for each subject, the number of countries whose documents answer the question in full (`full`), in part (`part`) or not at all (`notFound`; `none` is for texts that confirm there is no rule). Per-country ratings stay private. `scripts/build-policy.mjs` drops the enforcement question before publishing (owner, 21 December 2026: laws rarely document enforcement in practice; the press records measure it), so the site shows nine.
- `tools`: for each of seven kinds of provision (prison terms, environmental assessment, seizure of equipment, substitutes and recycling, limits on sand exports, electronic tracking, replenishment or sand budget study), the countries in whose documents one was read. The lists were read by hand; re-read them when countries or documents are added. Each has one `example`: a sentence in our own words and the document it comes from.

Labels and sentences are in `public/policy-summary.js`; every number on the page is computed from this file.
