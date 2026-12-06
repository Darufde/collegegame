#!/usr/bin/env python3
"""Builds js/data/schools-d2.js (or schools-d3.js) and downloads every NCAA Division II (or III) logo
to assets/logos/d2/ (or d3/).

Sources:
  - U.S. Dept. of Education, Equity in Athletics (EADA) 2024-25: the list of NCAA Division II and III
    schools (with their federal institution IDs), the sports each one sponsors, roster sizes and
    team budgets (used for program strength).
  - NCAA.com school pages: short name, conference, nickname, colors and logos (SVG).
  - U.S. Dept. of Education, College Scorecard: admission rate, SAT/ACT, enrollment,
    tuition, graduation rate and earnings.
EADA schools are matched to NCAA.com by full institution name, and each match is checked
against the division and state on its NCAA.com page.

Needs pandas and openpyxl (for the EADA spreadsheet). Reuses the downloads in tools/.cache/.
Run from the repo root:  python3 tools/build_d2.py   (Division II)
                         python3 tools/build_d3.py   (Division III; run it after build_d2.py)
"""
import difflib
import io
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_schools as B  # noqa: E402

NCAA = "https://www.ncaa.com"
SVG_DIR = os.path.join(B.CACHE, "ncaa_logos")                     # NCAA.com originals
RASTERIZE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rasterize_logos.js")
PAGES = os.path.join(B.CACHE, "ncaa")
STATES = set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY "
             "NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split())

# Color names on NCAA.com -> hex, for picking a second team color.
COLOR_NAMES = {
    "black": "#111111", "white": "#ffffff", "silver": "#a7a9ac", "gray": "#7c878e", "grey": "#7c878e",
    "red": "#c8102e", "scarlet": "#bb0000", "cardinal": "#9d2235", "crimson": "#9e1b32", "maroon": "#6d1f2a",
    "burgundy": "#7c2340", "garnet": "#73000a", "wine": "#722f37", "orange": "#ff6a13", "burnt orange": "#bf5700",
    "gold": "#ffb81c", "old gold": "#cfb87c", "vegas gold": "#c5b358", "yellow": "#ffd100", "athletic gold": "#ffb81c",
    "green": "#00843d", "kelly green": "#4cbb17", "forest green": "#154734", "hunter green": "#355e3b",
    "dark green": "#154734", "emerald": "#009b77", "teal": "#00838f", "aqua": "#00a3ad",
    "blue": "#0033a0", "royal blue": "#0033a0", "royal": "#0033a0", "navy": "#0c2340", "navy blue": "#0c2340",
    "dark blue": "#0c2340", "light blue": "#6cace4", "columbia blue": "#9bcbeb", "carolina blue": "#7bafd4",
    "sky blue": "#6cace4", "powder blue": "#9bcbeb", "purple": "#4f2683", "violet": "#5f259f", "lavender": "#a28fc8",
    "brown": "#4e3629", "tan": "#c4a77d", "cream": "#f3e9d2", "copper": "#b87333", "bronze": "#8c6239",
}


def norm(name):
    n = name.lower().replace("&", " and ").replace("-", " ").replace("'", "")
    n = re.sub(r"[^a-z0-9 ]", " ", n)
    n = re.sub(r"\bthe\b", " ", n)
    n = re.sub(r"\bst\b", "saint", n)
    return re.sub(r"\s+", " ", n).strip()


def ncaa_index():
    path = os.path.join(B.CACHE, "ncaa_index.json")
    if os.path.exists(path):
        return json.load(open(path))
    rows = []
    for page in range(0, 40):
        html = B.get(f"{NCAA}/schools-index/{page}", raw=True)
        if not html:
            break
        found = re.findall(r'<td><a href="/schools/([^"]+)">([^<]+)</a></td>\s*<td>([^<]*)</td>', html.decode("utf-8"))
        if not found:
            break
        rows += [{"slug": s, "short": unescape(a), "full": unescape(b)} for s, a, b in found]
    os.makedirs(B.CACHE, exist_ok=True)
    json.dump(rows, open(path, "w"))
    return rows


def unescape(s):
    return (s.replace("&amp;", "&").replace("&#039;", "'").replace("&#39;", "'").replace("&quot;", '"')
            .replace("&lt;", "<").replace("&gt;", ">").strip())


