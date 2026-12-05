# Basin vocabulary for the research-literature layer and the row -> basin / country assignment
# for Supplementary Table S1 of Park et al. (2026, Reviews of Geophysics). Assignments are by named river or place.
NEW_BASINS = [
 # id, name, short, region, countries, pin [lon, lat], note
 ('yangtze', 'Yangtze (Chang Jiang)', 'Yangtze', 'East Asia', ['China'], [115.9, 29.6], 'Includes Poyang and Dongting lakes, Lake Taihu and the Han, Jialing and Xiang tributaries.'),
 ('pearl', 'Pearl (Zhujiang)', 'Pearl', 'East Asia', ['China'], [113.4, 22.9], 'Xijiang, Beijiang and Dongjiang, the Pearl River Delta and its estuary.'),
 ('huai', 'Huai (incl. Lake Hongze)', 'Huai', 'East Asia', ['China'], [118.6, 33.3], 'Huai River system, Lake Hongze and the linked canal reaches in northern Jiangsu.'),
 ('cn-national', 'China (national or multi-basin scope)', 'China national', 'East Asia', ['China'], [108.5, 35.0], 'Studies covering several Chinese rivers or China as a whole.'),
 ('jp-rivers', 'Japan rivers', 'Japan', 'East Asia', ['Japan'], [136.6, 36.4], 'Studies of Japanese gravel-bed rivers such as the Tedori.'),
 ('kr-rivers', 'South Korea rivers', 'South Korea', 'East Asia', ['South Korea'], [126.7, 35.0], 'Studies of Korean rivers such as the Yeongsan.'),
 ('tw-rivers', 'Taiwan rivers', 'Taiwan', 'East Asia', ['Taiwan'], [120.4, 23.4], 'Studies of Taiwanese rivers such as the Bachang.'),
 ('red-river', 'Red River (Hong–Thai Binh)', 'Red River', 'Southeast Asia', ['China', 'Viet Nam'], [105.9, 21.0], 'Red (Hong) and Thai Binh systems, including the Da and Cau tributaries and the delta.'),
 ('vn-other', 'Viet Nam: Dong Nai, Vu Gia–Thu Bon and other rivers', 'Viet Nam other', 'Southeast Asia', ['Viet Nam'], [107.9, 14.6], 'Vietnamese rivers outside the Mekong and Red River systems.'),
 ('kh-coastal', 'Cambodia: Koh Kong coastal estuaries', 'Koh Kong', 'Southeast Asia', ['Cambodia'], [103.2, 11.4], 'Estuaries of south-west Cambodia dredged mainly for export sand; outside the Mekong system.'),
 ('irrawaddy', 'Ayeyarwady (Irrawaddy)', 'Ayeyarwady', 'Southeast Asia', ['Myanmar', 'India', 'China'], [95.4, 19.6], 'Ayeyarwady and Chindwin (incl. the Imphal River in Manipur) and the Yangon-area delta rivers.'),
 ('salween', 'Salween (Thanlwin)', 'Salween', 'Southeast Asia', ['Myanmar', 'Thailand', 'China'], [97.7, 17.4], 'Salween River, including the Hpa-An reach.'),
 ('chao-phraya', 'Chao Phraya', 'Chao Phraya', 'Southeast Asia', ['Thailand'], [100.3, 15.4], 'Chao Phraya and Ping rivers.'),
 ('my-rivers', 'Malaysia rivers', 'Malaysia', 'Southeast Asia', ['Malaysia'], [102.0, 4.6], 'Rivers and former mining lakes of Peninsular Malaysia (Selangor, Perak, Pahang, Kelantan).'),
 ('id-rivers', 'Indonesia rivers', 'Indonesia', 'Southeast Asia', ['Indonesia'], [112.0, -7.6], 'Rivers of Java, Sulawesi, Sumatra and Bali, many fed by volcanic sediment.'),
 ('sea-regional', 'Southeast Asia (regional scope)', 'SE Asia regional', 'Southeast Asia', ['Brunei', 'Cambodia', 'Indonesia', 'Lao PDR', 'Malaysia', 'Myanmar', 'Philippines', 'Singapore', 'Thailand', 'Viet Nam', 'East Timor'], [108.0, 6.0], 'Region-wide studies, including the sand trade to Singapore.'),
 ('indus', 'Indus', 'Indus', 'South Asia', ['Pakistan', 'India', 'China', 'Afghanistan'], [72.0, 32.5], 'Indus system, including the Jhelum, Beas and Kabul–Swat tributaries.'),
 ('in-western-ghats', 'India: west-flowing rivers of Kerala and coastal Karnataka', 'Kerala & Karnataka', 'South Asia', ['India'], [76.4, 10.0], 'Short Western Ghats rivers, the Vembanad lake catchment and associated estuaries.'),
 ('in-other', 'India (other rivers and national scope)', 'India other', 'South Asia', ['India'], [78.8, 19.5], 'Peninsular and Rajasthan rivers, and studies covering several Indian basins or the whole country.'),
 ('lk-rivers', 'Sri Lanka rivers', 'Sri Lanka', 'South Asia', ['Sri Lanka'], [80.6, 7.4], 'Kelani, Nilwala, Maha Oya, Deduru Oya, Mahaweli and other Sri Lankan rivers.'),
 ('ir-rivers', 'Iran rivers', 'Iran', 'West Asia', ['Iran'], [50.5, 35.5], 'Rivers of the Lake Urmia, Caspian and Persian Gulf basins.'),
 ('tr-rivers', 'Türkiye rivers', 'Türkiye', 'West Asia', ['Turkey'], [32.5, 40.6], 'Sakarya, Harşit and other Turkish rivers.'),
 ('rhone', 'Rhône and French Alpine rivers', 'Rhône', 'Europe', ['France', 'Switzerland'], [5.0, 44.9], 'Rhône and its Alpine tributaries (Drôme, Arve, Giffre and others).'),
 ('fr-other', 'France: Loire and other rivers and coasts', 'France other', 'Europe', ['France'], [1.0, 47.4], 'French sites outside the Rhône system.'),
 ('it-rivers', 'Italy: Po, north-eastern and Apennine rivers', 'Italy', 'Europe', ['Italy'], [11.6, 45.1], 'Po tributaries, the Piave, Brenta and Tagliamento, and the Arno and other Apennine rivers.'),
 ('ebro', 'Ebro', 'Ebro', 'Europe', ['Spain'], [-0.4, 41.7], 'Ebro and its Pyrenean tributaries.'),
 ('es-other', 'Spain: other rivers', 'Spain other', 'Europe', ['Spain'], [-1.2, 39.6], 'Mediterranean coastal rivers and ephemeral streams, and the Tagus–Jarama.'),
 ('vistula', 'Vistula (Polish Carpathian rivers)', 'Vistula', 'Europe', ['Poland'], [20.1, 49.6], 'Dunajec, Wisłoka and other Carpathian tributaries of the Vistula.'),
 ('danube', 'Danube', 'Danube', 'Europe', ['Hungary', 'Romania', 'Republic of Serbia', 'Germany', 'Austria', 'Slovakia', 'Croatia', 'Bulgaria', 'Moldova', 'Ukraine'], [21.2, 45.3], 'Danube tributaries including the Maros/Mureş, Velika Morava, Prahova and Buzău.'),
 ('gr-rivers', 'Greece rivers', 'Greece', 'Europe', ['Greece'], [22.2, 39.5], 'Pinios and other Greek rivers and torrents.'),
 ('nw-europe', 'North-west Europe: Ems, Rhine and Meuse', 'NW Europe', 'Europe', ['Netherlands', 'Germany', 'Belgium'], [7.1, 53.3], 'Ems estuary, lower Rhine and Meuse tributaries such as the Semois.'),
 ('mississippi', 'Mississippi–Missouri–Ohio–Arkansas', 'Mississippi', 'North America', ['United States'], [-91.2, 35.0], 'Mississippi system, including the Kansas, Arkansas, Allegheny and Wisconsin tributaries.'),
 ('us-pacific', 'United States: Pacific coast rivers', 'US Pacific', 'North America', ['United States'], [-122.0, 40.0], 'Rivers of California, Oregon and Washington.'),
 ('us-gulf', 'United States: Gulf coast rivers', 'US Gulf', 'North America', ['United States'], [-90.9, 30.8], 'Amite, Mobile and Texas rivers draining to the Gulf of Mexico.'),
 ('us-national', 'United States (national or multi-basin scope)', 'US national', 'North America', ['United States'], [-98.5, 39.5], 'Studies covering several US rivers.'),
 ('fraser', 'Fraser', 'Fraser', 'North America', ['Canada'], [-121.9, 49.2], 'Lower Fraser gravel reach, British Columbia.'),
 ('mx-ca-caribbean', 'Mexico, Central America and the Caribbean', 'Mesoamerica & Caribbean', 'Latin America & Caribbean', ['Mexico', 'Guatemala', 'Costa Rica', 'Jamaica'], [-90.5, 16.5], 'Usumacinta, Verde and rivers of Costa Rica and Jamaica.'),
 ('sa-rivers', 'South America: Paraíba do Sul, Cauca, Maipo and others', 'South America', 'Latin America & Caribbean', ['Brazil', 'Colombia', 'Argentina', 'Uruguay', 'Chile', 'Ecuador', 'Peru', 'Bolivia', 'Venezuela', 'Paraguay'], [-55.0, -22.0], 'Studies from rivers across South America.'),
 ('volta', 'Volta', 'Volta', 'West & Central Africa', ['Ghana', 'Burkina Faso', 'Togo', 'Benin', 'Ivory Coast', 'Mali'], [-0.9, 9.4], 'Volta Lake and the White and Black Volta.'),
 ('niger', 'Niger', 'Niger', 'West & Central Africa', ['Mali', 'Guinea', 'Niger', 'Nigeria', 'Benin'], [-7.9, 12.6], 'Niger River, including the Bamako reach.'),
 ('ng-rivers', 'Nigeria rivers', 'Nigeria', 'West & Central Africa', ['Nigeria'], [7.4, 8.6], 'Rivers and streams across Nigeria, from Niger State to the Niger Delta.'),
 ('bj-rivers', 'Benin: Ouémé, Mono and coastal lagoons', 'Benin', 'West & Central Africa', ['Benin'], [2.4, 6.5], 'Estuaries and lagoons of southern Benin.'),
 ('cm-rivers', 'Cameroon rivers', 'Cameroon', 'West & Central Africa', ['Cameroon'], [10.2, 5.7], 'Streams of the Cameroon western highlands and the Wouri estuary.'),
 ('cv-coast', 'Cabo Verde: Santiago Island', 'Cabo Verde', 'West & Central Africa', ['Cape Verde'], [-23.6, 15.1], 'Shore and stream-mouth sand harvesting on Santiago Island.'),
 ('sl-rivers', 'Sierra Leone rivers', 'Sierra Leone', 'West & Central Africa', ['Sierra Leone'], [-13.1, 8.4], 'Orugu River and other streams near Freetown.'),
 ('uk-rivers', 'United Kingdom: Lough Neagh', 'Lough Neagh', 'Europe', ['United Kingdom'], [-6.4, 54.6], 'Lough Neagh in Northern Ireland, where sand is dredged from the lake bed.'),
 ('ru-rivers', 'Russia rivers', 'Russia', 'North & Central Asia', ['Russia'], [85.0, 56.4], 'Tom River in western Siberia, the Neva estuary, and sand extraction and river works elsewhere in Russia.'),
 ('uz-rivers', 'Uzbekistan: Kashkadarya', 'Kashkadarya', 'North & Central Asia', ['Uzbekistan'], [66.0, 38.9], 'Kashkadarya and Guzardarya rivers in southern Uzbekistan.'),
 ('az-rivers', 'Azerbaijan: Goychay', 'Goychay', 'West Asia', ['Azerbaijan'], [47.7, 40.6], 'Goychay River in central Azerbaijan.'),
 ('pt-estuaries', 'Portugal: Tagus and Mondego estuaries', 'Portugal', 'Europe', ['Portugal'], [-8.9, 39.4], 'Dredged reaches of the Tagus and Mondego estuaries.'),
 ('gm-coast', 'The Gambia: coastal and inland sand sites', 'The Gambia', 'West & Central Africa', ['Gambia'], [-16.6, 13.4], 'Coastal and inland sand mining communities in The Gambia.'),
 ('ma-rivers', 'Morocco: Sebou', 'Morocco', 'North Africa', ['Morocco'], [-5.5, 34.3], 'Sebou River.'),
 ('et-rivers', 'Ethiopia: Lake Tana (Blue Nile headwaters)', 'Ethiopia', 'East Africa', ['Ethiopia'], [37.3, 12.0], 'Lake Tana and its tributaries.'),
 ('ug-rivers', 'Uganda: Lake Victoria and Nile wetlands', 'Uganda', 'East Africa', ['Uganda'], [32.0, 0.2], 'Lwera and other wetland and lakeshore sand sites.'),
 ('tz-coastal', 'Tanzania: coastal rivers and shores', 'Tanzania', 'East Africa', ['Tanzania'], [39.2, -6.8], 'Dar es Salaam rivers and the mainland and Zanzibar coasts.'),
 ('limpopo', 'Limpopo', 'Limpopo', 'Southern Africa', ['South Africa', 'Zimbabwe', 'Botswana', 'Mozambique'], [30.1, -22.9], 'Limpopo tributaries in South Africa, including the Nzhelele.'),
 ('za-east-coast', 'South Africa: KwaZulu-Natal and Eastern Cape rivers', 'South Africa east coast', 'Southern Africa', ['South Africa'], [30.9, -29.6], 'Mvoti, Mdloti, Umzimvubu and other east-coast rivers and estuaries.'),
 ('zambezi', 'Zambezi', 'Zambezi', 'Southern Africa', ['Zimbabwe', 'Zambia', 'Mozambique', 'Malawi', 'Angola', 'Namibia', 'Botswana'], [30.6, -17.6], 'Zambezi tributaries, including the Manyame catchment.'),
 ('africa-regional', 'Africa (continental scope)', 'Africa regional', 'Africa', [], [20.0, 2.0], 'Africa-wide studies.'),
 ('au-southeast', 'South-eastern Australia rivers', 'SE Australia', 'Oceania', ['Australia'], [150.6, -33.6], 'Hawkesbury–Nepean, Hunter and Gippsland rivers.'),
 ('nz-rivers', 'New Zealand rivers', 'New Zealand', 'Oceania', ['New Zealand'], [175.3, -37.8], 'Waikato and other New Zealand rivers.'),
 ('global', 'Global, marine and other non-river scope', 'Global', 'Global', [], None, 'Global reviews, multi-country comparisons, laboratory and modelling studies with no single field site, marine and coastal aggregates, and work on alternatives to river sand.'),
]

