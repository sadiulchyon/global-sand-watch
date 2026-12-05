"""Set verified records aside by hand, so the importer leaves them out and the reason is on file.

Usage: python3 -I tools/press/exclude.py REPORT CANDIDATES "reason" INDEX [INDEX ...]
REPORT is a verify.py report, CANDIDATES the candidate list it checked; INDEX counts candidates from 0.
"""
import json, sys
rep, cand, why = sys.argv[1], sys.argv[2], sys.argv[3]
c = json.load(open(cand)); r = json.load(open(rep))
urls = {c[int(i)]['url'] for i in sys.argv[4:]}
n = 0
for x in r:
    if x['url'] in urls: x['status'] = 'excluded'; x['note'] = why; n += 1
json.dump(r, open(rep, 'w'), ensure_ascii=False, indent=1)
print('set aside', n)
