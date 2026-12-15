"""Build static/us_states.js and data/tweets.json from the TopoJSON + CSV (offline, one-time).

Tweet text trimming (rows are NEVER dropped for being retweets or quotes; retweet_count stays as in the CSV, null = 0):
  1. leading quote prefix  '"@handle: ' / '“@handle: ' / mangled '???@handle: ' is removed, plus the first closing straight/curly
     quote of the quoted part (a comment after it is kept);
  2. leading 'RT @handle:' or 'RT @handle ' (case-insensitive, repeated) is removed, and mid-text 'RT @handle:' tokens (colon required);
     no other @mention anywhere in the text is touched (the script asserts that only those prefix/token handles disappear);
  3. mojibake runs and URLs are cleaned, leftover leading whitespace/quotes/punctuation stripped; nothing is capitalised;
  4. only if the text is empty after trimming the row is dropped (counted below).
Plain '@user text' replies are left alone. Counts are printed on every run.
"""
import json, csv, re, html, collections, os
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
B = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
topo = json.load(open(f'{B}/data/states-albers-10m.json'))
FIPS = {'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT','10':'DE','11':'DC','12':'FL','13':'GA','15':'HI','16':'ID','17':'IL','18':'IN','19':'IA','20':'KS','21':'KY','22':'LA','23':'ME','24':'MD','25':'MA','26':'MI','27':'MN','28':'MS','29':'MO','30':'MT','31':'NE','32':'NV','33':'NH','34':'NJ','35':'NM','36':'NY','37':'NC','38':'ND','39':'OH','40':'OK','41':'OR','42':'PA','44':'RI','45':'SC','46':'SD','47':'TN','48':'TX','49':'UT','50':'VT','51':'VA','53':'WA','54':'WV','55':'WI','56':'WY'}
rows = list(csv.DictReader(open(f'{B}/data/2026W50_New_Year_Resolutions.csv', encoding='utf-8')))
rc = collections.defaultdict(collections.Counter)
for r in rows: rc[r['tweet_state']][r['tweet_region']] += 1
REG = {s: c.most_common(1)[0][0] for s, c in rc.items()}; REG['DC'] = 'South'
# decode arcs
tr = topo.get('transform'); sc, tl = (tr['scale'], tr['translate']) if tr else ([1,1],[0,0])
arcs = []
for a in topo['arcs']:
    x = y = 0; pts = []
    for dx, dy in a:
        if tr: x += dx; y += dy; pts.append((x*sc[0]+tl[0], y*sc[1]+tl[1]))
        else: pts.append((dx, dy))
    arcs.append(pts)
simp = [list(LineString(p).simplify(0.8, preserve_topology=False).coords) if len(p) > 2 else p for p in arcs]
def arc(i): return simp[i] if i >= 0 else simp[~i][::-1]
def ring_pts(ring):
    out = []
    for i in ring:
        p = arc(i); out += p if not out else p[1:]
    return out
use = collections.defaultdict(set)
states = {}
for g in topo['objects']['states']['geometries']:
    code = FIPS[g['id']]; polys = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]
    d = ''; shp = []
    for poly in polys:
        for k, ring in enumerate(poly):
            pts = ring_pts(ring)
            if min(x for x, y in pts) < 0: continue  # drop far-west Aleutian islets that fall outside the frame
            d += 'M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in pts) + 'Z'
            for i in ring: use[i if i >= 0 else ~i].add(code)
        rp0 = ring_pts(poly[0])
        if len(rp0) >= 4: shp.append(Polygon(rp0))
        elif len(arcs) and not shp: shp.append(Polygon([(x, y) for x, y in sum(arcs, [])[:0]] or [(0,0),(1,0),(1,1),(0,0)]))
    big = max(shp, key=lambda p: p.area)
    from shapely.ops import polylabel
    rp = polylabel(big, 1.0) if big.is_valid else big.representative_point()
    states[code] = dict(d=d, cx=round(rp.x), cy=round(rp.y), name=g['properties']['name'], area=big.area)
# overrides (flat 975x610 coords): nudge anchors onto land
OV = {'MI': (0.0, 0.0), 'FL': (0, 0), 'LA': (0, 0)}
rl = ''
for i, ss in use.items():
    ss = list(ss)
    if len(ss) == 2 and REG.get(ss[0]) != REG.get(ss[1]):
        rl += 'M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in simp[i])