def span(a, b): return list(range(a, b + 1))
ROW_BASINS = {}
def put(basin, *nums):
    for n in nums:
        for x in (n if isinstance(n, list) else [n]): ROW_BASINS.setdefault(x, []).append(basin)

put('global', 3, 7, 17, 27, 89, 90, 91, 92, 96, span(110, 114), 152, 153, 155, 156, 170, 171, 191, 202, span(207, 211), 245, 271, 292)
put('africa-regional', 1)
put('sa-rivers', 2, 15, 16, 94, 95, 270)
put('au-southeast', 4, 5, 6)
put('gbm', span(8, 12), span(118, 121), 125, 126, 130, 137, 147, 148, 149, 151, 212, 213)
put('bj-rivers', 13)
put('nw-europe', 14)
put('sea-regional', 18, 247)
put('mekong', 19, 20, 22, 23, 24, 25, 26, 87, 88, 190, 265, 293, 294, 295, span(297, 303), span(305, 321), 323, 324, 325, span(328, 335))
put('kh-coastal', 21, 26, 235)
put('cm-rivers', 28, 29)
put('fraser', 30)
put('pearl', 31, 47, 52, 53, 54, 57, 58, 64, 67, 69, 70, 71, 78, 79, 80, 81)
put('yangtze', 32, 33, 35, 36, 38, 39, 40, 41, 43, 44, 45, 48, 49, 50, 56, 59, 60, 61, 62, 63, 64, 65, 66, 68, 72, 73, 74, 75, 76, 77, 83, 84)
put('cn-national', 34, 37, 46, 55, 85)
put('huai', 42, 51, 82, 86)
put('red-river', 87, 88, 304, 326, 327)
put('mx-ca-caribbean', 93, 183, 199, 200)
put('et-rivers', 97)
put('rhone', 98, 100, 102, 103, 104, 105, 106)
put('fr-other', 99, 101)
put('volta', 107, 108, 109)
put('gr-rivers', 115, 230)
put('danube', 116, 117, 229, 230, 231, 234)
put('in-other', 122, 124, 129, 132, 133, 134, 135, 144, 154)
put('in-western-ghats', 123, 131, 136, 138, 139, 140, 142, 143, 145, 146, 150)
put('indus', 127, 141, 222)
put('irrawaddy', 128, 203, 204, 205)
put('my-rivers', 154, span(192, 197))
put('id-rivers', span(157, 167))
put('ir-rivers', 168, 169, 172)
put('it-rivers', span(173, 182), 184)
put('vistula', 184, span(223, 228))
put('jp-rivers', 185, 186, 187)
put('ke-rift-valley', 188)
put('ke-athi', 189)
put('niger', 198)
put('ma-rivers', 201)
put('salween', 206, 235)
put('nz-rivers', 214)
put('ng-rivers', span(215, 221))
put('rw-national', 232)
put('rw-nile', 233)
put('za-east-coast', 236, 239, 240, 241)
put('limpopo', 237, 238, 242, 243, 244)
put('kr-rivers', 246)
put('ebro', 248, 250, 251)
put('es-other', 249, 252, 253, 254, 255, 256)
put('lk-rivers', span(257, 260))
put('tw-rivers', 261)
put('tz-coastal', 262, 263)
put('chao-phraya', 264)
put('tr-rivers', 266, 267, 268)
put('ug-rivers', 269)
put('us-pacific', 272, 276, 277, 282, 283, 284, 285)
put('mississippi', 273, 275, 278, 279, 281, 288, 290, 291)
put('us-national', 274, 286)
put('us-gulf', 280, 287, 289)
put('vn-other', 296, 322)
put('zambezi', 336)

