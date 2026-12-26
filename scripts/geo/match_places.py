#!/usr/bin/env python3
"""Place each watch record at the most specific named place in its `location` text.

Inputs (not in the repository; see scripts/geo/README.md):
  GEO/admin_points.tsv.gz      geoBoundaries admin units (CC BY 4.0): iso3, level, shapeName, shapeID, adm1_name,
                               adm2_name, lat, lon (a representative point inside each unit)
  GEO/populated_places.tsv.gz  Natural Earth populated places (public domain)
Output: lenses/places.json  {gid: [lat, lon, level, matched name]}  and a report for review.

Usage: python3 -I scripts/geo/match_places.py REPO GEO [--report FILE]
Also reads lenses/place-hints.json (place read from each record's title and summary) where the location field gives no point.

Rules, chosen to prefer no point over a wrong one:
- Only names in the record's own country are considered.
- The location text is split at commas and semicolons; each part is cleaned of admin words (village, district...).
- Parts are tried from the most specific (first) to the broadest. A name that occurs more than once in the country
  is used only if another part of the text names its province or district, or if all its occurrences lie within
  40 km of each other. When the text names a province or district, every candidate must lie inside it.
- Province-level (ADM1) matches are kept only where provinces are small (Mekong countries and a few others).
- A name that is also a district means the district. A record naming places more than 60 km apart gets no point.
"""
import gzip, json, math, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path

ISO3 = {
 'Afghanistan':'AFG','Albania':'ALB','Algeria':'DZA','Angola':'AGO','Argentina':'ARG','Armenia':'ARM','Australia':'AUS',
 'Azerbaijan':'AZE','Bahrain':'BHR','Bangladesh':'BGD','Barbados':'BRB','Belgium':'BEL','Belize':'BLZ','Benin':'BEN',
 'Bhutan':'BTN','Bolivia':'BOL','Bosnia and Herzegovina':'BIH','Botswana':'BWA','Brazil':'BRA','Bulgaria':'BGR',
 'Burkina Faso':'BFA','Burundi':'BDI','Cambodia':'KHM','Cameroon':'CMR','Canada':'CAN','Cape Verde':'CPV',
 'Central African Republic':'CAF','Chad':'TCD','Chile':'CHL','China':'CHN','Colombia':'COL','Congo':'COG',
 'Costa Rica':'CRI','Croatia':'HRV','Cuba':'CUB','DR Congo':'COD','Djibouti':'DJI','Dominica':'DMA',
 'Dominican Republic':'DOM','East Timor':'TLS','Ecuador':'ECU','El Salvador':'SLV','Ethiopia':'ETH','Fiji':'FJI',
 'France':'FRA','Gabon':'GAB','Gambia':'GMB','Georgia':'GEO','Germany':'DEU','Ghana':'GHA','Greece':'GRC',
 'Grenada':'GRD','Guatemala':'GTM','Guinea':'GIN','Guyana':'GUY','Haiti':'HTI','Honduras':'HND','Hungary':'HUN',
 'India':'IND','Indonesia':'IDN','Iran':'IRN','Iraq':'IRQ','Italy':'ITA','Ivory Coast':'CIV','Jamaica':'JAM',
 'Japan':'JPN','Kazakhstan':'KAZ','Kenya':'KEN','Kiribati':'KIR','Kosovo':'XKX','Kuwait':'KWT','Kyrgyzstan':'KGZ',
 'Lao PDR':'LAO','Lebanon':'LBN','Lesotho':'LSO','Liberia':'LBR','Madagascar':'MDG','Malawi':'MWI','Malaysia':'MYS',
 'Maldives':'MDV','Mali':'MLI','Mauritania':'MRT','Mauritius':'MUS','Mexico':'MEX','Mongolia':'MNG','Montenegro':'MNE',
 'Morocco':'MAR','Mozambique':'MOZ','Myanmar':'MMR','Namibia':'NAM','Nepal':'NPL','Netherlands':'NLD',
 'New Zealand':'NZL','Niger':'NER','Nigeria':'NGA','North Korea':'PRK','North Macedonia':'MKD','Oman':'OMN',
 'Pakistan':'PAK','Panama':'PAN','Paraguay':'PRY','Peru':'PER','Philippines':'PHL','Poland':'POL','Portugal':'PRT',
 'Qatar':'QAT','Republic of Serbia':'SRB','Romania':'ROU','Russia':'RUS','Rwanda':'RWA','Saint Kitts and Nevis':'KNA',
 'Saint Lucia':'LCA','Saint Vincent and the Grenadines':'VCT','Samoa':'WSM','Saudi Arabia':'SAU','Senegal':'SEN',
 'Seychelles':'SYC','Sierra Leone':'SLE','Singapore':'SGP','Somaliland':'SOM','South Africa':'ZAF','South Korea':'KOR',
 'South Sudan':'SSD','Spain':'ESP','Sri Lanka':'LKA','Suriname':'SUR','Taiwan':'TWN','Tajikistan':'TJK',
 'Tanzania':'TZA','Thailand':'THA','Togo':'TGO','Trinidad and Tobago':'TTO','Turkey':'TUR','Tuvalu':'TUV',
 'Uganda':'UGA','Ukraine':'UKR','United Arab Emirates':'ARE','United Kingdom':'GBR','United States':'USA',
 'Uruguay':'URY','Uzbekistan':'UZB','Vanuatu':'VUT','Viet Nam':'VNM','Zambia':'ZMB','Zimbabwe':'ZWE',
 'Austria':'AUT','Comoros':'COM','Czechia':'CZE','Denmark':'DNK','eSwatini':'SWZ','Ireland':'IRL','Latvia':'LVA',
 'Lithuania':'LTU','Moldova':'MDA','São Tomé and Príncipe':'STP','Slovakia':'SVK','Slovenia':'SVN','Sweden':'SWE',
 'Switzerland':'CHE',
 # 22 December 2026
 'Antigua and Barbuda':'ATG','The Bahamas':'BHS','Bahamas':'BHS','Belarus':'BLR','Brunei':'BRN','Cyprus':'CYP','Egypt':'EGY','Equatorial Guinea':'GNQ',
 'Eritrea':'ERI','Estonia':'EST','Finland':'FIN','Greenland':'GRL','Guinea-Bissau':'GNB','Iceland':'ISL','Israel':'ISR','Jordan':'JOR',
 'Libya':'LBY','Luxembourg':'LUX','Malta':'MLT','Marshall Islands':'MHL','Micronesia':'FSM','Nauru':'NRU','Nicaragua':'NIC','Norway':'NOR',
 'Palau':'PLW','Palestine':'PSE','Papua New Guinea':'PNG','Solomon Islands':'SLB','Somalia':'SOM','Sudan':'SDN','Syria':'SYR','Tonga':'TON',
 'Tunisia':'TUN','Turkmenistan':'TKM','Venezuela':'VEN','Yemen':'YEM','French Polynesia':'PYF','New Caledonia':'NCL','Cook Islands':'COK',
 'Niue':'NIU','Wallis and Futuna':'WLF','Montserrat':'MSR','Cayman Islands':'CYM','British Virgin Islands':'VGB','Anguilla':'AIA',
 'Turks and Caicos Islands':'TCA'}

ADMIN_WORDS = r"""village|villages|union|unions|upazila|upazilas|district|districts|division|divisions|province|provinces|
 commune|communes|ward|wards|county|counties|sub-county|subcounty|sub county|sub-counties|constituency|tehsil|tehsils|tahasil|tahsil|taluka|taluk|
 mandal|block|blocks|municipality|municipalities|region|regions|state|sector|sectors|cell|cells|zone|locality|prefecture|regency|
 kabupaten|kecamatan|desa|barangay|moo|mouza|thana|police station|gram|panchayat|parish|department|departement|governorate|wilaya|
 oblast|rayon|raion|subdistrict|sub-district|quarter|neighbourhood|neighborhood|settlement|hamlet|lga|local government area|
 area|areas|tinh|huyen|xa|thanh pho|phuong|amphoe|tambon|khet|srok|khum|lga|arrondissement|comuna|municipio|freguesia|concelho|
 township|townships|sub-location|sub location|sublocation|location|subdivision|sangkat|tract|lgas|lcda|divisional secretariat|vdc|
 autonomous|community|enclave|hamlets|sitio|barangays|police|tp"""