for s in states: states[s].pop('area'); states[s]['r'] = REG[s]
open(f'{B}/static/us_states.js', 'w').write('window.US_STATES=' + json.dumps(states, separators=(',', ':')) + ';\nwindow.REGION_LINES=' + json.dumps(rl) + ';\n')
# tweets
G = {'Humor': 'funniest', 'Health & Fitness': 'fittest', 'Recreation & Leisure': 'fun', 'Family/Friends/Relationships': 'social'}
def clean(t):
    t = html.unescape(t)
    t = re.sub(r'https?://[^\s?@]+', 'link', t)  # stop before '?'/'@' so a mention glued to a URL survives
    t = re.sub(r'_\?+_|\?{2,}|[\ufffd\u00c3\u00e2][\u0080-\u00ff\ufffd\?]*', ' ', t) if re.search(r'_\?|\?\?|\ufffd|Ã|â€', t) else t
    t = re.sub(r'\s+', ' ', t).strip()
    return t or '(link only)'
QUOTE_PRE = re.compile(r'^\s*([\s"\u201c\u201d\u2018\u2019?_]+)@\w+\s*:\s*')
RT_LEAD = re.compile(r'^\s*["\u201c]?\s*RT[\s?_]*@\w+\s*:?\s*', re.I)
RT_MID = re.compile(r'\bRT[\s?_]*@\w+\s*:', re.I)  # mid-text: only the 'RT @handle:' token form (colon required)
def rtn(r):
    try: return int((r['retweet_count'] or '0').replace(',', ''))
    except: return 0
stats = collections.Counter()
def trim(raw):
    t = html.unescape(raw)
    nrt = 0
    while True:  # quote and RT prefixes can nest ('RT @a: "@b: text"'), so strip repeatedly
        m = RT_LEAD.match(t)
        if m: t = t[m.end():]; nrt += 1; stats['handles stripped'] += 1; continue
        m = QUOTE_PRE.match(t)
        if m:
            opened = any(ch in m.group(1) for ch in '"\u201c')
            t = t[m.end():]; stats['quote prefix stripped'] += 1; stats['handles stripped'] += 1
            if opened:
                m2 = re.search(r'["\u201d]', t)
                if m2: t = t[:m2.start()] + t[m2.end():]; stats['closing quote removed'] += 1
            continue
        break
    if nrt: stats['leading RT stripped'] += 1
    t2, nmid = RT_MID.subn(' ', t)
    if nmid: stats['mid-text RT stripped'] += 1; stats['handles stripped'] += nmid
    t = t2
    t = clean(t)
    t = re.sub(r'^[\s"\u201c\u201d\u2018\u2019\'?_,.:;\-\u2013\u2014!]+', '', t).strip()
    return t
out = []; dropped = 0
for r in rows:
    txt = trim(r['text'])
    if not txt or txt == '(link only)' and not html.unescape(r['text']).strip():
        dropped += 1; continue
    m, d, y = r['tweet_date'].split('/')
    out.append([r['tweet_state'], 'f' if r['gender'] == 'female' else 'm', G.get(r['resolution_category'], 'driven'), rtn(r), f'{y}-{int(m):02d}-{int(d):02d}', txt])
print('rows', len(rows), 'kept', len(out), 'dropped (empty after trimming)', dropped, dict(stats))
H = re.compile(r'@\w+')
lost = sum(len(H.findall(html.unescape(r['text']))) for r in rows) - sum(len(H.findall(x[5])) for x in out)
print('@handles in raw minus @handles in output =', lost, '| prefix/token handles stripped =', stats['handles stripped'], '| only prefixes/tokens lost:', lost == stats['handles stripped'])
changed = [(r['text'], x[5]) for r, x in zip([r for r in rows], out) if H.findall(r['text']) and re.sub(r'\s+', ' ', html.unescape(r['text'])).strip() != x[5]]
print('--- 15 before/after samples (rows that contain @handles) ---')
for raw, new in changed[::max(1, len(changed) // 15)][:15]:
    print('  BEFORE:', re.sub(r'\s+', ' ', html.unescape(raw))[:110]); print('  AFTER :', new[:110])
print('retweets kept', sum(x[3] for x in out), 'of', sum(map(rtn, rows)))
print('plain @user replies left alone', sum(1 for x in out if re.match(r'^@\w+', x[5])))
json.dump(out, open(f'{B}/data/tweets.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(states), os.path.getsize(f'{B}/static/us_states.js'), len(out), len(rl))