# Countries per row where the table's country cell is not a single clean name.
C = {'Vietnam': 'Viet Nam', 'Laos': 'Lao PDR', 'USA': 'United States', 'Serbia': 'Republic of Serbia', 'Peinsular Malaysia': 'Malaysia'}
ROW_COUNTRIES = {
 1: [], 3: [], 7: [], 14: ['Netherlands', 'Germany'], 17: [], 18: [], 27: [], 87: ['China', 'Cambodia'], 88: ['China', 'Cambodia'], 89: [], 90: [], 91: [], 92: [], 96: [],
 110: [], 111: [], 112: [], 113: [], 114: [], 152: ["India"], 153: [], 170: [], 171: [], 154: ['India', 'Malaysia'], 155: [], 156: [], 183: ['Jamaica', 'Costa Rica'], 184: ['Italy', 'Poland'],
 190: ['Lao PDR', 'Thailand', 'Cambodia', 'Viet Nam'], 191: [], 200: ['Mexico', 'Guatemala'], 202: [], 206: ['Myanmar', 'Thailand'], 207: [], 208: [], 209: [], 210: [], 211: [],
 230: ['Romania', 'Greece'], 231: ['Romania', 'Hungary'], 235: ['Singapore', 'Cambodia', 'Myanmar'], 245: [], 247: [], 265: ['Thailand', 'Lao PDR', 'Cambodia'], 271: [], 292: [], 335: ['Viet Nam', 'Cambodia'],
}
def countries_for(no, cell):
    if no in ROW_COUNTRIES: return ROW_COUNTRIES[no]
    c = ' '.join(cell.split())
    return [C.get(c, c)]


