"""Global Sand and Gravel Watch site palettes, defined in OKLCH (lightness, chroma, hue) and written out as sRGB hex."""
import sys, json
sys.path.insert(0, '.')
from color import hexof, contrast, to_oklch

P = {
 # Washed river sand under clear water: cool near-white, blue-black ink, deep-channel blue, ochre for the data.
 'quartz': dict(scheme='light', label='Quartz',
  page=(.953,.006,225), paper=(.985,.003,225), wash=(.918,.011,222), rule=(.835,.015,225),
  ink=(.245,.028,242), copy=(.435,.026,238), dim=(.50,.024,236),
  accent=(.44,.09,232), accent2=(.36,.085,236), action=(.985,.003,225),
  stage_a=(.955,.010,220), stage_b=(.865,.022,222),
  river=(.47,.085,225), river_soft=(.80,.04,222), sandbar=(.66,.125,74), old=(.66,.035,80),
  sea=(.925,.016,228), land=(.975,.004,100),
  sh=[(.905,.05,88),(.825,.095,82),(.715,.125,72),(.555,.115,60),(.375,.075,50)],
  mk_site=(.42,.13,255), mk_basin=(.245,.028,242), mk_ring=(.435,.026,238), mk_hi=(.52,.19,28),
  dusk_bg=(.165,.022,245), dusk_ink=(.955,.008,225), dusk_copy=(.885,.012,225), dusk_dim=(.76,.016,228), dusk_accent=(.83,.10,82), dusk_action=(.20,.02,245)),
 # A hydrographic chart: buff paper, indigo ink, sienna for the second series.
 'sounding': dict(scheme='light', label='Sounding',
  page=(.928,.034,92), paper=(.967,.022,94), wash=(.893,.042,90), rule=(.80,.045,88),
  ink=(.25,.065,270), copy=(.41,.055,268), dim=(.475,.05,268),
  accent=(.40,.125,268), accent2=(.32,.115,270), action=(.967,.022,94),
  stage_a=(.935,.036,92), stage_b=(.845,.052,88),
  river=(.55,.125,42), river_soft=(.80,.06,50), sandbar=(.43,.125,266), old=(.64,.05,262),
  sea=(.975,.012,96), land=(.925,.04,92),
  sh=[(.855,.045,255),(.745,.075,258),(.615,.105,262),(.47,.13,266),(.31,.105,270)],
  mk_site=(.50,.18,30), mk_basin=(.25,.065,270), mk_ring=(.41,.055,268), mk_hi=(.70,.17,62),
  dusk_bg=(.17,.04,270), dusk_ink=(.95,.028,94), dusk_copy=(.88,.03,92), dusk_dim=(.76,.035,90), dusk_accent=(.85,.085,90), dusk_action=(.20,.04,270)),
 # River cobble and the dredger: neutral stone greys with one signal orange.
 'gravel': dict(scheme='light', label='Gravel',
  page=(.925,.004,80), paper=(.967,.003,80), wash=(.885,.006,78), rule=(.79,.008,75),
  ink=(.22,.006,60), copy=(.42,.008,60), dim=(.49,.008,60),
  accent=(.50,.15,45), accent2=(.42,.13,42), action=(.985,.004,80),
  stage_a=(.93,.005,80), stage_b=(.83,.009,75),
  river=(.45,.035,245), river_soft=(.78,.02,245), sandbar=(.645,.155,55), old=(.67,.012,70),
  sea=(.895,.007,235), land=(.958,.004,80),
  sh=[(.885,.05,78),(.80,.105,70),(.69,.155,58),(.54,.155,45),(.36,.095,36)],
  mk_site=(.25,.01,60), mk_basin=(.42,.09,250), mk_ring=(.42,.008,60), mk_hi=(.50,.13,250),
  dusk_bg=(.155,.004,60), dusk_ink=(.955,.004,80), dusk_copy=(.88,.006,80), dusk_dim=(.76,.008,78), dusk_accent=(.75,.16,60), dusk_action=(.18,.01,60)),
 # A sediment core at depth: umber black, bone text, sand gold. The dark one.
 'core': dict(scheme='dark', label='Core',
  page=(.185,.012,62), paper=(.225,.014,62), wash=(.275,.018,64), rule=(.38,.022,66),
  ink=(.93,.022,86), copy=(.80,.026,82), dim=(.70,.028,80),
  accent=(.79,.115,76), accent2=(.86,.10,80), action=(.20,.02,62),
  stage_a=(.31,.022,66), stage_b=(.205,.014,62),
  river=(.70,.075,196), river_soft=(.45,.05,198), sandbar=(.76,.12,74), old=(.56,.045,70),
  sea=(.155,.012,245), land=(.265,.014,66),
  sh=[(.35,.04,58),(.45,.07,62),(.57,.10,68),(.71,.12,75),(.86,.105,86)],
  mk_site=(.80,.10,196), mk_basin=(.93,.022,86), mk_ring=(.80,.026,82), mk_hi=(.97,.02,90),
  dusk_bg=(.177,.01,67), dusk_ink=(.94,.02,86), dusk_copy=(.88,.025,84), dusk_dim=(.75,.03,82), dusk_accent=(.79,.115,76), dusk_action=(.19,.02,62)),
}

def build():
    out = {}
    for name, p in P.items():
        d = {}
        for k, v in p.items():
            if k == 'sh': d.update({f'sh{i + 1}': hexof(*c) for i, c in enumerate(v)})
            elif isinstance(v, tuple): d[k] = hexof(*v)
            else: d[k] = v
        out[name] = d
    return out

CHECKS = [('ink','page',7),('copy','page',4.5),('copy','paper',4.5),('copy','wash',4.5),('dim','page',4.5),('dim','paper',4.5),
          ('accent','page',4.5),('accent','paper',4.5),('accent','wash',4.5),('action','accent',4.5),('action','accent2',4.5),
          ('dusk_ink','dusk_bg',7),('dusk_dim','dusk_bg',4.5),('dusk_action','dusk_accent',4.5),
          ('river','paper',3),('sandbar','paper',3),('old','paper',2.5),('rule','page',1.3),
          ('mk_site','land',3),('mk_basin','land',3)]

if __name__ == '__main__':
    built = build()
    for name, d in built.items():
        print('==', name, ' '.join(f'{k}={d[k]}' for k in ('page','paper','wash','rule','ink','copy','dim','accent','accent2','river','sandbar')))
        print('   map', d['sea'], d['land'], *[d[f'sh{i}'] for i in range(1, 6)])
        bad = [f'{a}/{b} {contrast(d[a], d[b]):.2f}<{t}' for a, b, t in CHECKS if contrast(d[a], d[b]) < t]
        print('   FAIL:' if bad else '   contrast ok', *bad)