def page(slug):
    os.makedirs(PAGES, exist_ok=True)
    path = os.path.join(PAGES, slug + ".html")
    if not os.path.exists(path):
        html = B.get(f"{NCAA}/schools/{slug}", raw=True)
        if not html:
            return None
        open(path, "wb").write(html)
    html = open(path, encoding="utf-8").read()
    info = {"slug": slug}
    m = re.search(r'<div class="division-location">\s*(.*?)\s*</div>', html, re.S)
    if m:
        parts = [p.strip() for p in re.sub(r"\s+", " ", m.group(1)).split(" - ")]
        info["division"] = parts[0] if len(parts) > 1 else None
        info["city"], _, info["state"] = parts[-1].rpartition(", ")
    m = re.search(r'<header class="school-header"\s+style="background-color: (#[0-9A-Fa-f]{6})"', html)
    info["hex"] = m.group(1).lower() if m else None
    for dt, dd in re.findall(r"<dt>(.*?)</dt>\s*<dd>(.*?)</dd>", html, re.S):
        info[dt.strip().lower()] = unescape(re.sub(r"<[^>]+>", "", dd))
    return info


def safe_svg(data):
    text = data.decode("utf-8", "replace")
    if not text.lstrip().startswith(("<?xml", "<svg")) or re.search(r"<script|javascript:|\son\w+\s*=|<foreignObject", text, re.I):
        return None
    return data


