# Global Sand and Gravel Watch

One searchable archive of source-backed evidence on river sand extraction, by river basin and country. Every record is kept in this repository: country and basin collections that Global Sand and Gravel Watch builds itself, and a worldwide layer of research studies.

Live site: https://sadiulchyon.github.io/global-sand-watch/

| Source | Basin(s) | How it gets here |
|---|---|---|
| **Bangladesh** | Ganges–Brahmaputra–Meghna; SE Bangladesh hill rivers | Hosted here: [data](watches/bangladesh/archive.json) (copied in on 7 December 2026) |
| **Mekong** | Mekong | Hosted here: [data](watches/mekong/archive.json) (copied in on 7 December 2026) |
| **Kenya** | Athi, Tana, Lake Victoria (KE), Rift Valley, Ewaso Ng'iro North, national | Hosted here: [plan](watches/kenya/collection-plan.json), [data](watches/kenya/archive.json) |
| **Rwanda** | Nile and Congo headwaters, national | Hosted here: [plan](watches/rwanda/collection-plan.json), [data](watches/rwanda/archive.json) |
| **Other hosted countries** (India, China, Viet Nam, the Philippines, Indonesia, Malaysia, Singapore, Taiwan, Nepal, Sri Lanka, Pakistan, the United States, Canada, Brazil, Italy, Spain, Portugal, Greece, Nigeria, Ghana, South Africa, Uganda, Tanzania, Cabo Verde, Argentina, Chile, Colombia, Ecuador, Peru, Mexico, Guatemala, Costa Rica, Jamaica, Morocco, Algeria, Mali, Benin, Cameroon, Myanmar, Thailand, and more as they are added) | Their river basins and coasts; see `public/watches.json`. Where the Mekong collection covers part of a country (China, Viet Nam, Myanmar, Thailand), the country collection covers the rest | Hosted here under `watches/<country>/`: seed collections built with [tools/press](tools/press/) |
| **Research literature** | River basins and countries worldwide | Hosted here: [data](watches/literature/archive.json), built with [tools/literature](tools/literature/) (run by hand, not by a workflow) |

Global Sand and Gravel Watch reads nothing from other sites. Every collection lives in this repository under `watches/<id>/`.

## Run locally

Node 22+; the site needs no packages.

```sh
node scripts/sync.mjs     # watches/*/archive.json -> public/data/archive.json
node scripts/check.mjs    # validate registry, archives, adapters, collector helpers
node scripts/serve.mjs    # http://127.0.0.1:4173/
node scripts/build-pages.mjs   # static site in _site/
```

The site (`public/`) is a single page with four views, each with its own address: home (`#/`), archive (`#/archive?q=padma&sort=oldest`, every filter in the address), insights (`#/insights`) and method (`#/method`). Any view opens a record with `record=<global ID>`. Addresses of the earlier sites (`#/map…`, `?q=…`, `?record=…`, `#method` and the like) still open the right view.