ADMIN_RE = re.compile(r'\b(' + '|'.join(w.strip() for w in ADMIN_WORDS.split('|') if w.strip()) + r')\b')
# Words that turn a gazetteer name into a different unit than the bare name: "Kitui Rural", "Netrokona Sadar", "Batangas City".
SUFFIX_RE = re.compile(r'\b(sadar|rural|urban|city|town|municipal|municipality|m corp|corp|metropolitan|cb|np|nn|np|m|ct|og|tp)\b')
SKIP_RE = re.compile(r'\b(national|nationwide|countrywide|various|several|unspecified|not named|not stated|offshore|coasts?|coastline|beach(es)?|bridges?|rivers?|delta|deltas|lakes?|seas?|islands?|islets?|basins?|channels?|estuar(y|ies)|bay|bays|gulf|mines?|quarr(y|ies)|plants?|pits?|ghats?|roads?|highways?|expressways?|ports?|dams?|reservoirs?|forests?|parks?|reserves?|wetlands?|marsh(es)?|waters|watershed|sanctuary|creek|canal|stream|tributar(y|ies)|floodplain|legislature|assembly|ministry|office|court|headquarters)\b')
# Unit names in these geoBoundaries layers do not match their shapes (checked against Natural Earth towns), so they are not used.
BAD_LAYERS = {('BFA', 'ADM3'), ('COG', 'ADM2'), ('NAM', 'ADM2'), ('MDG', 'ADM4'),
              # letters with diacritics lost in the source ("Kri63nky", "Doln  Srnie"), checked 9 December 2026
              ('CZE', 'ADM3'), ('CZE', 'ADM4'), ('SVK', 'ADM3'), ('SVK', 'ADM4')}
# Countries whose first-level units are small enough to stand for a place (provinces of the Mekong countries).
ADM1_OK = {'VNM', 'KHM', 'LAO', 'THA', 'RWA', 'BDI', 'SLV', 'LKA', 'CZE', 'NRU', 'PLW', 'TON', 'COM'}
# "Olomouc region" means the region (kraj), which the place lists name differently from its capital city's district.
REGION_ALIASES = {'CZE': {'usti nad labem': 'ustecky kraj', 'hradec kralove': 'kralovehradecky kraj', 'pardubice': 'pardubicky kraj',
    'liberec': 'liberecky kraj', 'olomouc': 'olomoucky kraj', 'zlin': 'zlinsky kraj', 'south moravia': 'jihomoravsky kraj',
    'south moravian': 'jihomoravsky kraj', 'brno': 'jihomoravsky kraj', 'central bohemia': 'stredocesky kraj', 'central bohemian': 'stredocesky kraj',
    'plzen': 'plzensky kraj', 'pilsen': 'plzensky kraj', 'south bohemia': 'jihocesky kraj', 'south bohemian': 'jihocesky kraj',
    'vysocina': 'kraj vysocina', 'moravian-silesian': 'moravskoslezsky kraj', 'ostrava': 'moravskoslezsky kraj', 'karlovy vary': 'karlovarsky kraj'}}
