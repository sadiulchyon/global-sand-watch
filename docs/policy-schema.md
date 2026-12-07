# Policy comparison schema (policy-v1)

The policy layer compares how countries govern sand and gravel extraction. One file per country, `policy/countries/<id>.json`, named by the country's watch ID in `public/watches.json` where it has one (`viet-nam`, `thailand`), otherwise a lowercase hyphenated country name (`cambodia`, `laos`). `watch` names the archive collection whose records it links to (`mekong` for Cambodia and Laos). The dimensions are defined in `policy/framework.json`. The written report and the site page are both generated from these files; neither is edited by hand.

```json
{
  "schemaVersion": 1,
  "country": "Bangladesh",
  "watch": "bangladesh",
  "scope": "National law; state or provincial rules noted per provision",
  "updated": "YYYY-MM-DD",
  "sources": [ ... ],
  "cells": { "<dimension id>": { ... } }
}
```

## Sources

One entry per legal or official document.

| Field | Notes |
|---|---|
| `sid` | Stable ID, `<ISO3>-P<nn>` (for example `BGD-P01`). Never reused. |
| `title`, `originalTitle` | English title; title as published if not English. |
| `issuer` | Parliament, ministry, regulator or court. |
| `docType` | `Statute`, `Amendment`, `Rules`, `Guideline`, `Order`, `Gazette notice`, `Court judgment`, `Audit`, `Report`. |
| `number` | Official number (for example "Act No. 62 of 2010"), if any. |
| `jurisdiction` | `National`, or the state or province. |
| `date`, `dateKind`, `dateQuote` | Date of enactment, notification or publication; `dateKind` says which; `dateQuote` is copied exactly from the page. `null` and `""` if the page shows none. |
| `status` | `In force`, `Amended`, `Repealed`, `Draft`, `Unknown`. |
| `url`, `evidenceUrl` | Official page or PDF. `evidenceUrl` only when the checked copy differs (an Internet Archive capture of a page that is gone). |
| `language` | Language of the text. |
| `recordId` | The archive record for the same document, if there is one. |
| `host` | Only when the text is read from a non-government host because no government copy is open (owner, 7 December 2026: allowed, labelled): who hosts it and why, starting "NGO-hosted copy:". |

A source that is removed is listed in the country file's `retiredSids` (`{sid, reason}`) so its ID is never reused.

## Cells

One entry per dimension. Every dimension of the framework must be present.

| Field | Notes |
|---|---|
| `status` | `documented`, `partial`, `none` or `unknown` (see `policy/framework.json`). |
| `summary` | English, our own words. Every figure written in digits must appear in a quote of one of the cell's provisions. For `unknown` cells: "I don't know." |
| `provisions` | List of `{sid, pinpoint, quote, translation, point}`: `pinpoint` is the section, rule or page; `quote` is 5 to 60 words copied exactly from the source in its original language; `translation` is English (machine-assisted unless stated); `point` is a one-sentence English statement of what the provision does. |
| `records` | For `enforcement`: archive record IDs (`gid`) that show the provision being applied. |
| `gaps` | What is still unknown. |

## Checks

- `python3 -I tools/policy/check.py` validates every country file against the framework.
- `python3 -I tools/policy/to_candidates.py policy/countries/X.json WORKDIR/policy/X.json` turns each provision into a candidate for `tools/literature/verify.py`, which re-downloads the source, applies robots.txt and paywall rules, and checks the quote and date verbatim. A provision whose check is not `ok` is removed or fixed before commit.