def download_svg(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return True
    data = B.get(url, raw=True)
    data = data and safe_svg(data)
    if not data:
        return False
    open(path, "wb").write(data)
    return True


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def dist(a, b):
    return sum((x - y) ** 2 for x, y in zip(rgb(a), rgb(b))) ** 0.5


def alt_color(primary, colors_text):
    names = [c.strip().lower() for c in re.split(r",|&|\band\b|/", colors_text or "") if c.strip()]
    hexes = [COLOR_NAMES[n] for n in names if n in COLOR_NAMES]
    if not primary:
        return (hexes[0] if hexes else "#333333"), (hexes[1] if len(hexes) > 1 else "#ffffff")
    rest = [h for h in hexes if dist(h, primary) > 90]
    # A dark primary reads best against a light accent and vice versa; take the first listed color that contrasts.
    return primary, (rest[0] if rest else "#ffffff")


# NCAA.com short names use newspaper (AP) abbreviations for states.
AP = {"Ala.": "Alabama", "Ariz.": "Arizona", "Ark.": "Arkansas", "Calif.": "California", "Colo.": "Colorado",
      "Conn.": "Connecticut", "Del.": "Delaware", "Fla.": "Florida", "Ga.": "Georgia", "Ill.": "Illinois",
      "Ind.": "Indiana", "Kan.": "Kansas", "Ky.": "Kentucky", "La.": "Louisiana", "Md.": "Maryland",
      "Mass.": "Massachusetts", "Mich.": "Michigan", "Minn.": "Minnesota", "Miss.": "Mississippi", "Mo.": "Missouri",
      "Mont.": "Montana", "Neb.": "Nebraska", "Nev.": "Nevada", "N.M.": "New Mexico", "Okla.": "Oklahoma",
      "Ore.": "Oregon", "Pa.": "Pennsylvania", "Tenn.": "Tennessee", "Tex.": "Texas", "Va.": "Virginia",
      "Vt.": "Vermont", "Wash.": "Washington", "Wis.": "Wisconsin", "Wyo.": "Wyoming", "W. Va.": "West Virginia",
      "N.C.": "North Carolina", "S.C.": "South Carolina", "N.D.": "North Dakota", "S.D.": "South Dakota"}


def game_name(short):
    n = short
    for k in sorted(AP, key=len, reverse=True):
        n = re.sub(r"(?<![A-Za-z])" + re.escape(k) + r"(?=[\s\-(]|$)", AP[k], n)
    n = re.sub(r"\bSt\.(?= \(|$|-)", "State", n)
    n = re.sub(r"^Cal St\.", "Cal State", n)
    return re.sub(r"\s+", " ", n).strip()


FILLER = {"university", "college", "of", "the", "at", "and", "in", "campus", "main"}
STATE_NAMES = sorted({v.lower() for v in AP.values()} | {"new york", "new jersey", "new hampshire", "rhode island",
                                                         "hawaii", "alaska", "maine", "iowa", "ohio", "utah", "idaho"},
                     key=len, reverse=True)

# Checked by hand: EADA name -> NCAA.com slug (None = leave out: a merged multi-campus system,
# or a school too new to its division to have an NCAA.com page).
OVERRIDE = {
    "California State Polytechnic University-Pomona": "cal-poly-pomona",
    "California State Polytechnic University-Humboldt": "humboldt-st",
    "Missouri University of Science and Technology": "missouri-snt",
    "University of North Carolina at Pembroke": "unc-pembroke",
    "William Jessup University": "jessup",
    "Embry-Riddle Aeronautical University-Daytona Beach": "embry-riddle-fl",
    "Florida Institute of Technology": "florida-tech",
    "Bloomfield College of Montclair State University": None,
    "Emory & Henry University": "emory-henry",
    "Georgia College & State University": "georgia-college",
    "Dominican University of California": "dominican-ca",
    "Vanguard University of Southern California": None,
    "Pennsylvania Western University": None,
    "Commonwealth University of Pennsylvania": None,
    "College of Biblical Studies-Houston": None,
    "University of Jamestown": None,
    "Sonoma State University": None,  # cut its athletics program in 2025
}

# NCAA.com conference text -> (full name, short name). D2 conferences only.
CONFS = {
    "Rocky Mountain Athletic": ("Rocky Mountain Athletic Conference", "RMAC"),
    "Northeast 10": ("Northeast-10 Conference", "NE10"),
    "Gulf South": ("Gulf South Conference", "Gulf South"),
    "Great Northwest Athletic": ("Great Northwest Athletic Conference", "GNAC"),
    "Southern Intercol. Ath. Conf.": ("Southern Intercollegiate Athletic Conference", "SIAC"),
    "SIAC": ("Southern Intercollegiate Athletic Conference", "SIAC"),
    "Lone Star": ("Lone Star Conference", "Lone Star"),
    "Great American": ("Great American Conference", "GAC"),
    "Great Midwest Athletic": ("Great Midwest Athletic Conference", "G-MAC"),
    "Peach Belt": ("Peach Belt Conference", "Peach Belt"),
    "Northern Sun Intercollegiate": ("Northern Sun Intercollegiate Conference", "NSIC"),
    "Sunshine State": ("Sunshine State Conference", "Sunshine State"),
    "Carolinas": ("Conference Carolinas", "Carolinas"),
    "Pacific West": ("Pacific West Conference", "PacWest"),
    "Central Intercollegiate Athletic Association": ("Central Intercollegiate Athletic Association", "CIAA"),
    "Central Atlantic Collegiate": ("Central Atlantic Collegiate Conference", "CACC"),
    "CCAA": ("California Collegiate Athletic Association", "CCAA"),
    "California Collegiate Athletic Association": ("California Collegiate Athletic Association", "CCAA"),
    "South Atlantic": ("South Atlantic Conference", "SAC"),
    "Mid-America Intercollegiate Athletics Association": ("Mid-America Intercollegiate Athletics Association", "MIAA"),
    "MIAA": ("Mid-America Intercollegiate Athletics Association", "MIAA"),
    "Mountain East": ("Mountain East Conference", "MEC"),
    "East Coast": ("East Coast Conference", "ECC"),
    "GLIAC": ("Great Lakes Intercollegiate Athletic Conference", "GLIAC"),
    "Great Lakes Intercollegiate Athletic": ("Great Lakes Intercollegiate Athletic Conference", "GLIAC"),
    "Great Lakes Valley": ("Great Lakes Valley Conference", "GLVC"),
    "GLVC": ("Great Lakes Valley Conference", "GLVC"),
    "Pennsylvania State Athletic": ("Pennsylvania State Athletic Conference", "PSAC"),
    "PSAC": ("Pennsylvania State Athletic Conference", "PSAC"),
    "Independent": ("Independent", "Independent"),
}
CONF_FIX = {"texas-womans": "Lone Star", "ursuline": "Great Midwest Athletic"}  # NCAA.com shows these wrong

# Names NCAA.com shortens further than a broadcast would.
NAME_FIX = {
    "Alas. Anchorage": "Alaska Anchorage", "Alas. Fairbanks": "Alaska Fairbanks", "Cal State Dom. Hills": "Cal State Dominguez Hills",
    "Christian Bros.": "Christian Brothers", "Dist. Columbia": "District of Columbia", "Palm Beach Atl.": "Palm Beach Atlantic",
    "Pitt.-Johnstown": "Pitt-Johnstown", "San Fran. State": "San Francisco State", "Southern N.H.": "Southern New Hampshire",
    "Minnesota St. Mankato": "Minnesota State Mankato", "Minnesota St. Moorhead": "Minnesota State Moorhead",
    "Montana St. Billings": "Montana State Billings", "St. Leo": "Saint Leo", "St. Anselm": "Saint Anselm",
    "St. Michael's": "Saint Michael's", "Dominican (Cal.)": "Dominican (CA)", "Emmanuel (Ga.)": "Emmanuel (GA)",
    "Union (Tenn.)": "Union (TN)", "Metro State": "MSU Denver", "Colo-Springs": "UCCS", "Mo.-St. Louis": "Missouri-St. Louis",
    "Arkansas - Fort Smith": "Arkansas-Fort Smith", "Illinois- Springfield": "Illinois Springfield",
}


def core(name):
    n = norm(name).replace("california state", "cal state").replace("cuny", " ")
    for st in STATE_NAMES:
        n = re.sub(r"\bof " + st + r"\b", " ", n)
    return " ".join(w for w in n.split() if w not in FILLER)


def similarity(a, b):
    r = difflib.SequenceMatcher(None, a, b).ratio()
    # The distinctive first word has to be there (Kutztown is not Clarion, whatever else they share).
    return r if a.split()[:1] and a.split()[0] in b.split() else r * 0.7


def abbr_for(name, espn_abbr):
    if espn_abbr:
        return espn_abbr
    words = [w for w in re.findall(r"[A-Za-z]+", name) if w.lower() not in ("of", "the", "at", "and")]
    return "".join(w[0] for w in words).upper()[:4] if len(words) > 1 else name[:4].upper()


def load_eada_div(prefix):
    import pandas as pd
    z = B.cached_zip(B.EADA_URL, "eada.zip")
    with z.open("schools.xlsx") as f:
        df = pd.read_excel(io.BytesIO(f.read()), usecols=["unitid", "institution_name", "city_txt", "state_cd",
                                                         "classification_name"])
    df = df.drop_duplicates("unitid")
    df = df[df.classification_name.str.startswith(prefix, na=False) & df.state_cd.isin(STATES)]
    return [{"unitid": int(r.unitid), "name": r.institution_name, "city": r.city_txt, "state": r.state_cd,
             "football": "with football" in r.classification_name} for _, r in df.iterrows()]


def espn_abbrs():
    """ESPN abbreviations for non-D1 teams, keyed by normalized location (only when unambiguous)."""
    path = os.path.join(B.CACHE, "espn_abbr.json")
    if os.path.exists(path):
        return json.load(open(path))
    refs = []
    for n in (1, 2):
        refs += [i["$ref"] for i in (B.get(f"{B.CORE}?limit=1000&page={n}") or {}).get("items", [])]

    def one(ref):
        d = B.get(ref.split("?")[0].replace("http://", "https://")) or {}
        return d.get("location") or "", d.get("abbreviation") or ""
    with ThreadPoolExecutor(16) as pool:
        pairs = list(pool.map(one, refs))
    out, seen = {}, {}
    for loc, ab in pairs:
        k = norm(loc)
        seen[k] = seen.get(k, 0) + 1
        out[k] = ab
    out = {k: v for k, v in out.items() if seen[k] == 1 and v}
    json.dump(out, open(path, "w"))
    return out


def match(eada, index):
    """Candidate NCAA.com entries for each EADA school: an exact full-name match, else the closest names."""
    by_full = {}
    for r in index:
        by_full.setdefault(norm(r["full"]), []).append(r)
    keys = [(r, core(r["full"]), core(game_name(r["short"]))) for r in index]
    pairs = []
    for s in eada:
        if s["name"] in OVERRIDE:
            slug = OVERRIDE[s["name"]]
            pairs.append((s, [(r, 2.0) for r in index if r["slug"] == slug]))  # 2 = checked by hand
            continue
        exact = by_full.get(norm(s["name"]))
        if exact:
            pairs.append((s, [(r, 1.0) for r in exact]))
            continue
        k = core(s["name"])
        # Capped below 1 so a fuzzy match never passes as exact ("Georgia College & State" is not Georgia State).
        scored = [(r, min(0.99, max(similarity(k, a), similarity(k, b)))) for r, a, b in keys]
        scored.sort(key=lambda x: -x[1])
        pairs.append((s, scored[:6]))
    return pairs


def unitids_in(path):
    """Federal IDs of the schools already in a generated data file."""
    if not os.path.exists(path):
        return set()
    return {int(u) for u in re.findall(r'"unitid":(\d+)', open(path, encoding="utf-8").read())}


# Per division: which EADA rows, what NCAA.com calls it, where the output goes, the strength scale
# (D2 sits below D1 on the same 20-99 scale, D3 below D2) and the hand-made fixes.
DIVISIONS = {
    "D2": {"eada": "NCAA Division II ", "ncaa": "Division II", "folder": "d2", "scale": (5, 0.45),
           "confs": lambda: CONFS, "override": lambda: OVERRIDE, "conf_fix": lambda: CONF_FIX, "name_fix": lambda: NAME_FIX,
           "mascot_fix": lambda: {}},
    "D3": {"eada": "NCAA Division III ", "ncaa": "Division III", "folder": "d3", "scale": (3, 0.34),
           "confs": lambda: d3().CONFS, "override": lambda: d3().OVERRIDE, "conf_fix": lambda: d3().CONF_FIX,
           "name_fix": lambda: {**NAME_FIX, **d3().NAME_FIX}, "mascot_fix": lambda: d3().MASCOT_FIX},
}


def d3():
    import build_d3  # the D3 conference list and hand checks live there
    return build_d3


def main(division="D2"):
    cfg = DIVISIONS[division]
    global OVERRIDE
    OVERRIDE = cfg["override"]()
    confs, conf_fix, name_fix, mascot_fix = cfg["confs"](), cfg["conf_fix"](), cfg["name_fix"](), cfg["mascot_fix"]()
    folder = cfg["folder"]
    logo_dir = os.path.join(B.ROOT, "assets", "logos", folder)    # 200x200 PNGs, like the D1 logos
    data_file = os.path.join(B.ROOT, "js", "data", f"schools-{folder}.js")
    os.makedirs(os.path.join(SVG_DIR, "dark"), exist_ok=True)
    eada = load_eada_div(cfg["eada"])
    index = ncaa_index()
    print(f"{len(eada)} {division} schools in EADA, {len(index)} schools on NCAA.com")
    pairs = match(eada, index)
    slugs = sorted({r["slug"] for _, cands in pairs for r, _ in cands})
    with ThreadPoolExecutor(8) as pool:
        pages = dict(zip(slugs, pool.map(page, slugs)))
    # A few schools are mid-move to a higher division (or play up in one sport) and NCAA.com already
    # says so; EADA's classification wins unless the school is already in a higher division's list.
    d1 = set(json.load(open(B.IDS_FILE)).values())
    if division == "D3":
        d1 |= unitids_in(os.path.join(B.ROOT, "js", "data", "schools-d2.js"))
    here = cfg["ncaa"]
    up = {"Division II": ("Division II", "Division I"), "Division III": ("Division III", "Division II")}[here]
    chosen, missing, fuzzy, taken = [], [], [], set()
    pairs.sort(key=lambda p: -max([sc for _, sc in p[1]] or [0]))  # best matches claim their slug first
    for s, cands in pairs:
        if s["unitid"] in d1:
            continue
        ok = [(r, sc) for r, sc in cands if sc >= 0.6 and pages.get(r["slug"])
              and pages[r["slug"]].get("state") in (s["state"], "")
              and (sc == 2 or pages[r["slug"]].get("division") in ((*up, None) if sc == 1 else (here, None)))]
        if ok and ok[0][0]["slug"] in taken:
            ok = []
        if ok:
            r, sc = ok[0]
            taken.add(r["slug"])
            chosen.append((s, r, pages[r["slug"]]))
            if sc < 1 or sc == 2:
                fuzzy.append(f"{s['name']} ({s['state']}) -> {r['short']} / {r['full']} [{sc:.2f}]")
        else:
            missing.append(s["name"])
    unitids = {s["unitid"] for s, _, _ in chosen}
    unknown = sorted({info.get("conference", "") for _, r, info in chosen if conf_fix.get(r["slug"], info.get("conference", "")) not in confs})
    if unknown:
        print("conferences not in the list (shown as Independent):", unknown)
    card = B.load_scorecard(unitids)
    teams_by_u, _ = B.load_eada(unitids)
    rank = B.strength_ranks(teams_by_u)
    abbrs = espn_abbrs()

    def logos(slug):
        light = download_svg(f"{NCAA}/sites/default/files/images/logos/schools/bgl/{slug}.svg", os.path.join(SVG_DIR, slug + ".svg"))
        dark = download_svg(f"{NCAA}/sites/default/files/images/logos/schools/bgd/{slug}.svg", os.path.join(SVG_DIR, "dark", slug + ".svg"))
        return light, dark
    with ThreadPoolExecutor(8) as pool:
        got = dict(zip([r["slug"] for _, r, _ in chosen], pool.map(logos, [r["slug"] for _, r, _ in chosen])))

    schools = []
    for s, r, info in chosen:
        slug = r["slug"]
        name = game_name(r["short"])
        name = name_fix.get(name, name_fix.get(r["short"], name))
        conf_full, conf_short = confs.get(conf_fix.get(slug, info.get("conference", "")), ("Independent", "Independent"))
        color, alt = alt_color(info.get("hex"), info.get("colors"))
        light, dark = got.get(slug, (False, False))
        teams = {"M": {}, "F": {}}
        for g, sports in teams_by_u.get(s["unitid"], {}).items():
            for k, (exp, roster) in sports.items():
                # D2 programs sit below D1 on the same 20-99 scale: the best D2 budgets overlap the smallest D1 ones.
                # D3 programs sit below D2.
                lo, step = cfg["scale"]
                teams[g][k] = [int(round(lo + step * (rank(k, g, exp) - 20))), roster]
        rec = {
            "id": f"{folder}-" + slug,
            "division": division,
            "name": name,
            "mascot": info.get("nickname") or mascot_fix.get(slug, ""),
            "abbr": abbr_for(name, abbrs.get(norm(name))),
            "conference": conf_full,
            "confShort": conf_short,
            "city": s["city"],
            "state": s["state"],
            "color": color,
            "altColor": alt,
            "logo": f"assets/logos/{folder}/{slug}.png" if light else "",
            "logoDark": f"assets/logos/{folder}/dark/{slug}.png" if dark else "",
            "unitid": s["unitid"],
        }
        rec.update(card.get(s["unitid"], {}))
        rec["footballLevel"] = division if "football" in teams["M"] else None
        rec["teams"] = teams
        schools.append(rec)
    schools.sort(key=lambda x: x["name"])
    # Rasterize the SVGs to 200x200 PNGs with the headless Chromium that Playwright ships.
    slugs = [x["id"][len(folder) + 1:] for x in schools]
    res = subprocess.run(["node", RASTERIZE, SVG_DIR, logo_dir, *slugs], cwd=B.ROOT)
    if res.returncode:
        sys.exit("logo rasterizing failed: needs Node.js with Playwright (npm i playwright && npx playwright install chromium)")
    # Drop logos left over from schools that are no longer in the list.
    keep = {s + ".png" for s in slugs}
    for d in (logo_dir, os.path.join(logo_dir, "dark")):
        for f in os.listdir(d):
            if os.path.isfile(os.path.join(d, f)) and f not in keep:
                os.remove(os.path.join(d, f))
    with open(data_file, "w") as f:
        f.write(f"// Generated by tools/build_{folder}.py. Do not edit by hand.\n")
        f.write(f"// NCAA {here} schools; same shape as schools.js (teams: {{M|F: {{sport: [strength, roster]}}}}).\n")
        f.write("window.SCHOOLS = (window.SCHOOLS || []).concat([\n")
        f.write(",\n".join(json.dumps(x, separators=(",", ":"), ensure_ascii=False) for x in schools))
        f.write("\n]);\n")
    print(f"{len(schools)} {division} schools written, {sum(1 for v in got.values() if v[0])} logos, "
          f"{sum(1 for v in got.values() if v[1])} dark logos")
    print(f"{len(missing)} not matched: {missing}")
    print("matched by similar name (check these):\n  " + "\n  ".join(fuzzy))


if __name__ == "__main__":
    main()