FAR_KM, HOMONYM_KM = 60, 40
# Small island territories: a village name needs no district beside it.
SMALL_ISLANDS = {'PYF', 'COK', 'NIU', 'WLF', 'MSR', 'CYM', 'VGB', 'AIA', 'TCA', 'NRU', 'PLW', 'KIR', 'TUV', 'TON'}
# Place names in these countries have one spelling, so the spelling-tolerant key is not used ("Charlestown" is not "Charleston").
EXACT_SPELLING = {'USA', 'GBR', 'CAN', 'AUS', 'NZL', 'IRL'}
# Points found wrong when samples of a run were read by hand (run 3, 8 December 2026). Add to this list, never edit points.
REVIEWED_WRONG = {  # first lines: 26 December 2026, a sweep of points against the stated province
                  'north-korea:PRK-004', 'russia:RUS-024', 'el-salvador:SLV-017', 'ethiopia:ETH-016', 'ethiopia:ETH-017',
                  'burundi:BDI-035', 'nepal:NPL-189', 'nepal:NPL-233', 'uzbekistan:UZB-014', 'uzbekistan:UZB-017',
                   # 23 December 2026: first six lines, namesakes, offshore sites or a distant centre
                  'argentina:ARG-107', 'peru:PER-102', 'canada:CAN-104', 'canada:CAN-107', 'canada:CAN-110',
                  'brazil:BRA-408', 'brazil:BRA-433', 'argentina:ARG-084',
                  'costa-rica:CRI-096', 'costa-rica:CRI-047', 'canada:CAN-069', 'united-states:USA-814', 'brazil:BRA-359',
                  'argentina:ARG-068', 'brazil:BRA-281', 'india:IND-7342', 'india:IND-7352', 'poland:POL-052',
                  'south-korea:KOR-185', 'south-korea:KOR-189', 'south-korea:KOR-194', 'south-korea:KOR-196', 'south-korea:KOR-198', 'south-korea:KOR-199',
                  'taiwan:TWN-308', 'taiwan:TWN-309', 'taiwan:TWN-310', 'taiwan:TWN-285', 'taiwan:TWN-288', 'taiwan:TWN-292',
                  'taiwan:TWN-295', 'taiwan:TWN-296', 'mekong:MSW-2152', 'italy:ITA-233', 'india:IND-6216', 'bangladesh:BSW-b32c066de7a3f2c2',
                  'japan:JPN-056', 'japan:JPN-060', 'india:IND-5596', 'japan:JPN-046', 'united-states:USA-631', 'united-states:USA-652', 'india:IND-5748', 'india:IND-5768', 'india:IND-5829',
                  'india:IND-5873', 'india:IND-5777', 'canada:CAN-057', 'canada:CAN-058', 'chile:CHL-144', 'mexico:MEX-133', 'france:FRA-225',
                  'italy:ITA-212', 'south-korea:KOR-158', 'south-korea:KOR-160', 'south-korea:KOR-161', 'viet-nam:VNM-364', 'viet-nam:VNM-365',
                  'united-states:USA-240', 'china:CHN-1212', 'india:IND-4287', 'india:IND-4223', 'india:IND-2491', 'china:CHN-1254', 'brazil:BRA-225', 'dominican-republic:DOM-007', 'viet-nam:VNM-162', 'india:IND-582', 'mekong:MSW-934', 'bangladesh:BSW-a46fd83725401c48', 'india:IND-649', 'jamaica:JAM-009',
                  'bangladesh:BSW-bdb198762c8e0ec6', 'mekong:MSW-190', 'liberia:LBR-014',
                  # run 4 (8 December 2026): several places or a river name read as one place
                  'bangladesh:BSW-8299ef20a8cc5fa3', 'guinea:GIN-023', 'dominican-republic:DOM-016', 'mekong:MSW-1809',
                  'mekong:MSW-1983', 'mekong:MSW-584', 'mexico:MEX-026', 'morocco:MAR-007', 'morocco:MAR-012', 'morocco:MAR-049',
                  'morocco:MAR-050', 'philippines:PHL-031', 'viet-nam:VNM-012', 'viet-nam:VNM-019', 'united-states:USA-188',
                  'mekong:MSW-566', 'indonesia:IDN-041',
                  # 22 December 2026: several places far apart, or several sub-districts read as one of them
                  'belarus:BLR-006', 'tunisia:TUN-001', 'finland:FIN-005', 'north-korea:PRK-010', 'india:IND-3501', 'united-states:USA-470',
                  'indonesia:IDN-169', 'italy:ITA-148', 'india:IND-2498', 'india:IND-2745', 'india:IND-2420',
                  'south-korea:KOR-099', 'india:IND-2407', 'mekong:MSW-942',
    'india:IND-6903', 'india:IND-6909', 'india:IND-6977', 'morocco:MAR-178', 'senegal:SEN-053', 'uzbekistan:UZB-077',   # round of 23 December 2026: wrong namesake, or several places
    'south-korea:KOR-262', 'south-korea:KOR-263', 'south-korea:KOR-264', 'south-korea:KOR-257', 'south-korea:KOR-256', 'bangladesh:BSW-407f74f307023857', 'india:IND-7363',   # round 5: offshore sites or a wrong namesake
    'china:CHN-2399', 'georgia:GEO-210', 'indonesia:IDN-487', 'japan:JPN-086', 'japan:JPN-096', 'japan:JPN-097', 'japan:JPN-099', 'japan:JPN-100', 'kazakhstan:KAZ-059', 'singapore:SGP-031', 'south-korea:KOR-286', 'south-korea:KOR-293', 'uzbekistan:UZB-099', 'viet-nam:VNM-537',   # 24 December 2026, Asia round: offshore sites, or several places far apart
}
# Current or common names that the place lists hold under an older spelling (checked against the lists, 8 December 2026).
ALIASES = {
 'BLR': {'mozyr': 'mazyr'}, 'SAU': {'al-makhwah': 'al mukhwah', 'makhwah': 'al mukhwah', 'muzahimiyah': 'al muzahimiyah'},
 'PYF': {'paopao': 'pao pao'},
 'BGD': {'bogura': 'bogra', 'moulvibazar': 'maulvibazar', 'chattogram': 'chittagong', 'cumilla': 'comilla', 'jashore': 'jessore',
         'barishal': 'barisal', 'chapainawabganj': 'nawabganj', 'chapai nawabganj': 'nawabganj'},
 'IND': {'trichy': 'tiruchirappalli', 'narmadapuram': 'hoshangabad', 'keonjhar': 'kendujhar', 'burdwan': 'barddhaman',
         'bardhaman': 'barddhaman', 'kutch': 'kachchh', 'prayagraj': 'allahabad', 'balasore': 'baleshwar', 'belagavi': 'belgaum',
         'kalaburagi': 'gulbarga', 'shivamogga': 'shimoga', 'mysuru': 'mysore', 'ballari': 'bellary', 'tumakuru': 'tumkur',
         'gurugram': 'gurgaon', 'balodabazar-bhatapara': 'baloda bazar', 'balodabazar': 'baloda bazar',
         # renamed or respelled districts (checked against the lists, 21 December 2026)
         'chhatrapati sambhajinagar': 'aurangabad', 'sambhajinagar': 'aurangabad', 'ahilyanagar': 'ahmadnagar',
         'ahmednagar': 'ahmadnagar', 'nellore': 'sri potti sriramulu nellore', 'spsr nellore': 'sri potti sriramulu nellore',
         'narsinghpur': 'narsimhapur', 'botad': 'batod', 'pauri garhwal': 'garhwal', 'pauri': 'garhwal', 'darjeeling': 'darjiling',
         'chhota udepur': 'chhota udaipur', 'gondia': 'gondiya', 'yadadri bhuvanagiri': 'yadadri bhongiri',
         'yadadri-bhuvanagiri': 'yadadri bhongiri', 'jayashankar bhupalpally': 'jayashankar', 'nuh': 'mewat',
         'ayodhya': 'faizabad', 'dang': 'the dangs', 'bhadohi': 'sant ravidas nagar', 'sribhumi': 'karimganj',
         # 22 December 2026
         'shravasti': 'shrawasti', 'kasganj': 'kanshiram nagar', 'cooch behar': 'koch bihar', 'purba bardhaman': 'barddhaman',
         'east champaran': 'purba champaran', 'sps nellore': 'sri potti sriramulu nellore', 'east singhbhum': 'purbi singhbhum',
         'anantapuramu': 'anantapur', 'ysr kadapa': 'kadapa', 'unakoti': 'unokoti', 'sepahijala': 'sipahijula',
         'koderma': 'kodarma', 'purnea': 'purnia', 'mehsana': 'mahesana', 'dahod': 'dohad', 'lakhimpur kheri': 'kheri',
         'mohali': 'sahibzada ajit singh nagar', 'sas nagar': 'sahibzada ajit singh nagar',
         # 22 December 2026, T65
         'ropar': 'rupnagar', 'tiruchy': 'tiruchirappalli', 'badwani': 'barwani', 'rajamahendravaram': 'rajahmundry',
         'west champaran': 'pashchim champaran', 'jalore': 'jalor', 'raigad': 'raigarh', 'dholpur': 'dhaulpur',
         'bhadradri kothagudem': 'bhadradri', 'bhadradri-kothagudem': 'bhadradri', 'amroha': 'jyotiba phule nagar',
         'jajpur': 'jajapur', 'budgam': 'badgam', 'vijayapura': 'bijapur', 'west singhbhum': 'pashchimi singhbhum',
         'jogulamba gadwal': 'jogulamba', 'ferozepur': 'firozpur', 'south dinajpur': 'dakshin dinajpur',
         'dantewada': 'dakshin bastar dantewada', 'beed': 'bid', 'chittorgarh': 'chittaurgarh',
         'kumuram bheem asifabad': 'komaram bheem', 'nabarangpur': 'nabarangapur', 'baloda bazar-bhatapara': 'baloda bazar',
         'howrah': 'haora', 'west midnapore': 'paschim medinipur', 'sivagangai': 'sivaganga', 'chhotaudepur': 'chhota udaipur',
         'paschim bardhaman': 'paschim barddhaman', 'nawanshahr': 'shahid bhagat singh nagar', 'sonepat': 'sonipat',
         'angul': 'anugul', 'badaun': 'budaun', 'malda': 'maldah', 'tiruvallur': 'thiruvallur', 'shamli': 'samli',
         'villupuram': 'viluppuram', 'tirupattur': 'tirupathur', 'kanker': 'uttar bastar kanker', 'bengaluru urban': 'bangalore',
         'bangalore urban': 'bangalore', 'balrampur-ramanujganj': 'balrampur', 'balrampur ramanujganj': 'balrampur'},
}
# Viet Nam merged its provinces on 1 July 2025 (63 to 34). The place lists hold the old provinces, so a new province
# stands for all the old ones merged into it (Government of Viet Nam, en.baochinhphu.vn, 15 April 2025).
VN_MERGED = {'tuyen quang': ['ha giang'], 'lao cai': ['yen bai'], 'thai nguyen': ['bac kan'], 'phu tho': ['vinh phuc', 'hoa binh'],
 'bac ninh': ['bac giang'], 'hung yen': ['thai binh'], 'hai phong': ['hai duong'], 'ninh binh': ['ha nam', 'nam dinh'],
 'quang tri': ['quang binh'], 'da nang': ['quang nam'], 'quang ngai': ['kon tum'], 'gia lai': ['binh dinh'], 'khanh hoa': ['ninh thuan'],
 'lam dong': ['dak nong', 'binh thuan'], 'dak lak': ['phu yen'], 'ho chi minh': ['ba ria-vung tau', 'ba ria vung tau', 'binh duong'],
 'dong nai': ['binh phuoc'], 'tay ninh': ['long an'], 'can tho': ['soc trang', 'hau giang'], 'vinh long': ['ben tre', 'tra vinh'],
 'dong thap': ['tien giang'], 'ca mau': ['bac lieu'], 'an giang': ['kien giang']}
DIRECTION_ONLY = re.compile(r'^(north|south|east|west|northern|southern|eastern|western|central|upper|lower|n|s|e|w)( ?(east|west))?$')

def norm(s):
    s = unicodedata.normalize('NFKD', s.replace('đ', 'd').replace('Đ', 'D').replace('ð', 'd').replace('Ð', 'D'))
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r"[^a-z0-9' -]", ' ', s).replace("'", '')
    return re.sub(r'\s+', ' ', s).strip()

def clean(part):
    n = norm(part)
    n = re.sub(r'^((near|in front of|around|outside|opposite|behind|beside|along|at|in|of|the|upper|lower|greater|north|south|east|west|northern|southern|eastern|western|central|municipality of|district of|province of|city of|town of|county of)\s+)+', '', n)
    n = ADMIN_RE.sub(' ', n)
    n = re.sub(r'\b\d+\b', ' ', n)
    return re.sub(r'\s+', ' ', n).strip(' -')

