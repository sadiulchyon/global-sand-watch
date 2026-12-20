#!/usr/bin/env python3
"""Build lenses/sand-demand.json from the two country tables of the T45 analysis (18 December 2026).

Inputs, in this folder:
  un-minerals-2019-2022.csv  UN SDG 12.2.2 domestic material consumption of non-metallic minerals
                             (UNEP IRP Global Material Flows Database), mean of 2019-2022, with
                             World Bank GDP per person (constant 2015 US$), urban share and population.
  gdp-by-year.csv            World Bank WDI NY.GDP.MKTP.KD (GDP, constant 2015 US$) by year from 2000.
  cement-co2-by-year.csv     Global Carbon Project cement process CO2 (Mt, via Our World in Data co2-data) by year from 2000.
  cement-2019-2023.csv       cement (USGS tonnage, or Global Carbon Project process CO2 x 2.14),
                             mean of 2019-2023, and whether the country has clinker kilns.
Countries over 0.5 million people. Archive record counts are not stored: the site counts them live.

Run: python3 -I scripts/demand/build_demand.py .
"""
import csv, json, sys
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
here = root / 'scripts/demand'

# ISO3 -> the name the archive and the map use, where it differs from the World Bank name.
NAMES = {
    'CIV': 'Ivory Coast', 'COD': 'DR Congo', 'COG': 'Congo', 'CPV': 'Cape Verde', 'EGY': 'Egypt',
    'GMB': 'Gambia', 'IRN': 'Iran', 'KGZ': 'Kyrgyzstan', 'KOR': 'South Korea', 'PRK': 'North Korea',
    'RUS': 'Russia', 'SOM': 'Somalia', 'SRB': 'Republic of Serbia', 'SVK': 'Slovakia', 'SWZ': 'eSwatini',
    'SYR': 'Syria', 'TLS': 'East Timor', 'TUR': 'Turkey', 'VEN': 'Venezuela', 'YEM': 'Yemen',
    'BHS': 'The Bahamas', 'PSE': 'Palestine', 'STP': 'São Tomé and Príncipe', 'TZA': 'Tanzania',
    'USA': 'United States', 'LAO': 'Lao PDR', 'VNM': 'Viet Nam', 'BRN': 'Brunei', 'MKD': 'North Macedonia',
}
# Values the analysis found implausible: kept in the table, left out of fits and the map.
DOUBTFUL = {'MEX': 'The UN figure (86 t a person a year) is about ten times that of similar countries, probably an error in the source data.'}

def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None

out = {}
for r in csv.DictReader(open(here / 'un-minerals-2019-2022.csv', encoding='utf-8')):
    name = NAMES.get(r['iso'], r['name'])
    out[name] = {'iso3': r['iso'], 'gdp': num(r['gdppc']), 'urban': num(r['urban']), 'pop': num(r['pop']),
                 'minerals': num(r['dmc_t'])}
for r in csv.DictReader(open(here / 'cement-2019-2023.csv', encoding='utf-8')):
    name = NAMES.get(r['iso3'], r['country'])
    e = out.setdefault(name, {'iso3': r['iso3'], 'gdp': num(r['gdp_per_person_2015usd']), 'urban': num(r['urban_pct']), 'pop': num(r['population']), 'minerals': None})
    e['cement'] = num(r['cement_t'])
    e['kilns'] = r['no_clinker_kilns'] != 'True'
for name, e in out.items():
    if e['iso3'] in DOUBTFUL:
        e['doubt'] = DOUBTFUL[e['iso3']]
    for k in ('gdp', 'urban'):
        if e.get(k) is not None:
            e[k] = round(e[k], 1)
    for k in ('pop', 'minerals', 'cement'):
        if e.get(k) is not None:
            e[k] = round(e[k])

# Year-by-year series from 2000, for the over-time chart: GDP (US$) and cement (t, process CO2 x 2.14).
FIRST = 2000
CO2_TO_CEMENT = 2.14
byiso = {e['iso3']: e for e in out.values()}
def series(fname, col, scale):
    got = {}
    for r in csv.DictReader(open(here / fname, encoding='utf-8')):
        if r['iso3'] in byiso and num(r[col]) is not None:
            got.setdefault(r['iso3'], {})[int(r['year'])] = num(r[col]) * scale
    return got
for key, got in (('gdpYears', series('gdp-by-year.csv', 'gdp_2015usd', 1)), ('cementYears', series('cement-co2-by-year.csv', 'cement_co2_mt', 1e6 * CO2_TO_CEMENT))):
    for iso, ys in got.items():
        last = max(ys)
        byiso[iso][key] = [float(f'{ys[y]:.3g}') if y in ys else None for y in range(FIRST, last + 1)]

doc = {
    'about': 'Construction-mineral demand by country, for comparison with the archive (T45, 18 December 2026). '
             'Non-metallic minerals are mostly sand, gravel and crushed rock, but also limestone and clay.',
    'sources': {
        'minerals': 'UN SDG indicator 12.2.2, domestic material consumption of non-metallic minerals (UNEP International Resource Panel Global Material Flows Database), tonnes a year, mean of 2019-2022.',
        'cement': 'Cement production: USGS tonnage via Our World in Data where available, otherwise Global Carbon Project cement process CO2 x 2.14 t cement per t CO2 (median USGS/CO2 ratio); tonnes a year, mean of 2019-2023. Counts clinker made in the country, so importers sit too low.',
        'gdp': 'World Bank WDI NY.GDP.PCAP.KD (GDP per person, constant 2015 US$), mean of 2019-2022.',
        'urban': 'World Bank WDI SP.URB.TOTL.IN.ZS (urban population, % of total), mean of 2019-2022.',
        'pop': 'World Bank WDI SP.POP.TOTL, mean of 2019-2022.',
        'gdpYears': 'World Bank WDI NY.GDP.MKTP.KD (GDP, constant 2015 US$), each year from 2000.',
        'cementYears': 'Global Carbon Project cement process CO2 (via Our World in Data co2-data) x 2.14 t cement per t CO2, each year from 2000. Tracks clinker made in the country, so countries that import clinker sit too low.',
    },
    'firstYear': FIRST,
    'concreteFactor': 6.5,
    'countries': dict(sorted(out.items())),
}
dst = root / 'lenses/sand-demand.json'
dst.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(f'{len(out)} countries -> {dst}')
