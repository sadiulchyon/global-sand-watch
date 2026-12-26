# Global record schema (global-v1)

Every record in the site's archive (`public/data/archive/`, listed in `public/data/archive-index.json`) has this shape. Every collection (countries, the Bangladesh and Mekong collections, and the research-literature layer) stores its records directly in this shape in `watches/<id>/archive.json` as `{"schemaVersion": 1, "updated": "YYYY-MM-DD", "records": [...], "sources": [...], "runs": [...]}`.

| Field | Type | Notes |
|---|---|---|
| `gid` | string | Set by the aggregator: `<watch>:<sourceId>`. Not stored in `watches/<id>/archive.json`. |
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
| `siteNotes` | string[] | Some Bangladesh records: site descriptions that used to sit in `rivers` (moved 26 December 2026). |
| `materials` | string[] | `Sand`, `Gravel`, `Stone`, `Soil`, … |
| `topics` | string[] | The watch's own topic labels. |
| `themes` | string[] | Set by the aggregator from `topics`, `materials` and the English title. |
| `summary` | string | English summary following the Bangladesh Sand Watch editorial policy (place, figures, attribution). |
| `abstractEn` | object | Research papers not in English: the abstract in English. `kind` is `translation` (our full translation) or `published` (the journal's own English abstract), both only where the paper's `licence` allows it (CC BY, BY-SA, BY-NC, BY-NC-SA, as listed in OpenAlex), or `summary` (a fuller account in our own words, for all other papers). `text`, `licence`. Shown on the record, searched, and in the CSV; the indexes set by rule do not read it. |
| `hasLocalSummary` | boolean | Legacy field; always false for records kept here. |
| `limitations` | string | Source limits, allegations, translation status, assumptions. |
| `url`, `doi` | string | Original source link; DOI without the `https://doi.org/` prefix. |
| `review` | string | `Accepted` (since 7 December 2026 every record is accepted by the editor). |
| `reviewDetail` | string | How it was reviewed. |
| `collectedAt` | `YYYY-MM-DD` | When the record was collected. |
| `alsoIn` | string[] | Set by the aggregator when another collection files the same URL or DOI. |
| `regions` | string[] | Set by the aggregator: world region(s) of the record's basins (South Asia, Southeast Asia, East Asia, West & Central Asia, Africa, Europe, Americas, Oceania). Empty for global-scope records. |
| `layer` | string | Set by the aggregator: `Watch records` or `Research literature`. |
| `lists` | string[] | Set by the aggregator from `evidenceBase`: the source lists a research record came from (review literature table, review reference lists, UNEP 2022, UNEP 2019, post-review search). Empty for watch records. |
| `stages` | string[] | `Drivers`, `Extent`, `Impacts`, `Management`. Kept if the record supplies them with `frameworkSource`; otherwise set by rule. |
| `domains` | string[] | `Hydrogeomorphic`, `Ecological`, `Socio-economic`. Same rule as `stages`. |
| `frameworkSource` | string | `review table`, `AI agent coding of the abstract`, or `derived` (keyword rules). |
| `benefits` | string[] | Set by the aggregator from the reviewed list `lenses/benefits.json`: kinds of benefit the source reports. Empty for records not yet reviewed. |
| `steps` | string[] | Set by the aggregator for watch records: the enforcement steps the record reports, from Seizure, Arrest, Case or charge, Fine and Conviction or sentence. The first four are read by rule from the English title and summary, sentence by sentence, counting only what is stated as done (`stepsFor` in `scripts/adapters.mjs`); Conviction or sentence comes from the reviewed list `lenses/enforcement.json`. |
| `place` | [lat, lon, level, name] | Set by the aggregator from `lenses/places.json` (watch records only): the admin unit or town the location text names (or, failing that, the place in `lenses/place-hints.json` read from the record's title and summary), matched by `scripts/geo/match_places.py`. Approximate; absent when no place could be matched safely. |
| `impacts` | string[] | Set by the aggregator: reported impacts (erosion, bridges and roads, flooding, water, farmland and homes, fish and wildlife, deaths and injuries) matched by keyword rules over topics and titles. |
| `environments` | string[] | Set by the aggregator: River, Estuary & delta, Coast & sea, Lake & wetland, Land pit, or Not identified. From `siteType` where it names one; otherwise keyword rules over title, topics, location, rivers and materials (a named river counts as River), then the summary. A record can have several. |
| `materialKinds` | string[] | Set by the aggregator: Sand, Gravel (grains over 2 mm, so pebbles, cobbles, shingle and boulders count), or Other or unspecified (aggregates, stone, soil). From the record's own title, summary and topics only (not `materials`), or, where those name neither, from the source page as listed with its words in `lenses/material-confirmed.json`. |
| `unep` | number[] | Set by the aggregator: the six fronts for action (1–6) of UNEP's 2026 *Sand and Sustainability* report, matched by keyword rules. |

Research-literature records (`watches/literature/archive.json`) also carry:

| Field | Type | Notes |
|---|---|---|
| `datePrecision` | `day`, `month`, `year` | Journal metadata often gives only a month or year. The date is stored as the first day of that period and displayed at its real precision. |
| `reported` | object | `amount`, `method`, `area`: extraction figures as reported by the study, from the review table or verbatim from the abstract. |
| `figures` | object[] | Set by the aggregator from `lenses/extraction-figures.json`: the amount field read into separate figures with unit, period and scale (see that file's `fields`). |
| `compoundDrivers` | string | Other human pressures the review table notes for the study site. |
| `evidenceBase` | string[] | Where the source was listed (review table entry, review reference list, UNEP report, OpenAlex search). |
| `evidenceUrl` | string | Page that was read and checked, when it differs from `url`. |

Rules that apply to every watch: keep original titles and dates; never take figures from search snippets; attribute allegations; record a null date rather than invent one; count repeated coverage of one incident as one incident in analysis, not in the archive.