# Post-review studies: agents name a country and river when no vocabulary id fits ("Country: river").
NO_BASIN = {'Cameroon': 'cm-rivers', 'Sierra Leone': 'sl-rivers', 'United Kingdom': 'uk-rivers', 'Russia': 'ru-rivers', 'Uzbekistan': 'uz-rivers',
            'Cape Verde': 'cv-coast', 'Cabo Verde': 'cv-coast', 'Chile': 'sa-rivers', 'Ecuador': 'sa-rivers', 'Peru': 'sa-rivers', 'Bolivia': 'sa-rivers', 'Belgium': 'nw-europe', 'Iran': 'ir-rivers',
            'Azerbaijan': 'az-rivers', 'Portugal': 'pt-estuaries', 'Gambia': 'gm-coast', 'The Gambia': 'gm-coast', 'Kenya': 'ke-national', 'Rwanda': 'rw-national'}
# Country names as drawn on the site's map (Natural Earth names used in public/world-shapes.js).
MAP_NAMES = {**C, 'United States of America': 'United States', 'US': 'United States', 'UK': 'United Kingdom', 'Türkiye': 'Turkey', 'Turkiye': 'Turkey',
             'Lao People\'s Democratic Republic': 'Lao PDR', 'Russian Federation': 'Russia', 'Republic of Korea': 'South Korea', 'Korea': 'South Korea',
             'Côte d\'Ivoire': 'Ivory Coast', 'Cote d\'Ivoire': 'Ivory Coast', 'Democratic Republic of the Congo': 'DR Congo', 'The Netherlands': 'Netherlands',
             'Czech Republic': 'Czechia', 'Burma': 'Myanmar'}
