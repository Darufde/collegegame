#!/usr/bin/env python3
"""Builds js/data/schools.js and downloads every NCAA D1 logo to assets/logos/.

Sources:
  - ESPN's public team API: the D1 list (men's college basketball = every D1 school),
    conference, city/state, colors and logos.
  - U.S. Dept. of Education, Equity in Athletics (EADA) 2024-25: which sports each school
    sponsors for men and women, roster sizes and team budgets (used for program strength).
  - U.S. Dept. of Education, College Scorecard: admission rate, SAT/ACT, enrollment,
    tuition, graduation rate and earnings.
ESPN teams are tied to federal institution IDs in tools/school_ids.json (checked by hand).

Needs pandas and openpyxl (for the EADA spreadsheet).
Run from the repo root:  python3 tools/build_schools.py
"""
import io
import json
import math
import os
import sys
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGO_DIR = os.path.join(ROOT, "assets", "logos")
DATA_FILE = os.path.join(ROOT, "js", "data", "schools.js")
SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
CORE = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball/teams"
# ESPN's short names that read badly in the game.
CONF_SHORT_FIX = {"Metro": "MAAC", "Am. East": "America East", "Atlantic Sun": "ASUN", "A10": "A-10"}
LOGO = "https://a.espncdn.com/combiner/i?img=/i/teamlogos/ncaa/500/{id}.png&w=200&h=200"
LOGO_DARK = "https://a.espncdn.com/combiner/i?img=/i/teamlogos/ncaa/500-dark/{id}.png&w=200&h=200"
LOGO_DARK_DIR = os.path.join(LOGO_DIR, "dark")
CACHE = os.path.join(ROOT, "tools", ".cache")
IDS_FILE = os.path.join(ROOT, "tools", "school_ids.json")
EADA_URL = "https://ope.ed.gov/athletics/api/dataFiles/file?fileName=EADA_2024-2025.zip"
SCORECARD_URL = "https://ed-public-download.scorecard.network/downloads/Most-Recent-Cohorts-Institution_11022026.zip"

# EADA sport name -> game sport keys.
EADA_SPORTS = {
    "Football": ["football"], "Basketball": ["basketball"], "Baseball": ["baseball"], "Softball": ["softball"],
    "Soccer": ["soccer"], "Volleyball": ["volleyball"], "Wrestling": ["wrestling"], "Tennis": ["tennis"],
    "Golf": ["golf"], "Lacrosse": ["lacrosse"], "Ice Hockey": ["hockey"], "Gymnastics": ["gymnastics"],
    "Rowing": ["rowing"], "Field Hockey": ["fieldhockey"],
    "Track and Field and Cross Country (combined)": ["track", "xc"],
    "Track and Field (Outdoor)": ["track"], "Track and Field (Indoor)": ["track"], "Cross Country": ["xc"],
    "Swimming and Diving (combined)": ["swimming"], "Swimming": ["swimming"], "Diving": ["swimming"],
}

# The service academies don't file EADA reports. Their programs, from the academies' athletics sites.
ACADEMIES = {
    "2005": {"M": ["football", "basketball", "baseball", "soccer", "track", "xc", "wrestling", "swimming", "tennis",
                   "golf", "lacrosse", "hockey", "gymnastics"],
             "F": ["basketball", "soccer", "volleyball", "track", "xc", "swimming", "tennis", "gymnastics"]},
    "349": {"M": ["football", "basketball", "baseball", "soccer", "track", "xc", "wrestling", "swimming", "tennis",
                  "golf", "lacrosse", "hockey", "gymnastics"],
            "F": ["basketball", "soccer", "volleyball", "softball", "track", "xc", "swimming", "tennis", "golf",
                  "lacrosse"]},
    "2426": {"M": ["football", "basketball", "baseball", "soccer", "track", "xc", "wrestling", "swimming", "tennis",
                   "golf", "lacrosse", "gymnastics", "rowing"],
             "F": ["basketball", "soccer", "volleyball", "track", "xc", "swimming", "tennis", "golf", "lacrosse",
                   "rowing"]},
}


