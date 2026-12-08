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

GeoNames and the Wikidata query service are closed to `Claude-User` by robots.txt and are not used.

```sh
python3 -I scripts/geo/match_places.py . GEO_FOLDER --report report.txt
node scripts/sync.mjs && node scripts/check.mjs
```

The matcher prefers no point to a wrong one: a name found in more than one place is used only when the text also
names its district, a record naming places more than 60 km apart gets no point, and a few geoBoundaries layers whose
names do not match their shapes are skipped (`BAD_LAYERS`). Read a sample of the report before committing a new run.
