"""Named rivers and streams from Overture Maps (base theme, water; OpenStreetMap data, ODbL), for rivers that the
Natural Earth river lines do not hold. Used by match_study_sites.py with --overture CACHE.

Needs pyarrow and shapely (pip install pyarrow shapely); reads the public bucket s3://overturemaps-us-west-2 without
credentials. Results are kept in the CACHE file (JSON) so that a re-run reads nothing it already has.
"""
import json, re
from pathlib import Path

RELEASE = 'release/2026-11-18.0'


class Overture:
    def __init__(self, cache, key):
        self.cache_file, self.key = Path(cache), key
        self.cache = json.loads(self.cache_file.read_text()) if self.cache_file.exists() else {}
        self.dataset = None

    def save(self):
        self.cache_file.write_text(json.dumps(self.cache, ensure_ascii=False, separators=(',', ':')))

    def lines(self, name, bbox):
        """WKT-free list of line pieces [[(lon, lat), ...], ...] of rivers and streams whose English or primary name
        matches `name` (by self.key), inside bbox (xmin, ymin, xmax, ymax)."""
        ck = f"{self.key(name)}|{','.join(f'{v:.2f}' for v in bbox)}"
        if ck in self.cache: return self.cache[ck]
        import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
        from shapely import wkb
        if self.dataset is None:
            s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
            self.dataset = ds.dataset(f'overturemaps-us-west-2/{RELEASE}/theme=base/type=water/', filesystem=s3, format='parquet')
        x0, y0, x1, y1 = bbox
        f = (pc.field('bbox', 'xmin') >= x0) & (pc.field('bbox', 'xmax') <= x1) & (pc.field('bbox', 'ymin') >= y0) & \
            (pc.field('bbox', 'ymax') <= y1) & pc.field('subtype').isin(['river', 'stream'])
        tb = self.dataset.to_table(columns=['names'], filter=f)
        want = self.key(name)
        hits = []
        for i, n in enumerate(tb.column('names').to_pylist()):
            if not n: continue
            common = n.get('common') or []
            common = dict(common) if isinstance(common, list) else common
            names = [n.get('primary')] + list(common.values())
            # "La Drôme", "Fiume Brenta": a leading article or word for river is not part of the river's name.
            names += [re.sub(r"^((la|le|les|l'|il|lo|el|los|las|o|a)\s+|l')?((fiume|torrente|fleuve|rivi[eè]re|rivier|r[ií]o|arroyo|ribeir[aã]o)\s+)?", '', v, flags=re.I) for v in names if v]
            if any(v and self.key(v) == want for v in names): hits.append(i)
        out = []
        if hits:
            geo = self.dataset.to_table(columns=['names', 'geometry'], filter=f).take(hits)
            for g in geo.column('geometry').to_pylist():
                shp = wkb.loads(g)
                parts = getattr(shp, 'geoms', [shp])
                for p in parts:
                    if p.geom_type == 'LineString':
                        out.append([(round(x, 5), round(y, 5)) for x, y in p.coords])
        self.cache[ck] = out
        self.save()
        return out