def skel(n):
    """Spelling-tolerant key: Goainghat = Gowainghat, Borhanuddin = Burhanuddin, Banaripara = Banari Para."""
    n = n.replace(' ', '').replace('-', '')
    for a, b in (('ow', 'o'), ('u', 'o'), ('y', 'i'), ('ee', 'i'), ('oo', 'o'), ('ph', 'f'), ('v', 'b'), ('kh', 'k'), ('gh', 'g'), ('th', 't'), ('dh', 'd'), ('bh', 'b'), ('sh', 's'), ('ch', 'c'), ('z', 'j')):
        n = n.replace(a, b)
    return re.sub(r'(.)\1+', r'\1', n)

def km(a, b):
    dlat, dlon = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlon / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))

LEVELS = {'ADM5': 'village', 'ADM4': 'local unit', 'ADM3': 'sub-district', 'town': 'town', 'ADM2': 'district', 'ADM1': 'province'}
RANK = {'ADM5': 5, 'ADM4': 4, 'ADM3': 3, 'town': 3, 'ADM2': 2, 'ADM1': 1}

class Country:
    def __init__(self, iso=''):
        self.iso = iso
        self.exact, self.loose, self.sk, self.units = defaultdict(list), defaultdict(list), defaultdict(list), defaultdict(list)
    def add(self, e, name):
        n = norm(re.sub(r'\([^)]*\)', ' ', name))
        if not n: return
        self.exact[n].append(e)
        bare = re.sub(r'\s+', ' ', SUFFIX_RE.sub(' ', n)).strip()
        if bare and bare != n: self.loose[bare].append(e)
        # "Yunnan Province", "Weixi Lisu Autonomous County": also file the bare name.
        stripped = re.sub(r'\s+', ' ', ADMIN_RE.sub(' ', SUFFIX_RE.sub(' ', n))).strip()
        keys = {stripped}
        if 'autonomous' in n: keys.add(n.split()[0])   # "Shuangjiang Lahu, Va, Blang and Dai Autonomous County"
        for k in {k for k in keys if len(k) >= 4} - {n, bare}:   # never a short leftover: "Ha Tinh" is not "ha"
            self.loose[k].append(e)
            if e[0] in ('ADM1', 'ADM2'): self.units[k].append(e)
        self.sk[skel(n)].append(e)
        if e[0] in ('ADM1', 'ADM2'): self.units[n].append(e); self.units[skel(n)].append(e)

def unmangle(s):
    """UTF-8 read twice in the source ("Ã–jaby" for "Öjaby", Swedish units): decode once more where that works."""
    if 'Ã' in s or 'Â' in s:
        for enc in ('latin-1', 'cp1252'):   # "Ã…hus" needs cp1252
            try: return s.encode(enc).decode('utf-8')
            except (UnicodeEncodeError, UnicodeDecodeError): pass
    return s

def load(geo):
    class Index(dict):
        def __missing__(self, iso):
            self[iso] = Country(iso); return self[iso]
    idx = Index()
    rows = []
    for name in ('admin_points.tsv.gz', 'admin_points_extra.tsv.gz'):   # the second file: countries added later
        if (geo / name).exists():
            with gzip.open(geo / name, 'rt', encoding='utf-8') as f:
                head = f.readline().rstrip('\n').split('\t'); col = {k: i for i, k in enumerate(head)}
                rows += [line.rstrip('\n').split('\t') for line in f]
    for v in rows:
        v = [unmangle(x) for x in v]
        if len(v) < len(head) or (v[col['iso3']], v[col['level']]) in BAD_LAYERS: continue
        try: lat, lon = float(v[col['lat']]), float(v[col['lon']])
        except ValueError: continue
        e = (v[col['level']], lat, lon, norm(v[col['adm1_name']]), norm(v[col['adm2_name']]), v[col['shapeName']])
        idx[v[col['iso3']]].add(e, v[col['shapeName']])
    towns = geo / 'populated_places.tsv.gz'
    if towns.exists():
        with gzip.open(towns, 'rt', encoding='utf-8') as f:
            head = f.readline().rstrip('\n').split('\t'); col = {k: i for i, k in enumerate(head)}
            for line in f:
                v = line.rstrip('\n').split('\t')
                try: lat, lon = float(v[col['latitude']]), float(v[col['longitude']])
                except (ValueError, IndexError): continue
                names = {v[col[k]] for k in ('name', 'nameascii') if k in col} | set(v[col['namealt']].split('|') if 'namealt' in col else [])
                for nm in sorted(names):
                    if nm.strip(): idx[v[col['adm0_a3']]].add(('town', lat, lon, norm(v[col['adm1name']]) if 'adm1name' in col else '', '', nm), nm)
    return idx

def similar(a, b):
    return a == b or skel(a) == skel(b) or (len(a) >= 6 and len(b) >= 6 and (a.startswith(b) or b.startswith(a)))

def split_parts(location):
    text = location.replace('(', ',').replace(')', ',')
    out = []
    pieces = []
    for chunk in re.split(r'[,;/]', text):   # "Nanjiang and Xijiang rivers" stays one part, so the feature word covers both
        sub = re.split(r'\band\b|&', chunk)
        whole = len(sub) > 1 and re.search(r'\b(rivers|lakes|islands|beaches|bridges|channels|creeks|dams|ghats|mines|quarries|estuaries)$', norm(sub[-1])) \
            and all(len(norm(x).split()) <= 2 and not ADMIN_RE.search(norm(x)) for x in sub[:-1])
        pieces += [chunk] if whole else re.split(r'\band\b|&|\bincluding\b|\balso\b', chunk)
    for raw in pieces:
        r = norm(raw)
        if r and not DIRECTION_ONLY.match(r): out.append((r, clean(raw)))
    return out

DISTRICT_WORD = re.compile(r'\b(district|districts|county|counties|province|provinces|division|divisions|zila|zilla|state|states|region|regions|regency|prefecture|governorate|wilaya|department|departement|oblast|tinh)\b')
SUBDISTRICT_WORD = re.compile(r'\b(upazila|upazilas|tehsil|tehsils|tahasil|tahsil|taluka|taluk|block|blocks|mandal|sub-county|subcounty|commune|communes|huyen|amphoe|srok|municipality|municipio|thana|kecamatan|subdivision|subdivisions|subdistrict|subdistricts)\b')

PROVINCE_WORD = re.compile(r'\b(province|provinces|tinh|state|states|region|regions|division|divisions|governorate|wilaya|oblast)\b')
ADM1_COUNTIES = {'KEN', 'LBR'}   # counties are first-level units there
REGION_RE = re.compile(r'\b(delta|multiple|several|various|nationwide|across|countrywide|basin-wide|other provinces|other districts)\b')

def fuzzy(keys, p, cut=.88):
    import difflib
    sp = skel(p)
    return [k for k in keys if k[:1] == p[:1] and abs(len(k) - len(p)) <= 3 and difflib.SequenceMatcher(None, skel(k), sp).ratio() >= cut]

def district_word(raw, iso):
    if iso == 'CHN': raw = re.sub(r'\b(county|counties|district|districts|prefecture|prefectures|city)\b', ' ', raw)   # Chinese counties are third-level units here
    return DISTRICT_WORD.search(raw)

def wanted_level(raw, iso):
    if iso == 'CHN': raw = re.sub(r'\b(county|counties|district|districts|prefecture|prefectures|city)\b', ' ', raw)
    if PROVINCE_WORD.search(raw) or (iso in ADM1_COUNTIES and re.search(r'\bcounty\b', raw)): return 'ADM1'
    if DISTRICT_WORD.search(raw): return 'ADM2'
    return None

# Names the lists hold in another form: Korean "Ongjin County" is Ongjin-gun, Indonesian "East Kolaka Regency" is Kolaka Timur.
COUNTRY_FORMS = {'KOR', 'IDN'}
IDN_DIRECTIONS = {'east': 'timur', 'west': 'barat', 'north': 'utara', 'south': 'selatan', 'central': 'tengah',
                  'southeast': 'tenggara', 'southwest': 'barat daya', 'northwest': 'barat laut', 'northeast': 'timur laut'}
