#!/usr/bin/env python3
"""Tonight's assignment for the nightly record run (see nightly.md).

  python3 -I tools/press/nightly.py .                 print the countries and publication window for tonight
  python3 -I tools/press/nightly.py . --log REGION THROUGH ADDED REJECTED SEARCHES MINUTES
                                                      record a finished run in tools/press/nightly-log.json

The daily countries run every night. Of the seven world regions, the one searched longest ago is added, so each
comes round weekly and a missed night only delays the rota. A window opens three days before the last finished
run of the same group, for pages posted late.
"""
import datetime as D, json, pathlib, sys

DAILY = ['India', 'Bangladesh', 'Nepal', 'Viet Nam', 'Cambodia', 'Lao PDR', 'Thailand', 'Myanmar', 'United States', 'Indonesia', 'China']
REGIONS = {
    'north-america': ['Canada', 'Mexico', 'Greenland', 'Anguilla', 'Antigua and Barbuda', 'Bahamas', 'Barbados', 'Belize', 'British Virgin Islands',
                      'Cayman Islands', 'Costa Rica', 'Cuba', 'Dominica', 'Dominican Republic', 'El Salvador', 'Grenada', 'Guatemala', 'Haiti', 'Honduras',
                      'Jamaica', 'Montserrat', 'Nicaragua', 'Panama', 'Saint Kitts and Nevis', 'Saint Lucia', 'Saint Vincent and the Grenadines',
                      'Trinidad and Tobago'],
    'south-america': ['Argentina', 'Bolivia', 'Brazil', 'Chile', 'Colombia', 'Ecuador', 'Guyana', 'Paraguay', 'Peru', 'Suriname', 'Uruguay', 'Venezuela'],
    'west-central-africa': ['Angola', 'Benin', 'Burkina Faso', 'Cameroon', 'Cape Verde', 'Central African Republic', 'Chad', 'Congo', 'DR Congo',
                            'Equatorial Guinea', 'Gabon', 'Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', 'Ivory Coast', 'Liberia', 'Mali', 'Mauritania', 'Niger',
                            'Nigeria', 'Senegal', 'Sierra Leone', 'São Tomé and Príncipe', 'Togo'],
    'north-east-south-africa': ['Algeria', 'Botswana', 'Burundi', 'Comoros', 'Djibouti', 'Egypt', 'Eritrea', 'Ethiopia', 'Kenya', 'Lesotho', 'Libya',
                                'Madagascar', 'Malawi', 'Mauritius', 'Morocco', 'Mozambique', 'Namibia', 'Rwanda', 'Seychelles', 'Somalia', 'Somaliland',
                                'South Africa', 'South Sudan', 'Sudan', 'Tanzania', 'Tunisia', 'Uganda', 'Zambia', 'Zimbabwe', 'eSwatini'],
    'west-south-europe': ['Albania', 'Austria', 'Belgium', 'Bosnia and Herzegovina', 'Croatia', 'Cyprus', 'Denmark', 'Finland', 'France', 'Germany', 'Greece',
                          'Iceland', 'Ireland', 'Italy', 'Kosovo', 'Luxembourg', 'Malta', 'Montenegro', 'Netherlands', 'North Macedonia', 'Norway', 'Portugal',
                          'Republic of Serbia', 'Slovenia', 'Spain', 'Sweden', 'Switzerland', 'United Kingdom'],
    'east-europe-central-asia': ['Armenia', 'Azerbaijan', 'Belarus', 'Bulgaria', 'Czechia', 'Estonia', 'Georgia', 'Hungary', 'Kazakhstan', 'Kyrgyzstan', 'Latvia',
                                 'Lithuania', 'Moldova', 'Poland', 'Romania', 'Russia', 'Slovakia', 'Tajikistan', 'Turkmenistan', 'Ukraine', 'Uzbekistan'],
    'middle-east-asia-oceania': ['Afghanistan', 'Australia', 'Bahrain', 'Bhutan', 'Brunei', 'East Timor', 'Fiji', 'French Polynesia', 'Iran', 'Iraq', 'Israel',
                                 'Japan', 'Jordan', 'Kiribati', 'Kuwait', 'Lebanon', 'Malaysia', 'Maldives', 'Mongolia', 'Nauru', 'New Zealand', 'North Korea',
                                 'Oman', 'Pakistan', 'Palau', 'Palestine', 'Papua New Guinea', 'Philippines', 'Qatar', 'Samoa', 'Saudi Arabia', 'Singapore',
                                 'Solomon Islands', 'South Korea', 'Sri Lanka', 'Syria', 'Taiwan', 'Tonga', 'Turkey', 'Tuvalu', 'United Arab Emirates', 'Vanuatu',
                                 'Yemen'],
}
OVERLAP, FIRST = 3, {'daily': 7, 'region': 14}   # days


def assignment(log, today):
    last = {}
    for run in log:
        for group in ('daily', run['region']):
            last[group] = max(last.get(group, ''), run['through'])
    region = min(REGIONS, key=lambda name: last.get(name, ''))   # a tie keeps the order above

    def start(group, first):
        through = D.date.fromisoformat(last[group]) if group in last else None
        return str(through - D.timedelta(OVERLAP) if through else today - D.timedelta(first))
    return {'today': str(today), 'region': region,
            'daily': {'from': start('daily', FIRST['daily']), 'countries': DAILY},
            'weekly': {'from': start(region, FIRST['region']), 'countries': REGIONS[region]}}


def main(args):
    path = pathlib.Path(args[0]) / 'tools/press/nightly-log.json'
    log = json.loads(path.read_text()) if path.exists() else []
    if len(args) == 1:
        print(json.dumps(assignment(log, D.date.today()), ensure_ascii=False, indent=1))
        return
    if args[1] != '--log' or len(args) != 8 or args[2] not in REGIONS:
        sys.exit(__doc__)
    D.date.fromisoformat(args[3])
    log.append({'region': args[2], 'through': args[3], **dict(zip(('added', 'rejected', 'searches', 'minutes'), map(int, args[4:])))})
    path.write_text(json.dumps(log, indent=1) + '\n')


if __name__ == '__main__':
    main(sys.argv[1:])
