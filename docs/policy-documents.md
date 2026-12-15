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