def country_form(raw, p, C, iso):
    if not p: return p
    if iso == 'IDN':   # before the bare name: "East Kolaka" is not Kolaka
        m = re.match(r'^(east|west|north|south|central|southeast|southwest|northwest|northeast) (.+)$', re.sub(r'\s+', ' ', ADMIN_RE.sub(' ', norm(raw))).strip())
        if m and m.group(2) + ' ' + IDN_DIRECTIONS[m.group(1)] in C.units: return m.group(2) + ' ' + IDN_DIRECTIONS[m.group(1)]
    if p in C.units: return p
    if iso == 'KOR' and re.search(r'\b(county|city)\b', norm(raw)):   # "Geumsan" alone may be Geumsan-ri, not Geumsan-gun
        for suffix in ('-gun', '-si', '-gu'):
            if p + suffix in C.units: return p + suffix
    return p

def place(location, C, iso):
    location = re.sub(r'(?i)\bpolice district\b', 'police area', location)   # "Nurpur police district" is no district
    location = re.sub(r'(?i)\bsub[- ]?(division|district)(s?)\b', r'sub\1\2', location)   # "Deoli sub-division" is no division
    if iso == 'IDN': location = re.sub(r'(?i)\bdistricts?\b', 'kecamatan', location)   # an Indonesian "district" is a kecamatan
    if re.search(r'\b(eezs?|exclusive economic zones?)\b', norm(location)): return None   # open sea named by a port or island
    al = ALIASES.get(iso, {})
    # An alias replaces a name only where the name is not itself a district, or is not found at all.
    parts = [(raw, al[p] if p in al and p not in C.units and (DISTRICT_WORD.search(raw) or not (p in C.exact or p in C.loose)) else p)
             for raw, p in split_parts(location)]
    # "East Godavari district", "West Kamrup": keep a direction word that is part of a unit's name ("north of Patna" loses it)
    def whole(raw, p):
        w = re.sub(r'\s+', ' ', re.sub(r'\b\d+\b', ' ', ADMIN_RE.sub(' ', norm(raw)))).strip(' -')
        return w if p and w != p and w.endswith(' ' + p) and STATE_DIRECTION.match(w) and (w in C.units or w in C.exact) else p
    parts = [(raw, whole(raw, p)) for raw, p in parts]
    if iso in COUNTRY_FORMS: parts = [(raw, country_form(raw, p, C, iso)) for raw, p in parts]
    ra = REGION_ALIASES.get(iso, {})
    parts = [(raw, ra[p] if p in ra and (PROVINCE_WORD.search(raw) or p in ('south moravia', 'central bohemia', 'south bohemia', 'vysocina')) else p) for raw, p in parts]
    # Scopes: parts that name a province or district of this country. Candidates must lie inside one of them.
    scopes, explicit, weak = [], set(), set()
    # "Humboldt County, California": a district name held in several states counts in the state the text names
    named_states = {e[3] for _, p in parts if p for e in C.units.get(p, []) if e[0] == 'ADM1' and e[3]}
    for raw, p in parts:
        if not p: continue
        if SUBDISTRICT_WORD.search(raw) or re.search(r'\b(village|villages|union|ward|commune|cell|barangay|mouza|sub-county)\b', raw): weak.add(p)
        units = C.units.get(p, []) or (C.units.get(skel(p), []) if iso not in EXACT_SPELLING else [])
        if not units and district_word(raw, iso) and len(p) >= 5:   # "Jagatsinghpur district" = Jagatsinghapur
            units = [e for k in fuzzy([k for k in C.units if ' ' in k or len(k) > 4], p) for e in C.units[k]]
        want = wanted_level(raw, iso)
        if want and any(e[0] == want for e in units): units = [e for e in units if e[0] == want]
        if named_states and len({(round(e[1]), round(e[2])) for e in units}) > 2 and any(e[0] != 'ADM1' and e[3] in named_states for e in units):
            units = [e for e in units if e[3] in named_states]
        if units and len({(round(e[1]), round(e[2])) for e in units}) <= 2:
            scopes += [(p, e) for e in units]
            if want and p not in weak: explicit.add(p)
        elif want and len(p) >= 4: return None   # "Montgomery County", "Raigad district": a named district we cannot pin down
    def inside(c, p, e):
        if c is e or similar(c[3], p) or similar(c[4], p) or similar(c[3], norm(e[5])) or similar(c[4], norm(e[5])): return True
        if iso == 'VNM':   # a 2025 province stands for the old provinces merged into it
            olds = VN_MERGED.get(p, [])
            return any(similar(c[3], o) or (c[0] == 'ADM1' and similar(norm(c[5]), o)) for o in olds)
        return False
    def fits(p, e, keep):
        return any(inside(e, q, f) or inside(f, p, e) or km(e[1:3], f[1:3]) <= 50 for q, f in scopes if q in keep)
    # A name that is also a district elsewhere does not override a named district: "Conway, Horry County" (Conway, Arkansas),
    # "Nawabganj upazila, Dinajpur" (Nawabganj district). Sub-district and village parts give way first, then bare names.
    names = {p for p, _ in scopes}
    if weak & names and names - weak:
        scopes = [(p, e) for p, e in scopes if p not in weak or fits(p, e, names - weak)]
    # "Soc Trang, Tra Vinh and Bac Lieu provinces", "Patna, ... and Vaishali districts": a plural names a list, so every
    # unit in it counts, and a list of places far apart gets no point below.
    if re.search(r'\b(provinces|districts|counties|states|regions|divisions|regencies|prefectures)\b', norm(location)):
        explicit |= {p for p, _ in scopes if p not in weak}
    if explicit:
        scopes = [(p, e) for p, e in scopes if p in explicit or p in weak or fits(p, e, explicit)]
    # Two provinces, or two units named as such, that lie apart: a record about several places gets no point.
    # (A bare district name may be a homonym of a place inside another unit; the candidate checks below handle it.)
    byname = defaultdict(list)
    for p, e in scopes: byname[p].append(e)
    names = [p for p in byname if p in explicit or any(e[0] == 'ADM1' for e in byname[p])]
    found_all = lambda: []
    def holds(g, r, x):   # unit g (named r in the text) contains x, by g's own level
        if x is g or RANK[x[0]] <= RANK[g[0]]: return False
        own = norm(g[5])
        if g[0] == 'ADM1':
            return similar(x[3], own) or similar(x[3], r) or (iso == 'VNM' and any(similar(x[3], o) for o in VN_MERGED.get(r, [])))
        return similar(x[4], own) or similar(x[4], r)
    def holder(*_):   # "Cai Be and Tan Phu Dong districts, Tien Giang Province": one named unit holds every other place named
        for r, g in scopes:
            if g[0] == 'ADM1' and not (iso in ADM1_OK or iso in ADM1_COUNTIES): continue
            if all(q == r or any(holds(g, r, x) for x in byname[q]) for q in byname):
                if all(holds(g, r, c) or similar(norm(c[5]), r) for q, c in found_all()): return g
    for i, p in enumerate(names):
        for q in names[i + 1:]:
            if all(not inside(e, q, f) and not inside(f, p, e) and km(e[1:3], f[1:3]) > FAR_KM for e in byname[p] for f in byname[q]):
                return holder(byname[p][0], p, byname[q][0], q)
    scope_names = {p for p, _ in scopes}
    def in_scope(c, own):
        others = [(p, e) for p, e in scopes if p != own]
        if not others: return True
        # with a district named, the state alone does not hold a place ("Rajnagar village, Balasore district, Odisha"
        # is not the Rajnagar of Kendrapara, also in Odisha)
        if RANK[c[0]] >= 3 and iso not in ADM1_COUNTIES and any(e[0] != 'ADM1' for _, e in others): others = [(p, e) for p, e in others if e[0] != 'ADM1']
        for p, e in others:
            if inside(c, p, e) or inside(e, own, c): return True   # c lies in that unit, or that unit lies in c
            if not c[3] and not c[4] and km(c[1:3], e[1:3]) <= 50: return True
        return False
    found, pending, city_parts = [], [], set()
    found_all = lambda: found
    for raw, p in parts:
        if not p: continue
        if SKIP_RE.search(raw) and p not in C.exact:
            # "Alipingal ghat": the name before a feature word counts only inside a named district.
            q = re.sub(r'\s+', ' ', SKIP_RE.sub(' ', p)).strip()
            if not (scopes and q and q in C.exact and any(in_scope(c, q) for c in C.exact[q])): continue
            p = q
        if iso not in ADM1_OK and iso not in ADM1_COUNTIES and any(e[0] == 'ADM1' and norm(re.sub(r'\([^)]*\)', ' ', e[5])) in (p, p + ' province', p + ' state', p + ' region') for e in C.exact.get(p, []) + C.loose.get(p, [])) \
                and not any(e[0] in ('ADM2', 'town') for e in C.exact.get(p, [])):
            continue   # "Haryana", "Odisha", "Henan": a large province, never a village or county that shares its name.
                       # A province that is also a district or town of that name ("Sylhet", "Shkoder") keeps those.
        if district_word(raw, iso) and p in scope_names:   # a district named as such stands for the district
            cands = [e for q, e in scopes if q == p]
            if not cands: continue
        else:
            bare = re.sub(r'\s+', ' ', SUFFIX_RE.sub(' ', p)).strip()   # "Can Tho City", "TP Can Tho"
            cands = C.exact.get(p) or C.loose.get(p) or (iso not in EXACT_SPELLING and C.sk.get(skel(p))) or (bare != p and (C.exact.get(bare) or C.loose.get(bare))) or []
            if not cands and scopes and len(p) >= 5:   # a spelling variant inside a named district
                cands = [c for k in fuzzy(C.exact.keys(), p) for c in C.exact[k] if in_scope(c, p)]
        cands = [c for c in cands if c[0] != 'ADM1' or iso in ADM1_OK or (iso in ADM1_COUNTIES and re.search(r'\bcounty\b', raw))]
        if p in scope_names:   # a name that is also a district means the district, not a town of that name
            units = [c for c in cands if c[0] in ('ADM1', 'ADM2')] or [e for q, e in scopes if q == p and (e[0] != 'ADM1' or iso in ADM1_OK)]
            # A bare city name means the town when the unit carries another name ("Larache Province", "Ha Noi" for Hanoi)
            # and a town of that name lies in it. A unit named exactly so ("Sylhet") stays the unit.
            towns = [c for c in (C.exact.get(p, []) + C.sk.get(skel(p), [])) if c[0] == 'town' and any(km(c[1:3], u[1:3]) <= 50 for u in units)]
            if towns and not DISTRICT_WORD.search(raw) and not SUBDISTRICT_WORD.search(raw) and not any(norm(u[5]) == p for u in units):
                units = towns[:1]; city_parts.add(p)
            if units: cands = units
        if SUBDISTRICT_WORD.search(raw):
            sub = [c for c in cands if c[0] in ('ADM3', 'ADM4')]
            if sub: cands = sub
        scoped = [c for c in cands if in_scope(c, p)]
        if scope_names - {p} and not scoped: continue
        pool = scoped or cands
        if not pool: continue
        if any(km(pool[0][1:3], c[1:3]) > HOMONYM_KM for c in pool): pending.append((p, pool)); continue
        if not scopes and iso not in SMALL_ISLANDS and all(c[0] in ('ADM4', 'ADM5') for c in pool): continue   # a village name with no district named: too risky
        found.append((p, max(pool, key=lambda c: RANK[c[0]])))
    # Same name in several places: keep the one that lies near another place the text names.
    for p, pool in pending:
        near = [c for c in pool if any(km(c[1:3], f[1:3]) <= 30 for _, f in found if RANK[f[0]] >= 3)]
        if len(near) != 1:   # "huyen Chau Thanh, tinh Dong Thap": the old province of that name before the ones merged into it
            near = [c for c in pool if any(similar(c[3], q) for q in scope_names)]
        if len(near) == 1: found.append((p, near[0]))
    found = [(p, c) for p, c in found if c[0] != 'ADM1' or iso in ADM1_OK or iso in ADM1_COUNTIES]
    if not found: return None
    # A city that stands for its unit ("Phuc Tho district, Hanoi") gives way to the places named inside it.
    # So does a town whose name is the province or district of another match ("Thot Not District, Can Tho City").
    def container(m):
        nm = norm(m[1][5])
        return m[0] in city_parts or (m[1][0] == 'town' and any(f is not m and (similar(f[1][3], nm) or similar(f[1][4], nm)) for f in found))
    top = max([m for m in found if not container(m)] or found, key=lambda m: RANK[m[1][0]])
    if REGION_RE.search(norm(location)) and not scopes: return None   # "Mekong Delta and Ha Noi", "multiple provinces"
    for p, c in found:   # another named place far away: a record about several places gets no point
        if c is top[1] or similar(top[1][3], p) or similar(top[1][4], p) or inside(top[1], p, c) or inside(c, top[0], top[1]): continue
        if km(top[1][1:3], c[1:3]) > FAR_KM: return holder(top[1], top[0], c, p)
    return top[1]

