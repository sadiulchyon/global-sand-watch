# Global record schema (global-v1)

Every record in `public/data/archive.json` has this shape. Member watches (Bangladesh, Mekong) are mapped into it by adapters in `scripts/adapters.mjs`. Hosted regions (Kenya, Rwanda) and the research-literature layer store their records directly in this shape in `watches/<id>/archive.json` as `{"schemaVersion": 1, "updated": "YYYY-MM-DD", "records": [...], "sources": [...], "runs": [...]}`.

| Field | Type | Notes |
|---|---|---|
| `gid` | string | Set by the aggregator: `<watch>:<sourceId>`. Not needed in member archives. |
| `watch` | string | Set by the aggregator. |
| `sourceId` / `id` | string | Record ID within its watch or region, stable forever (`BSW-…`, `MSW-…`, `KSW-…`, `RSW-…`, `LIT-…`). Hosted archives use `id`. |
| `title` | string | Headline in the original language, as published. |
| `titleEn` | string | English headline; empty if `title` is English. Machine-assisted translations must say so in `limitations`. |
| `publisher`, `authors` | string | |
| `category` | enum | `News`, `Research`, `Official`, `Opinion`, `Project`, `Context`. |
| `date` | `YYYY-MM-DD` or `null` | Publication date found in the article or the publisher's own metadata. Never a retrieval date. |
| `dateKind`, `dateEvidence` | string | e.g. `Published`, `Updated`; where the date was read. |
| `language` | string | Source language. |
| `countries` | string[] | Country names as in `public/watches.json`. |
| `basins` | string[] | Basin IDs from `public/watches.json`. |
| `location` | string | Admin units as stated (county/district, sub-county/sector, ward/cell, village). |
| `counties` | string[] | Hosted regions: first-level admin units named in the source (Kenya counties, Rwanda districts). |
| `studyPeriod` | string | Hosted regions: observation or project period, if stated. |
| `rivers` | string[] | Named rivers, channels, wetlands or lakeshores. Omit when not named. |
| `materials` | string[] | `Sand`, `Gravel`, `Stone`, `Soil`, … |
| `topics` | string[] | The watch's own topic labels. |
| `themes` | string[] | Set by the aggregator from `topics`, `materials` and the English title. |
| `summary` | string | English summary following the Bangladesh Sand Watch editorial policy (place, figures, attribution). |
| `hasLocalSummary` | boolean | A local-language summary exists on the member site. |
| `limitations` | string | Source limits, allegations, translation status, assumptions. |
| `url`, `doi` | string | Original source link; DOI without the `https://doi.org/` prefix. |
| `review` | string | `Accepted by member watch`, `Member review pending`, or for hosted regions `Owner review pending` / `Accepted`. |
| `reviewDetail` | string | How it was reviewed. |
| `collectedAt` | `YYYY-MM-DD` | When the member watch collected it. |
| `alsoIn` | string[] | Set by the aggregator when another collection files the same URL or DOI. |
| `regions` | string[] | Set by the aggregator: world region(s) of the record's basins (South Asia, Southeast Asia, East Asia, West & Central Asia, Africa, Europe, Americas, Oceania). Empty for global-scope records. |
| `layer` | string | Set by the aggregator: `Watch records` or `Research literature`. |
| `lists` | string[] | Set by the aggregator from `evidenceBase`: the source lists a research record came from (review literature table, review reference lists, UNEP 2022, UNEP 2019, post-review search). Empty for watch records. |
| `stages` | string[] | `Drivers`, `Extent`, `Impacts`, `Management`. Kept if the record supplies them with `frameworkSource`; otherwise set by rule. |
| `domains` | string[] | `Hydrogeomorphic`, `Ecological`, `Socio-economic`. Same rule as `stages`. |
| `frameworkSource` | string | `review table`, `AI agent coding of the abstract`, or `derived` (keyword rules). |
| `unep` | number[] | Set by the aggregator: UNEP (2022) recommendations 1–10 matched by keyword rules. |

Research-literature records (`watches/literature/archive.json`) also carry:

| Field | Type | Notes |
|---|---|---|
| `datePrecision` | `day`, `month`, `year` | Journal metadata often gives only a month or year. The date is stored as the first day of that period and displayed at its real precision. |
| `reported` | object | `amount`, `method`, `area`: extraction figures as reported by the study, from the review table or verbatim from the abstract. |
| `compoundDrivers` | string | Other human pressures the review table notes for the study site. |
| `evidenceBase` | string[] | Where the source was listed (review table entry, review reference list, UNEP report, OpenAlex search). |
| `evidenceUrl` | string | Page that was read and checked, when it differs from `url`. |

Rules that apply to every watch: keep original titles and dates; never take figures from search snippets; attribute allegations; record a null date rather than invent one; count repeated coverage of one incident as one incident in analysis, not in the archive.
