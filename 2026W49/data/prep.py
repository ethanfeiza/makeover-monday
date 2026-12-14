"""Prep data for 2026W49 dashboard -> data/data.json. Run: .venv/bin/python scripts/prep_hourglass_radial.py"""
import pandas as pd, json, re, os, sys
SRC="/Users/xcy6117/00. Makeover Monday/Datasets/2028W49_Airline Delays FlightAware.xlsx"
OUT=sys.argv[1] if len(sys.argv)>1 else os.path.expanduser("~/Projects/makeover-monday/2026W49/data")
x=pd.read_excel(SRC,sheet_name=None)
US_AIRLINES={"United":"United","Delta Air Lines":"Delta","American Airlines":"American","Southwest":"Southwest","JetBlue":"JetBlue",
"Alaska Airlines":"Alaska","Frontier":"Frontier","SkyWest":"SkyWest","Horizon (ASA)":"Horizon","Endeavor Air (DAL)":"Endeavor",
"Republic":"Republic","Envoy Air (AAL)":"Envoy","Allegiant Air":"Allegiant","Breeze Airways":"Breeze","Sun Country Airlines":"Sun Country",
"CommuteAir (UAL)":"CommuteAir","GoJet (UAL)":"GoJet","Mesa (UAL)":"Mesa","PSA Airlines (AAL)":"PSA","Piedmont (AAL)":"Piedmont",
"Cape Air":"Cape Air","Contour Airlines":"Contour","Tradewind":"Tradewind"}
# lat, lon of US mainland airports (embedded lookup)
AP={"ABQ":(35.04,-106.61),"AVL":(35.44,-82.54),"AUS":(30.19,-97.67),"BWI":(39.18,-76.67),"BHM":(33.56,-86.75),"BOS":(42.36,-71.01),
"BDL":(41.94,-72.68),"BUF":(42.94,-78.73),"CHS":(32.90,-80.04),"CLT":(35.21,-80.94),"CHO":(38.14,-78.45),"MDW":(41.79,-87.75),
"ORD":(41.98,-87.90),"CVG":(39.05,-84.67),"CLE":(41.41,-81.85),"LIT":(34.73,-92.22),"CAE":(33.94,-81.12),"DAL":(32.85,-96.85),
"DFW":(32.90,-97.04),"MSN":(43.14,-89.34),"DEN":(39.86,-104.67),"DSM":(41.53,-93.66),"DTW":(42.21,-83.35),"ELP":(31.81,-106.38),
"OMA":(41.30,-95.89),"FLL":(26.07,-80.15),"ROC":(43.12,-77.67),"MEM":(35.04,-89.98),"FAT":(36.78,-119.72),"GRR":(42.88,-85.52),
"BOI":(43.56,-116.22),"GSP":(34.90,-82.22),"LAS":(36.08,-115.15),"ATL":(33.64,-84.43),"MDT":(40.19,-76.76),"LGA":(40.78,-73.87),
"IAH":(29.98,-95.34),"HSV":(34.64,-86.78),"IND":(39.72,-86.29),"JAX":(30.49,-81.69),"JFK":(40.64,-73.78),"CMH":(40.00,-82.89),
"SNA":(33.68,-117.87),"MCI":(39.30,-94.71),"LAX":(33.94,-118.41),"MSY":(29.99,-90.26),"MVY":(41.39,-70.61),"TYS":(35.81,-83.99),
"MIA":(25.80,-80.29),"MKE":(42.95,-87.90),"MSP":(44.88,-93.22),"MRY":(36.59,-121.84),"ACK":(41.25,-70.06),"BNA":(36.12,-86.68),
"EWR":(40.69,-74.17),"ORF":(36.90,-76.01),"XNA":(36.28,-94.31),"OKC":(35.39,-97.60),"OAK":(37.72,-122.22),"ONT":(34.06,-117.60),
"MCO":(28.43,-81.31),"PSP":(33.83,-116.51),"PHL":(39.87,-75.24),"PHX":(33.43,-112.01),"GSO":(36.10,-79.94),"PIT":(40.49,-80.23),
"PDX":(45.59,-122.60),"DJT":(26.68,-80.10),"PVD":(41.72,-71.43),"RDU":(35.88,-78.79),"DCA":(38.85,-77.04),"RNO":(39.50,-119.77),
"RIC":(37.51,-77.32),"SMF":(38.70,-121.59),"SLC":(40.79,-111.98),"SAT":(29.53,-98.47),"SAN":(32.73,-117.19),"SFO":(37.62,-122.38),
"SJC":(37.36,-121.93),"SRQ":(27.40,-82.55),"SAV":(32.13,-81.20),"STS":(38.51,-122.81),"SEA":(47.45,-122.31),"SBN":(41.71,-86.32),
"RSW":(26.54,-81.76),"GEG":(47.62,-117.53),"SGF":(37.25,-93.39),"STL":(38.75,-90.37),"SYR":(43.11,-76.11),"TPA":(27.98,-82.53),
"TEB":(40.85,-74.06),"TUL":(36.20,-95.89),"HPN":(41.07,-73.71),"HOU":(29.65,-95.28),"IAD":(38.95,-77.46),"SDF":(38.17,-85.74),"BUR":(34.20,-118.36)}
NONMAIN={"ANC","HNL","SJU"}
def est(r):
    c,pc,d,pd_=r["# Cancelled"],r["% Cancelled"],r["# Delayed"],r["% Delayed"]
    if pc==0 and pd_==0: return None
    return c/pc if pc>=pd_ else d/pd_