# China: the place lists hold counties (ADM3, "Wenchuan County") and county-level pinyin units (ADM2, "Wenchuanxian",
# "Changdeshi"), but no prefecture layer, so "Shaowu city, Nanping prefecture, Fujian" finds no unit that holds Shaowu and
# place() gives up. This fallback, used only where place() finds nothing, takes the most specific county the text names,
# kept only if it lies in the province named and in the province of, and near, every city named. Towns, townships and
# villages are not in the lists and are never matched to a county of that name; "Nanchang reach of the Gan River" counts
# as Nanchang. It prefers no point to a wrong one: a county or district it cannot place, a county far from the city named
# with it, a name held by places far apart, or two provinces named, and the record gets no point.
CHN_SMALL = re.compile(r'\b(town|towns|township|townships|village|villages|subdistrict|subdistricts|sub-district|street|community|reach|reaches|bridge|wharf|pier|islands?|shoals?|dock|port|farm|works|section|hamlet|site|zone|area|areas)\b')
CHN_REACH = re.compile(r"^(?:the )?([a-z' -]+?) (?:reach|reaches|section|waters|stretch)(?: of\b.*)?$")
CHN_ADMIN = re.compile(r'\b(county|counties|district|districts|city|banner|prefecture|league)\b')
CHN_ALIASES = {'kundulun': 'hondlon'}   # checked against the lists, 21 December 2026
CHN_SHOWN = {'Hondlon District': 'Kundulun District'}   # shown under the name the records use
CHN_PREF_KM = 200

def chn_prov(s):
    s = norm(s).replace('guangzhou province', 'guangdong').replace('nei mongol', 'inner').replace('xizang', 'tibet')
    return s.split()[0] if s else ''

def chn_units(C):
    """Pinyin county-level and city units: "Baotoushi" also answers to "baotou"."""
    if not hasattr(C, 'pinyin'):
        C.pinyin = defaultdict(list)
        for k, es in list(C.exact.items()):
            for e in es:
                if e[0] == 'ADM2':
                    m = re.match(r'^([a-z]{3,}?)(shi|hsi)$', k.replace(' ', ''))
                    if m: C.pinyin[m.group(1)].append(e)
    return C.pinyin

def place_chn(location, C):
    e = _place_chn(location, C)
    if e and e[0] == 'ADM2':   # "Baotoushi" is shown as "Baotou"
        m = re.match(r'^(.{3,}?)(shi|hsi)$', e[5])
        if m: e = e[:5] + (m.group(1),)
    if e and e[5] in CHN_SHOWN: e = e[:5] + (CHN_SHOWN[e[5]],)
    return e