- **Home:** the headline and search above the fold, then a sideways strip of field photos and clips (`public/media.json`, files in `public/media/`; the owner's own field work, credited "Global Sand and Gravel Watch field work").
- **Archive:** the world map first (click a country or basin dot to filter; *All evidence / Press & official / Research* and *World / South & Southeast Asia / East Africa / Europe* buttons sit below it), then search (terms combine with AND, OR, NOT, brackets and quotes; `queryTest` in `core.js`) with sort, filters, a CSV download of the records found, results and the basin cards (a whole card opens its records). A zoomed view filters the records to basins in that region and shows as an entry in the region menu; choosing Europe, South Asia or Southeast Asia in the menu zooms the map. The map draws country labels (hidden on phones) and major rivers. `app.js` draws the views, `map.js` the world map, and `core.js` holds the filtering and export helpers shared with `scripts/check.mjs`.

## How it works

- `public/watches.json` is the registry of watches, hosted regions and basins (countries, coverage, map pins, notes).
- `scripts/adapters.mjs` normalises each archive to the [global record schema](docs/record-schema.md). Summaries, dates, figures and review decisions are copied unchanged. It also adds:
  - river-name normalisation for facets (e.g. `Padma River` → `Padma`, `sông Hậu` → `Hau / Bassac`);
  - a small, rule-based **theme** index (12 themes) so basins can be compared;
- Bangladesh records are all accepted. Since 7 December 2026 every other record is accepted too (owner decision). Bangladesh records in the Karnaphuli, Halda, Sangu, Matamuhuri, Bakkhali, Naf and Maheshkhali systems are filed under the SE hill-rivers basin.
- If an archive cannot be parsed, its previous records are kept and it is marked stale.
- Every record gets its world region(s) from its basins (`regions`); the site compares watch records by world region, with the research layer as its own group.
- The same source filed by two collections (same URL or same DOI) is kept in both and linked with `alsoIn`.
- It adds three rule-based indices so collections can be compared: themes, the stages and impact domains of the review below, and the six fronts for action of UNEP's 2026 report (see [Evidence lenses](#evidence-lenses)).

## Hosted regions (Kenya, Rwanda and the countries added since)

Each hosted region has, under `watches/<id>/`:

- `collection-plan.json`: scope, basin areas, counties/districts, rivers, search terms, sources, editorial notes;
- `collector.json`: what the collector uses (basins, admin units, river vocabulary, searches, editorial prompt parts);
- `archive.json`: the region's records in the global schema, source registry and run history;
- `collection-runs/`: the collector's audit logs (source-body hashes, date and figure quotes, outcomes).

Kenya records are filed by the Water Resources Authority basin area of their named river and list the counties they name; Kenya-wide material goes to "Kenya (national scope)".

`collector/collect.mjs` (adapted from the Mekong Sand Watch collector) is run by hand from `.github/workflows/collect.yml` with `region`, `max_records` and `dry_run`. It searches (TinyFish), skips pages that robots.txt closes to `Claude-User`, reads each remaining original page (TinyFish, direct read, then a capped Firecrawl fallback), has Claude draft a record whose date and figure quotes must appear verbatim in the article, and requires a second Claude review before saving. It needs repository secrets `ANTHROPIC_API_KEY` and `TINYFISH_API_KEY` (`FIRECRAWL_API_KEY` optional); without them it fails safely and saves nothing.

## Press collections for more countries

The research layer shows where river sand and gravel mining has been studied. Those countries are the collection list for press and official records: each one becomes a hosted country.

- `tools/press/regions.py` lists the countries: ID prefix, basins, first-level administrative areas, languages, outlets and search terms. A country uses the research layer's basins where they exist, so studies and press reports on the same river share a basin; India is split into the Ganges–Brahmaputra–Meghna, the Indus, the Western Ghats rivers, Godavari–Krishna, Cauvery and Tamil Nadu, Mahanadi and Odisha, and Narmada and Gujarat.
- `tools/press/brief.md` is the brief given to each research agent: scope, hard rules (read the article body, quote the date and every figure verbatim, attribute claims, no paywall-bypass sites) and the output shape.
- Agents write candidate records; `tools/literature/verify.py` re-downloads every page, checks the quoted date and figures, and rejects pages whose own metadata says the article is not free to read or whose publisher's robots.txt closes them to `Claude-User` (that agent's own group, otherwise the `*` group; `tools/press/robots.py` lists them, and names the two public research APIs that are exempt); `tools/press/import_press.py` imports the records that pass, checks that the stated date can be read from the quoted page text, and writes the archive, collector config, collection plan and registry entries. Records taken out with `tools/press/remove.py` are listed in `watches/<id>/removed.json` and are not added again.

```sh
python3 -I tools/literature/verify.py WORKDIR/press/india.json --pages WORKDIR/press/pages --out WORKDIR/press/reports/india.json
python3 -I tools/press/import_press.py . WORKDIR
```

These are seed collections, run by hand with AI agents. They are weighted toward outlets that can be read without a subscription or a browser and every record is accepted by the editor. A nightly run, on trial since December 2026, looks for newly published items: `tools/press/nightly.md`.

## Research literature layer

`watches/literature/archive.json` holds research studies and reports in the global schema, with a few extra fields (`datePrecision`, `stages`, `domains`, `frameworkSource`, `reported`, `evidenceBase`). They come from three places:

1. the literature table of Park et al. (2026), [River Sand and Gravel Mining: Global Drivers, Impacts, and Pathways for Sustainable Management](https://doi.org/10.1029/2024RG000868), *Reviews of Geophysics* (CC BY). The authors' copy of Supplementary Table S1 (14 June 2025, 336 entries) was used. The published review counts 411 works, so sand-mining studies cited in the paper's two reference lists (main text and supporting information) and missing from that copy were added too, without the table's coding. The list may still be incomplete;
2. the reference lists of UNEP's *Sand and Sustainability* reports ([2022](https://unepgrid.ch/en/resource/2022SAND), [2019](https://unepgrid.ch/en/resource/2AD54533)). These include official documents, industry reports, books and press articles, and cover marine aggregates and sand substitutes as well as rivers;
3. an [OpenAlex](https://openalex.org/) title-and-abstract search for studies published since the review's January 2025 cut-off.

How a record is made (scripts in [tools/literature](tools/literature/)):

- `lit_resolve.py` matches each table entry to a DOI in Crossref (title similarity checked) and takes the title, journal, authors and publication date from there. Entries with no confirmed DOI are read from their source page by a research agent instead, or left out.
- `lit_fetch_new.py` and `lit_select_new.py` search OpenAlex, screen for relevance and confirm dates in Crossref.
- `lit_cited.py` reads the DOIs in the review's reference lists, drops works already held and titles that are not about sand or gravel extraction, and fetches abstracts (Crossref, OpenAlex, Semantic Scholar). Works without an abstract are read from their source page by a research agent.
- AI agents write each summary from the abstract (and, for reviewed studies, the table entry). `import_literature.py` rejects any summary containing a number that is not in that text. Full papers are not re-read; every record says what its summary is based on.
- Web-read sources (reports, pages without a DOI) go through `verify.py`, which re-downloads the page and requires the quoted date and every quoted figure to appear in it verbatim.
- Stage and impact-domain coding and reported extraction figures come from the review's table. For post-review studies an agent codes stage and domain from the abstract, and an extraction figure is kept only if it is a verbatim phrase from the abstract.
- Studies are filed under a river basin where the literature is dense and a country group elsewhere (`tools/literature/basins.py`). Global, laboratory and multi-region work goes to `global`, which has no map pin.

Items from the UNEP reference lists that are not about sand or gravel extraction were taken out on 7 December 2026 (logged in `watches/literature/removed.json`).

Rebuild with `python3 -I tools/literature/import_literature.py . WORKDIR`, where `WORKDIR` holds the intermediate files named at the top of that script. Record IDs (`LIT-…`) stay stable across rebuilds. All records are accepted by the editor.

## Evidence lenses

- **Drivers → Extent → Impacts → Management**, and the hydrogeomorphic, ecological and socio-economic impact domains, follow the review above. Research records keep the review's coding (`frameworkSource: "review table"`) or an agent's coding; watch records are indexed by keyword rules (`frameworkSource: "derived"`).
- **Reported impacts** (`impacts`) record what a source says extraction damaged: bank and coastal erosion; bridges, roads and embankments; flooding; water supply and groundwater; farmland and homes; fish and wildlife; deaths and injuries. Matched by keyword rules over topics and titles; indicative only.
- **Reported places** (`place`): watch records are drawn on the archive map at the village, union, commune, sub-district, town or district their location names, matched by name to geoBoundaries (CC BY 4.0) and Natural Earth places by `scripts/geo/match_places.py`. Where the location field is vague, the place read from the record's own title and summary (`lenses/place-hints.json`) is used. Points mark the named unit, not the exact site; records whose place is ambiguous, or that name several places apart, get none. In a selected country, rivers that records name without any place are drawn as dashed lines.
- **Reported benefits** (`benefits`) mark records that report a benefit of extraction (jobs and income, public revenue, construction materials, flood control and desilting, coastal protection with dredged sand, benefit sharing, after-use of mined sites). This is a reviewed list in `lenses/benefits.json`, not a rule: `tools/benefits/candidates.mjs --new` lists candidates, and each is read before it is added.
- **UNEP's six fronts for action** (2026) are matched to records by keyword rules over topics and titles (`unep: [numbers]`). The fronts are the headings in the Executive Summary (p. XIV) of [*Sand and Sustainability: An Essential Resource for Nature and Development*](https://doi.org/10.59117/20.500.11822/49463), which builds on UNEP's ten recommendations of 2022. The index points to relevant evidence. It is not an assessment of any country.
- The site also lists reported extraction volumes with each study's estimation method, and the countries with the most research and no watch.
- Research records can be filtered by the list they came from (`lists`, read from `evidenceBase`): the review's literature table, its reference lists, either UNEP report, or the post-review search.

The rules are in `scripts/adapters.mjs` (`STAGES`, `DOMAINS`, `IMPACTS`, `UNEP_FRONTS`).

## Deployment

`.github/workflows/pages.yml` runs on push and on manual dispatch. Every run rebuilds the archive from this repository, checks it, builds and deploys to GitHub Pages. Settings → Pages → Source is set to **GitHub Actions**.

## Adding a country

- **New country (hosted):** add it to `tools/press/regions.py` (with any new basins), collect candidate records with the brief in `tools/press/brief.md`, verify them and run `tools/press/import_press.py`. The script creates `watches/<id>/` and the registry entries.

## Map data

`public/world-shapes.js` is built by `scripts/map/build-world.py` from Natural Earth 1:110m admin-0 countries v5.1.2 (public domain, checksum-verified). `public/world-rivers.js` is built by `scripts/map/build-rivers.py` from Natural Earth 1:50m rivers and lake centerlines v5.1.2 (public domain, checksum-verified, simplified): the world view draws scalerank 1–3, zoomed views 1–5 plus any smaller river a record names. Basin pins are approximate positions, not basin outlines or extraction sites; country labels are placed in `map.js`.

## Limits

Counts are of sources, not mining incidents. A study and a news report are different kinds of evidence, and the research layer favours well-studied rivers and English-language journals. Coverage is uneven: Bangladesh is the only GBM country covered, the Mekong collection leans toward Viet Nam, Kenya (mostly English-language press, with little from the north and north-east) and Rwanda (mostly Kigali Today and Kinyarwanda press) are agent-collected seed archives. The other hosted countries start from a few dozen sources each at most (some from about ten), which is a small sample of a large press record (India above all), and countries not yet covered show no records. Acceptance is not independent verification.
