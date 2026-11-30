"""Prep: members.csv + peaks.csv -> data/himalaya.json (sparse cube)."""
import json, os, sys
import pandas as pd
SRC = os.environ.get("HIM_SRC", "/Users/xcy6117/Projects/tableau-html-agent/runs/himalaya/data")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "himalaya.json")
m = pd.read_csv(f"{SRC}/members.csv", na_values=["NA"], low_memory=False)
pk = pd.read_csv(f"{SRC}/peaks.csv", na_values=["NA"])
for c in ["hired", "success", "died", "oxygen_used"]:
    m[c] = m[c].astype(str).str.upper().eq("TRUE")
cl = m[~m.hired]
top = cl.peak_id.value_counts().head(12).index.tolist()
ph = pk.set_index("peak_id")
peaks = sorted([{"id": p, "name": ph.loc[p, "peak_name"], "height": int(ph.loc[p, "height_metres"])} for p in top], key=lambda x: (-x["height"], x["name"]))
short = {"United States": "USA", "USA": "USA", "South Korea": "S Korea", "UK": "UK", "Russia": "Russia"}
ctop = cl.citizenship.value_counts().head(15).index.tolist()
countries = [{"id": c, "short": short.get(c, c), "name": c} for c in ctop]
pids = [p["id"] for p in peaks]
assert [x["height"] for x in peaks] == sorted([x["height"] for x in peaks], reverse=True)
d = m.copy()
d["p"] = d.peak_id.map(lambda x: pids.index(x) if x in pids else 12)
d["y"] = d.year.clip(lower=1949).astype(int)
d["o"] = d.oxygen_used.astype(int); d["h"] = d.hired.astype(int)
d["s"] = d.success.astype(int); d["d"] = d.died.astype(int); d["n"] = 1
g = d.groupby(["p", "o", "h", "y"], as_index=False)[["n", "s", "d"]].sum()
cols = ["p", "o", "h", "y", "n", "s", "d"]
data = g[cols].astype(int).values.tolist()
# validation
c = d[d.h == 0]
assert len(c) == 60788, len(c)
assert c.o.sum() == 10920, c.o.sum()
print("O2", c[c.o == 1].s.mean(), "noO2", c[c.o == 0].s.mean())
def rate(pid):
    x = c[c.p == pids.index(pid)]; return round(x.s.mean() * 100, 1), round(x.d.mean() * 100, 1)
print([ (p["name"], rate(p["id"])) for p in peaks])
h = d[d.h == 1]
a_ = d
base = {"all": {"summit": round(a_.s.mean(), 4), "die": round(a_.d.mean(), 4), "n": int(len(a_)), "o2": round(a_[a_.o == 1].s.mean(), 4), "no": round(a_[a_.o == 0].s.mean(), 4)},
        "clients": {"summit": round(c.s.mean(), 4), "die": round(c.d.mean(), 4), "n": int(len(c))},
        "hired": {"summit": round(h.s.mean(), 4), "die": round(h.d.mean(), 4), "n": int(len(h))}}
json.dump({"peaks": peaks, "cols": cols, "data": data, "baseline": base}, open(OUT, "w"), separators=(",", ":"))
print(len(data), "rows", os.path.getsize(OUT) / 1e6, "MB", base)