def _place_chn(location, C):
    pinyin = chn_units(C)
    if REGION_RE.search(norm(location)): return None
    def city_of(q):   # a prefecture or other city: Natural Earth town, pinyin "...shi" unit, or "... City" county-level unit
        q = CHN_ALIASES.get(q, q)
        return [e for e in C.exact.get(q, []) if e[0] == 'town'] + pinyin.get(q.replace(' ', ''), []) + \
               [e for e in C.exact.get(q + ' city', []) if e[0] == 'ADM3']
    def one(es): return es if es and all(km(es[0][1:3], e[1:3]) <= HOMONYM_KM for e in es) else []
    provinces, cities, counties, reaches = set(), [], [], 0
    for raw, p in split_parts(location):
        m = CHN_REACH.match(raw)
        if m and not ADMIN_RE.search(m.group(1)) and not SKIP_RE.search(m.group(1)):   # "Nanchang reach", "Anqing reach of the Yangtze"
            q = clean(m.group(1)); reaches += 1
            if any(e[0] == 'ADM1' for e in C.exact.get(q, []) + C.loose.get(q, [])): provinces.add(q); continue
            es = one(city_of(q))
            if es: cities.append(es); continue
            return None   # a reach of a place we cannot pin down
        if p and re.search(r'\b(section|sections|waters|reach|reaches|river|rivers)\b', raw) and \
                any(e[0] == 'ADM1' for e in C.exact.get(p.split()[0], []) + C.loose.get(p.split()[0], [])):
            provinces.add(p.split()[0]); continue   # "Anhui river section"
        m = re.search(r'\b(?:in|of) ([a-z]+(?: [a-z]+)?)$', norm(raw))
        if m and any(e[0] == 'ADM1' for e in C.exact.get(m.group(1), []) + C.loose.get(m.group(1), [])):
            provinces.add(chn_prov(m.group(1))); continue   # "Yellow River reaches in Henan"
        if not p or CHN_SMALL.search(raw) or SKIP_RE.search(raw): continue
        p = re.sub(r'^off ', '', re.sub(r'\s+', ' ', SUFFIX_RE.sub(' ', p)).strip())   # "shuifu city" = Shuifu
        p = CHN_ALIASES.get(p, p)
        adm1 = [e for e in C.exact.get(p, []) + C.loose.get(p, []) if e[0] == 'ADM1']
        if adm1 and not re.search(r'\b(county|district|city)\b', raw): provinces.add(chn_prov(adm1[0][3] or adm1[0][5])); continue
        county = [e for e in C.exact.get(p, []) + C.loose.get(p, []) if e[0] == 'ADM3']
        if re.search(r'\b(prefecture|league)\b', raw):
            es = one([e for e in city_of(p) if e[0] != 'ADM3'])
            if es: cities.append(es)
            continue   # a prefecture we cannot place, or one sharing its name with a county ("Garze"), only sets no scope
        if not re.search(r'\b(county|counties|district|districts|banner)\b', raw):
            es = city_of(p)   # with any county of that name: "Huai'an" is also a county in Hebei; a scope needs only one to fit
            if es and not (re.search(r'\bcity\b', raw) and county):
                cities.append(es + county); continue
        if county: counties.append((raw, county))
        elif CHN_ADMIN.search(raw): return None   # a named county or district we cannot place
    if len(provinces) > 1 or len(cities) > 2: return None   # several provinces or cities: a record about many places
    def fits(e):
        if provinces and chn_prov(e[3]) not in provinces: return False
        return all(any(km(e[1:3], c[1:3]) <= CHN_PREF_KM and chn_prov(c[3]) == chn_prov(e[3]) for c in es) for es in cities)
    picked = []
    for raw, es in counties:
        named = CHN_ADMIN.search(raw)
        ok = one([e for e in es if fits(e)])
        if ok and (provinces or cities or named): picked.append(ok[0]); continue
        if not named and not one(es): continue   # a bare name held by several places: left out
        return None   # a county far from the city or outside the province named, or a bare name with nothing to check it against
    if not counties and len(cities) == 2:   # "Xinyi, Maoming": a county-level city named with its prefecture
        for i in (0, 1):
            other = cities[1 - i]
            # a prefecture city (Natural Earth lists it), not a county, unless only it is also a county-level unit
            # ("Jinshi City", ADM3) and the other is not ("Jinshi, Changde", "Pingdu, Qingdao")
            def county_city(es, os):   # "Jinshi City", or "Wafangdian District" under the pinyin unit "Wafangdianshi"
                return any(e[0] == 'ADM3' and (e[5].endswith(' City') or (e[4] or '').replace(' ', '') == norm(e[5]).rsplit(' ', 1)[0].replace(' ', '') + 'shi')
                           and any(km(e[1:3], c[1:3]) <= CHN_PREF_KM for c in os) for e in es)
            if any(e[0] == 'town' for e in cities[i]) and not (county_city(cities[i], other) and not county_city(other, cities[i])): continue
            ok = one([e for e in cities[i] if e[0] in ('ADM2', 'ADM3') and (not provinces or chn_prov(e[3]) in provinces)
                      and any(km(e[1:3], c[1:3]) <= CHN_PREF_KM and chn_prov(c[3]) == chn_prov(e[3]) for c in other)])
            if ok: return ok[0] if reaches <= 1 else None
        return None
    if not counties:   # no county: the city, if only one is named
        if len(cities) != 1: return None
        es = one([e for e in cities[0] if not provinces or chn_prov(e[3]) in provinces])
        if not es: return None
        picked = [next((e for e in es if e[0] == 'town'), es[0])]
    elif not picked or reaches > 1: return None
    if any(km(picked[0][1:3], e[1:3]) > FAR_KM for e in picked): return None
    if any(all(km(picked[0][1:3], c[1:3]) > CHN_PREF_KM for c in es) for es in cities): return None
    return picked[0]

# A location that names a district but not its state ("Humboldt County", "Sirmaur district") is read again with the state
# or province the record files it under (its `counties` field, one entry only). Parts with a feature word (river, beach,
# basin) are left out of that second reading, so "San Jacinto River basin" is not San Jacinto County, and the point must lie
# in that state; a village needs its district named too.
STATE_DIRECTION = re.compile(r'^(north|south|east|west|northern|southern|eastern|western|central|upper|lower)\b')

def place_with_state(location, state, C, iso):
    s = norm(state)
    if not s or s in norm(location) or STATE_DIRECTION.match(s): return None   # "North Carolina" would read as Carolina
    keep = [c for c in re.split(r'[;,]', location) if c.strip() and not SKIP_RE.search(norm(c))]
    if not keep: return None
    hit = place(', '.join(keep) + ', ' + state + ' province', C, iso)
    if not hit or hit[0] == 'ADM1': return None
    own = re.sub(r' (province|state|region)$', '', norm(hit[3]))
    if not (similar(norm(hit[3]), s) or similar(own, s)): return None
    if hit[0] in ('ADM4', 'ADM5') and not (hit[4] and any(similar(clean(x), hit[4]) for x in re.split(r'[;,()]', location))): return None
    return hit

# Italy: the lists hold provinces (ADM3) and comuni (ADM4) but no province for each comune, so "Rocca di Neto, province of
# Crotone" finds nothing in place(). Here a comune counts when it lies near the province named with it (or is the only
# place named and its name is held once); with several comuni named they must lie together. A province alone gives its
# own point. Provinces far apart, or a province that cannot be found, give no point.
ITA_PROVINCES = {'reggio emilia': 'reggio nellemilia', 'reggio calabria': 'reggio di calabria', 'pesaro urbino': 'pesaro e urbino',
                 'bolzano': 'bolzano bozen', 'monza': 'monza e della brianza'}
ITA_NEAR_KM = 80
def place_ita(location, C):
    if not location or REGION_RE.search(norm(location)): return None
    provinces, comuni, named = [], [], 0
    for raw, p in split_parts(location):
        n = norm(raw)
        m = re.search(r'\bprovinces? of (.+)$', n) or re.search(r'^(?:the )?(.+?) province$', n)
        if m:
            q = re.sub(r'\s+', ' ', m.group(1).replace("'", '')).strip()
            q = ITA_PROVINCES.get(q, q)
            es = [e for e in C.exact.get(q, []) + C.loose.get(q, []) if e[0] == 'ADM3']
            if not es: return None
            provinces.append(es[0]); continue
        if not p or SKIP_RE.search(raw): continue
        named += 1
        es = [e for e in C.exact.get(p, []) if e[0] == 'ADM4']
        if es: comuni.append(es)
    if any(km(provinces[0][1:3], e[1:3]) > ITA_NEAR_KM for e in provinces): return None
    if provinces:
        picked = [one[0] for one in ([e for e in es if km(e[1:3], provinces[0][1:3]) <= ITA_NEAR_KM] for es in comuni) if len(one) == 1]
    else:
        picked = [es[0] for es in comuni if len(es) == 1] if named == 1 else []
    if len(comuni) > 3: return None   # a reach past several comuni ("Maserada sul Piave, Cimadolmo, Breda di Piave, ...")
    if picked:
        return None if any(km(picked[0][1:3], e[1:3]) > FAR_KM for e in picked) else picked[0]
    return ('ADM2',) + provinces[0][1:] if provinces and not comuni else None

