# Record places

`lenses/places.json` gives watch records an approximate point: the admin unit or town their `location` text names, or,
where that gives none, the place in `lenses/place-hints.json` (the most specific place named in the record's own title and
summary, read record by record on 8 December 2026; every name in it appears in the record, and nothing is added from
outside knowledge). Province merges in Viet Nam (1 July 2025) are mapped to the old provinces in `VN_MERGED`.
It is built by `match_places.py` from two open place lists that are not kept in the repository:

- geoBoundaries simplified boundaries (CC BY 4.0, https://www.geoboundaries.org), reduced to one representative
  point per unit with its province and district names (`admin_points.tsv.gz`: iso3, level, shapeName, shapeID,
  adm1_name, adm2_name, lat, lon). Quoted line breaks in some unit names must be collapsed first.
- Natural Earth 1:10m populated places (public domain), as `populated_places.tsv.gz` with columns name, nameascii,
  namealt, adm0_a3, adm1name, latitude, longitude.

For small island territories geoBoundaries lacks or holds only thinly (French Polynesia, New Caledonia, Cook Islands, Niue,
Wallis and Futuna, Montserrat, the Cayman and British Virgin Islands, Anguilla, Turks and Caicos, Greenland, Kiribati and
others), village names come from Overture Maps divisions (release 2026-11-18, OpenStreetMap data, ODbL; 22 December 2026).

GeoNames and the Wikidata query service are closed to `Claude-User` by robots.txt and are not used.

```sh
python3 -I scripts/geo/match_places.py . GEO_FOLDER --report report.txt
node scripts/sync.mjs && node scripts/check.mjs
```

The matcher prefers no point to a wrong one: a name found in more than one place is used only when the text also
names its district, a record naming places more than 60 km apart gets no point, and a few geoBoundaries layers whose
names do not match their shapes are skipped (`BAD_LAYERS`). Read a sample of the report before committing a new run.

China needs its own check (`place_chn`, 21 December 2026): the lists hold counties but no prefectures, so "Shaowu city,
Nanping prefecture, Fujian" finds no unit holding Shaowu. Where `place()` finds nothing, or finds a point more than 60 km
from it, the matcher takes the most specific county named, kept only if it lies in the province named and in the province
of, and within 200 km of, every city named ("Nanchang reach of the Gan River" counts as Nanchang). Towns and villages are
not in the lists and are never matched to a county of that name; a county it cannot place, two provinces, or more than two
cities named give no point.

Three more rules (21 December 2026). A location naming a district but not its state ("Humboldt County", "Sirmaur
district") is read again with the record's own state or province (`counties`, when it holds one), leaving out parts with
a feature word and keeping the point only if it lies in that state (`place_with_state`); hints are tried before that. A
leading direction word stays when it is part of a unit's name ("East Godavari", "West Garo Hills"). Renamed Indian districts
("Chhatrapati Sambhajinagar", "Ahilyanagar") are in `ALIASES` and shown under the record's name. A "police district" is not
a district.

More rules (22 December 2026). "Sub-division", "sub-district" and "tahasil" are sub-district words, not division or
district. A district name held in several states counts in the state the text names ("Humboldt County, California"). With
a district named, a village or sub-district must lie in that district, not just in the state named with it ("Rajnagar
village, Balasore district, Odisha"). Open sea named by a port or island ("EEZ ... off Yokji Island, Tongyeong") gets no
point. Korean "X County" or "X City" is X-gun or X-si; an Indonesian "district" is a kecamatan, which the lists lack, so
the regency gives the point, and "East Kolaka Regency" is Kolaka Timur (`country_form`). In China a county-level city named
with its prefecture is found even when Natural Earth lists both as towns ("Jinshi, Changde", "Pingdu, Qingdao"). Italy has
its own reading (`place_ita`): a comune counts when it lies near the province named with it, or is the only place named
and its name is held once; more than three comuni, or provinces apart, give no point; a province alone gives its own point.
About 45 more renamed or respelled Indian districts are in `ALIASES`.

## Study sites of the research papers

`lenses/study-sites.json` gives research papers (watches/literature) one or more points: the study sites each names.
`lenses/study-site-hints.json` lists them, read paper by paper from the record's own location, title and summary
(15 December 2026); every part of every site appears in that text. `match_study_sites.py` matches a town or admin unit
with `match_places.place()`, and a lake, delta or bay named as such with Natural Earth 1:10m lakes, geography regions
(deltas) and marine areas (public domain, github.com/nvkelso/natural-earth-vector). A paper that names only whole rivers
gets a point near the middle of each river's line inside the state it names, else its country (level "river, approx.
centre"); for an estuary, delta or coast, the end of the line nearest the coast ("river mouth, approx."). No point for
tributaries or where two rivers of the name lie apart. Lines come from Natural Earth, then, for small rivers, Overture
Maps water (OpenStreetMap, ODbL), read from its public bucket by `overture_rivers.py` (pyarrow and shapely; results
cached in the file given to `--overture`). A paper naming a state or province and nothing smaller gets the centre of
that Natural Earth admin-1 unit (Italian provinces grouped into regions), "state or province, approx. centre".

```sh
python3 -I scripts/geo/match_study_sites.py . GEO_FOLDER NE_FOLDER --report report.txt --overture overture-cache.json   # NE_FOLDER also needs admin_0 countries, admin_1 states, coastline and the river layers
```

## District centres (23 December 2026)

Owner's rule: a watch record that names one or more districts (or counties, regencies) but no single place gets a point at the centre of each district named, up to 12 (`place_districts` in `match_places.py`, written to `lenses/place-districts.json`, level "district"). Every named district must resolve to one unit, or the record gets none. Lists of provinces or states only, China and Indonesia, and records naming one district among a wider region stay unpinned. State centres are not used for watch records. `sync.mjs` merges the points as `place` plus `sites`.

## Overture localities (23 December 2026)

`overture_places.py` gives a point to watch records whose village or town is missing from geoBoundaries and Natural Earth, from Overture Maps divisions (locality and localadmin, release 2026-12-16.0, ODbL). A named place must match a locality in the record's country that lies in a district or state the record also names. Without such context, the locality must be the only one of that name, and its district or state must appear in the record's text. Records naming several places, plural districts or provinces, a stretch between places, or an EEZ get none. Hand-read exclusions are in `EXCLUDE`. Output is `lenses/place-overture.json`, which sync merges after `places.json` and `place-districts.json`. Run it after the matcher with the localities parquet (download steps are in the script's docstring; about 500 MB).

## Places from saved source pages (23 December 2026)

`lenses/place-page-hints.json` lists, for watch records with no point, the most specific place the record's own saved source page names, with the sentence that names it. These were read record by record on the Mac from pages saved during collection, and no page was fetched again. `point` is the match in the place lists, or the district that holds the place. `noPoint` gives the reason a match was refused. Sync uses these points after the other place files.