def map_name(c):
    c = ' '.join(str(c).split())
    return MAP_NAMES.get(c, c)

# Basins added when press collections began (tools/press/regions.py). A study filed under a country's catch-all
# basin is moved to one of these when every river it names belongs there, so studies and press reports on the
# same river meet in one basin.
CATCH_ALL = {'in-other', 'ng-rivers'}
RIVER_BASIN = {
 'Narmada': 'in-narmada-west', 'Tapi': 'in-narmada-west', 'Sabarmati': 'in-narmada-west', 'Mahi': 'in-narmada-west', 'Luni': 'in-narmada-west',
 'Godavari': 'in-godavari-krishna', 'Krishna': 'in-godavari-krishna', 'Tungabhadra': 'in-godavari-krishna', 'Bhima': 'in-godavari-krishna', 'Penna': 'in-godavari-krishna',
 'Cauvery': 'in-cauvery-south', 'Kaveri': 'in-cauvery-south', 'Kollidam': 'in-cauvery-south', 'Palar': 'in-cauvery-south', 'Vaigai': 'in-cauvery-south', 'Thamirabarani': 'in-cauvery-south',
 'Mahanadi': 'in-mahanadi-east', 'Brahmani': 'in-mahanadi-east', 'Baitarani': 'in-mahanadi-east', 'Subarnarekha': 'in-mahanadi-east',
 'Langkaih': 'gbm', 'Benue': 'niger', 'Niger': 'niger', 'Omambala': 'niger', 'Anambra': 'niger',
}
# Regional groups of the research layer, and the country basins that press collections add inside them.
REGIONAL = {'sa-rivers', 'mx-ca-caribbean'}
COUNTRY_BASIN = {'Brazil': 'br-rivers', 'Argentina': 'ar-rivers', 'Chile': 'cl-rivers', 'Colombia': 'co-rivers', 'Ecuador': 'ec-rivers', 'Peru': 'pe-rivers',
                 'Mexico': 'mx-rivers', 'Guatemala': 'gt-rivers', 'Costa Rica': 'cr-rivers', 'Jamaica': 'jm-rivers'}
def refile(basins, rivers, countries=()):
    targets = {RIVER_BASIN.get(r) for r in rivers}
    if rivers and set(basins) <= CATCH_ALL and len(targets) == 1 and None not in targets: return [targets.pop()]
    if len(countries) == 1 and basins and set(basins) <= REGIONAL and countries[0] in COUNTRY_BASIN: return [COUNTRY_BASIN[countries[0]]]
    return basins