# Records that name districts but get no single point above (several districts, or a district with places the lists lack)
# get a point at the centre of each district named (owner, 23 December 2026). A part counts when it carries a district
# word ("Patna district") or stands in a list closed by a plural ("Patna, Bhojpur and Rohtas districts"). Each must be a
# district (ADM2, or a regency) found in one place only, inside the record's own states where it lists them; if any such
# part cannot be found, or more than 12 are named, the record gets none. States, towns and villages are never used here.
DISTRICT_ONLY = re.compile(r'\b(district|districts|county|counties|regency|regencies|zila|zilla)\b')
DISTRICT_PLURAL = re.compile(r'\b(districts|counties|regencies)\b')
def place_districts(location, C, iso, states=()):
    if not location or iso in ('CHN', 'IDN') or iso in ADM1_COUNTIES: return []   # Chinese counties and Indonesian districts are third-level
    location = re.sub(r'(?i)\bpolice district\b', 'police area', location)
    location = re.sub(r'(?i)\bsub[- ]?(division|district)(s?)\b', r'sub\1\2', location)
    if re.search(r'\b(eezs?|exclusive economic zones?)\b', norm(location)): return []
    al, st = ALIASES.get(iso, {}), [norm(x) for x in states if x]
    out = []
    for chunk in re.split(r';', location):
        plural = DISTRICT_PLURAL.search(norm(chunk))
        for raw, p in split_parts(chunk):
            worded = DISTRICT_ONLY.search(norm(raw))
            if not p or not (worded or (plural and len(p.split()) <= 3)): continue
            if not worded and (SKIP_RE.search(raw) or ADMIN_RE.search(norm(raw))): continue
            if SKIP_RE.search(p): continue
            if not worded and any(e[0] == 'ADM1' for e in C.exact.get(p, []) + C.units.get(p, [])): continue   # "..., Florida"
            q = al.get(p, p) if p not in C.units else p
            w = re.sub(r'\s+', ' ', ADMIN_RE.sub(' ', norm(raw))).strip(' -')
            if STATE_DIRECTION.match(w) and w in C.units: q = w   # "East Godavari district"
            if iso in COUNTRY_FORMS: q = country_form(raw, q, C, iso)
            units = [e for e in C.units.get(q, []) if e[0] == 'ADM2']
            if st and any(any(similar(e[3], x) for x in st) for e in units): units = [e for e in units if any(similar(e[3], x) for x in st)]
            if not units or len({(round(e[1], 1), round(e[2], 1)) for e in units}) > 1: return []
            e = units[0]
            name = p.title() if q != p and al.get(p) == q else e[5]
            if all(km(e[1:3], o[:2]) > 1 for o in out): out.append([round(e[1], 4), round(e[2], 4), 'district', name])
    if len(out) == 1 and REGION_RE.search(norm(location)): return []   # "Mekong Delta: ..., Binh Thuy district": one of many places
    return out if len(out) <= 12 else []

def main():
    repo, geo = Path(sys.argv[1]), Path(sys.argv[2])
    report = Path(sys.argv[sys.argv.index('--report') + 1]) if '--report' in sys.argv else None
    sys.path.insert(0, str(repo / 'scripts'))
    from archive_data import read_archive
    archive = read_archive(repo)
    idx = load(geo)
    hints_file = repo / 'lenses/place-hints.json'
    hints = json.loads(hints_file.read_text())['records'] if hints_file.exists() else {}
    ov_file = repo / 'lenses/place-overture.json'   # placed from Overture localities (closer than a district or sub-district centre)
    overture = json.loads(ov_file.read_text())['records'] if ov_file.exists() else {}
    out, stats, lines, districts = {}, defaultdict(lambda: [0, 0]), [], {}
    for r in archive['records']:
        loc, hint = (r.get('location') or '').strip(), hints.get(r['gid'])
        if r['layer'] != 'Watch records' or not (loc or hint) or not r['countries'] or r['gid'] in REVIEWED_WRONG or r['gid'] in overture: continue
        iso = ISO3.get(r['countries'][0])
        if not iso: continue
        stats[iso][0] += 1
        hit = place(loc, idx[iso], iso) if iso in idx and loc else None
        if loc and iso == 'CHN' and iso in idx:   # where both find a point and they lie apart, the China check wins: it tests
            alt = place_chn(loc, idx[iso])       # the province ("Baoshan District, Shanghai" is not Baoshan in Yunnan)
            if alt and (not hit or km(hit[1:3], alt[1:3]) > FAR_KM): hit = alt
        states = r.get('counties') or []
        if not hit and hint and iso in idx:   # the place read from the record's title and summary
            hit = place(hint, idx[iso], iso) or (place_chn(hint, idx[iso]) if iso == 'CHN' else None)
            if hit: loc = 'HINT ' + hint
        if not hit and len(states) == 1 and iso in idx:   # then both again, with the record's state or province
            for text, tag in ((loc, ''), (hint, 'HINT ')):
                hit = place_with_state(text, states[0], idx[iso], iso) if text else None
                if hit: loc = tag + text + ' + ' + states[0]; break
        if not hit and iso == 'ITA' and iso in idx:
            hit = place_ita(loc, idx[iso])
            if not hit and hint:
                hit = place_ita(hint, idx[iso])
                if hit: loc = 'HINT ' + hint
        if not hit and iso in idx and loc:
            pts = place_districts(loc, idx[iso], iso, states)
            if pts:
                districts[r['gid']] = pts
                lines.append(f"{iso}\tdistricts\t{loc[:90]}\t=> " + '; '.join(x[3] for x in pts))
        if hit:
            # a district found under its older name ("Aurangabad") is shown as the record names it ("Chhatrapati Sambhajinagar")
            own = norm(re.sub(r'\([^)]*\)', ' ', hit[5]))
            for old, new in ALIASES.get(iso, {}).items():
                if new == own and re.search(r'\b' + re.escape(old) + r'\b', norm(loc)):
                    hit = hit[:5] + (old.title(),); break
            stats[iso][1] += 1
            level = 'county' if hit[0] == 'ADM1' and iso in ADM1_COUNTIES else LEVELS[hit[0]]
            out[r['gid']] = [round(hit[1], 4), round(hit[2], 4), level, hit[5]]
            lines.append(f"{iso}\t{LEVELS[hit[0]]}\t{loc[:90]}\t=> {hit[5]} ({hit[4] or '-'}, {hit[3] or '-'})")
    (repo / 'lenses').mkdir(exist_ok=True)
    (repo / 'lenses/places.json').write_text(json.dumps({'about': 'Approximate point for each watch record, matched by name from its location text to geoBoundaries admin units (CC BY 4.0) and Natural Earth populated places (public domain) by scripts/geo/match_places.py. A point marks the named unit, not the exact site.', 'records': dict(sorted(out.items()))}, ensure_ascii=False, separators=(',', ':')) + '\n')
    (repo / 'lenses/place-districts.json').write_text(json.dumps({'about': 'Records that name districts but no single place: a point at the centre of each district named (geoBoundaries, CC BY 4.0), by scripts/geo/match_places.py.', 'records': dict(sorted(districts.items()))}, ensure_ascii=False, separators=(',', ':')) + '\n')
    lv = defaultdict(int)
    for v in out.values(): lv[v[2]] += 1
    summary = [f"placed {len(out)} of {sum(s[0] for s in stats.values())} records with location text or a place read from the text", 'by level: ' + ', '.join(f'{k} {v}' for k, v in sorted(lv.items(), key=lambda x: -x[1]))]
    summary += [f"{k}\t{s[1]}/{s[0]}" for k, s in sorted(stats.items(), key=lambda x: -x[1][0])]
    print('\n'.join(summary[:40]))
    if report: report.write_text('\n'.join(summary) + '\n\n' + '\n'.join(lines) + '\n')

if __name__ == '__main__':
    main()