def get(url, raw=False):
    req = urllib.request.Request(url, headers={"User-Agent": "collegegame-builder"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
                return data if raw else json.loads(data)
        except Exception as e:  # retry transient failures
            if attempt == 3:
                print("FAILED", url, e, file=sys.stderr)
                return None


def conference_map():
    out = {}
    groups = get(SITE + "/groups")
    for top in groups["groups"]:
        if top.get("name") != "NCAA Division I":
            continue
        for conf in top.get("children", []):
            for t in conf.get("teams", []):
                out[t["id"]] = conf["name"]
    return out


_group_cache = {}


def group_name(ref):
    ref = ref.split("?")[0].replace("http://", "https://")
    if ref not in _group_cache:
        g = get(ref) or {}
        _group_cache[ref] = (g.get("name", ""), g.get("shortName", "") or g.get("abbreviation", ""))
    return _group_cache[ref]


def details(team_id):
    d = get(f"{CORE}/{team_id}") or {}
    addr = (d.get("venue") or {}).get("address") or {}
    ref = (d.get("groups") or {}).get("$ref")
    conf = group_name(ref) if ref else ("", "")
    return team_id, addr.get("city", ""), addr.get("state", ""), conf


def download_logo(team_id, url=LOGO, folder=LOGO_DIR):
    path = os.path.join(folder, f"{team_id}.png")
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return True
    data = get(url.format(id=team_id), raw=True)
    if not data or not data.startswith(b"\x89PNG"):
        return False
    with open(path, "wb") as f:
        f.write(data)
    return True


def cached_zip(url, name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        print("downloading", url)
        data = get(url, raw=True)
        if not data:
            sys.exit("could not download " + url)
        with open(path, "wb") as f:
            f.write(data)
    return zipfile.ZipFile(path)


def num(v):
    try:
        v = float(v)
        return None if math.isnan(v) else v
    except (TypeError, ValueError):
        return None


def load_scorecard(unitids):
    import pandas as pd
    z = cached_zip(SCORECARD_URL, "scorecard.zip")
    cols = ["UNITID", "INSTNM", "INSTURL", "CONTROL", "ADM_RATE", "SATVR25", "SATVR75", "SATMT25", "SATMT75",
            "SAT_AVG", "ACTCMMID", "UGDS", "TUITIONFEE_IN", "TUITIONFEE_OUT", "COSTT4_A", "C150_4", "MD_EARN_WNE_P10"]
    with z.open("Most-Recent-Cohorts-Institution.csv") as f:
        df = pd.read_csv(f, usecols=cols, low_memory=False)
    df = df[df.UNITID.isin(unitids)]
    out = {}
    for _, r in df.iterrows():
        sat25 = (num(r.SATVR25) or 0) + (num(r.SATMT25) or 0)
        sat75 = (num(r.SATVR75) or 0) + (num(r.SATMT75) or 0)
        tin, tout = num(r.TUITIONFEE_IN), num(r.TUITIONFEE_OUT)
        out[int(r.UNITID)] = {
            "fullName": r.INSTNM,
            "url": (str(r.INSTURL) if isinstance(r.INSTURL, str) else ""),
            "public": int(r.CONTROL) == 1,
            "enrollment": int(num(r.UGDS) or 0),
            "admitRate": round(num(r.ADM_RATE), 3) if num(r.ADM_RATE) is not None else None,
            "sat25": int(sat25) if num(r.SATVR25) and num(r.SATMT25) else None,
            "sat75": int(sat75) if num(r.SATVR75) and num(r.SATMT75) else None,
            "satAvg": int(num(r.SAT_AVG)) if num(r.SAT_AVG) else None,
            "actMid": int(num(r.ACTCMMID)) if num(r.ACTCMMID) else None,
            "tuitionIn": int(tin) if tin is not None else None,
            "tuitionOut": int(tout) if tout is not None else None,
            "cost": int(num(r.COSTT4_A)) if num(r.COSTT4_A) else None,
            "gradRate": round(num(r.C150_4), 3) if num(r.C150_4) is not None else None,
            "earnings": int(num(r.MD_EARN_WNE_P10)) if num(r.MD_EARN_WNE_P10) else None,
        }
    return out


def load_eada(unitids):
    """Returns ({unitid: {"M"/"F": {sport: [expense, roster]}}}, {unitid: classification})."""
    import pandas as pd
    z = cached_zip(EADA_URL, "eada.zip")
    with z.open("schools.xlsx") as f:
        df = pd.read_excel(io.BytesIO(f.read()), usecols=["unitid", "classification_name", "Sports", "PARTIC_MEN",
                                                         "PARTIC_WOMEN", "EXP_MEN", "EXP_WOMEN"])
    df = df[df.unitid.isin(unitids)]
    teams, classes = {}, {}
    for _, r in df.iterrows():
        u = int(r.unitid)
        classes[u] = r.classification_name
        for key in EADA_SPORTS.get(r.Sports, []):
            for g, part, exp in (("M", r.PARTIC_MEN, r.EXP_MEN), ("F", r.PARTIC_WOMEN, r.EXP_WOMEN)):
                if (num(part) or 0) <= 0:
                    continue
                slot = teams.setdefault(u, {}).setdefault(g, {}).setdefault(key, [0, 0])
                slot[0] += num(exp) or 0
                slot[1] = max(slot[1], int(num(part)))
    return teams, classes


def strength_ranks(eada_teams):
    """Program strength 20-99: each team's budget ranked against every D1 team in the same sport and gender."""
    pools = {}
    for u, by_g in eada_teams.items():
        for g, sports in by_g.items():
            for key, (exp, _) in sports.items():
                pools.setdefault((key, g), []).append(exp)
    for v in pools.values():
        v.sort()

    def rank(key, g, exp):
        pool = pools[(key, g)]
        below = sum(1 for x in pool if x < exp)
        pct = below / max(1, len(pool) - 1)
        return int(round(20 + 79 * min(1, pct)))
    return rank


def enrich(schools):
    ids = json.load(open(IDS_FILE))
    unitids = set(ids.values())
    card = load_scorecard(unitids)
    eada, classes = load_eada(unitids)
    rank = strength_ranks(eada)
    for s in schools:
        u = ids.get(s["id"])
        s["unitid"] = u
        s.update(card.get(u, {}))
        teams = {"M": {}, "F": {}}
        if s["id"] in ACADEMIES:
            for g, keys in ACADEMIES[s["id"]].items():
                for k in keys:
                    teams[g][k] = [55, 0]  # budget unknown: treat as mid-pack, roster unknown
            s["footballLevel"] = "FBS"
        else:
            for g, sports in eada.get(u, {}).items():
                for k, (exp, roster) in sports.items():
                    teams[g][k] = [rank(k, g, exp), roster]
            cls = classes.get(u, "")
            if "football" in teams["M"]:
                s["footballLevel"] = "FBS" if "FBS" in cls else "FCS"
            else:
                s["footballLevel"] = None
        s["teams"] = teams


def main():
    os.makedirs(LOGO_DARK_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)
    teams = [t["team"] for t in get(SITE + "/teams?limit=1000")["sports"][0]["leagues"][0]["teams"]]
    confs = conference_map()
    ids = [t["id"] for t in teams]
    with ThreadPoolExecutor(16) as pool:
        loc = {i: (c, s, conf) for i, c, s, conf in pool.map(details, ids)}
        logos = dict(zip(ids, pool.map(download_logo, ids)))
        dark = dict(zip(ids, pool.map(lambda i: download_logo(i, LOGO_DARK, LOGO_DARK_DIR), ids)))

    schools = []
    for t in teams:
        city, state, (conf_name, conf_short) = loc.get(t["id"], ("", "", ("", "")))
        schools.append({
            "id": t["id"],
            "name": t.get("location") or t["shortDisplayName"],
            "mascot": t.get("name", ""),
            "abbr": t.get("abbreviation", ""),
            "conference": conf_name or confs.get(t["id"], "Independent"),
            "confShort": CONF_SHORT_FIX.get(conf_short, conf_short) or conf_name,
            "city": city,
            "state": state,
            "color": "#" + (t.get("color") or "333333"),
            "altColor": "#" + (t.get("alternateColor") or "ffffff"),
            "logo": f"assets/logos/{t['id']}.png" if logos.get(t["id"]) else "",
            "logoDark": f"assets/logos/dark/{t['id']}.png" if dark.get(t["id"]) else "",
        })
    schools.sort(key=lambda s: s["name"])
    enrich(schools)
    with open(DATA_FILE, "w") as f:
        f.write("// Generated by tools/build_schools.py. Do not edit by hand.\n")
        f.write("// teams: {M|F: {sport: [program strength 20-99, roster size]}}\n")
        f.write("window.SCHOOLS = [\n")
        f.write(",\n".join(json.dumps(x, separators=(",", ":"), ensure_ascii=False) for x in schools))
        f.write("\n];\n")
    missing = [s["name"] for s in schools if not s["state"]]
    print(f"{len(schools)} schools, {sum(logos.values())} logos, {sum(dark.values())} dark logos, {len(missing)} without state: {missing}")


if __name__ == "__main__":
    main()