def agg(df,keyfn):
    rows={}
    for _,r in df.iterrows():
        k=keyfn(r)
        if k is None: continue
        f=est(r)
        if f is None: continue
        o=rows.setdefault(k,{"flights":0,"delayed":0,"cancelled":0,"days":[]})
        o["flights"]+=f;o["delayed"]+=int(r["# Delayed"]);o["cancelled"]+=int(r["# Cancelled"])
        o["days"].append({"date":str(pd.Timestamp(r["Date"]).date()),"flights":round(f),"delayed":int(r["# Delayed"]),"cancelled":int(r["# Cancelled"]),
            "pctDelayed":float(r["% Delayed"]),"pctCancelled":float(r["% Cancelled"])})
    out=[]
    for k,o in rows.items():
        out.append({"key":k,"flights":round(o["flights"]),"delayed":o["delayed"],"cancelled":o["cancelled"],
          "pctDelayed":o["delayed"]/o["flights"],"pctCancelled":o["cancelled"]/o["flights"],"nDays":len(o["days"]),"days":o["days"]})
    return out
al=agg(x["By Airline"],lambda r:US_AIRLINES.get(r["Airline"]))
for a in al: a["name"]=a.pop("key")
ap_df=x["By Origin Airport"]
excluded_ap=set();incl=set()
def apkey(r):
    m=re.search(r"\(([A-Z]{3})\)\s*$",r["Airline"]);code=m.group(1) if m else None
    if code in AP: incl.add(code);return code
    excluded_ap.add(r["Airline"]);return None
ap=agg(ap_df,apkey)
names={}
for _,r in ap_df.iterrows():
    m=re.search(r"\(([A-Z]{3})\)\s*$",r["Airline"])
    if m: names[m.group(1)]=re.sub(r"\s*\([A-Z]{3}\)\s*$","",r["Airline"])
for a in ap:
    a["code"]=a.pop("key");a["name"]=names[a["code"]];a["lat"],a["lon"]=AP[a["code"]]
ag=x["Aggregates"];ag.columns=["day","delaysAll","delays","cancAll","canc"]
daily=[{"date":str(pd.Timestamp(r.day).date()),"delays":int(r.delays),"cancellations":int(r.canc)} for r in ag.itertuples()]
raw_air=set(x["By Airline"]["Airline"])
d={"daily":daily,"airlines":sorted(al,key=lambda a:-a["pctCancelled"]),"airports":ap}
os.makedirs(OUT,exist_ok=True)
json.dump(d,open(os.path.join(OUT,"data.json"),"w"),separators=(",",":"))
print("airlines",len(al),"of",len(raw_air),"airports",len(ap))
for a in sorted(al,key=lambda a:-a["pctDelayed"]): print(a["name"],a["flights"],round(a["pctDelayed"]*100,1),round(a["pctCancelled"]*100,1),a["nDays"])
print("excluded airports:",sorted(excluded_ap))
pd.DataFrame([{k:v for k,v in a.items() if k!="days"} for a in al]).to_csv(os.path.join(OUT,"airlines_us.csv"),index=False)
pd.DataFrame([{k:v for k,v in a.items() if k!="days"} for a in ap]).to_csv(os.path.join(OUT,"airports_us_mainland.csv"),index=False)
