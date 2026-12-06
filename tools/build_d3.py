#!/usr/bin/env python3
"""Builds js/data/schools-d3.js and downloads every NCAA Division III logo to assets/logos/d3/.

Same sources and method as build_d2.py (EADA for the school list and sports, NCAA.com for names,
conferences, colors and logos, College Scorecard for academics and cost). Run it after build_d2.py:
schools already in the D1 or D2 lists are skipped.

Run from the repo root:  python3 tools/build_d3.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# NCAA.com conference text -> (full name, short name). D3 conferences only. Some short names are
# also used by a D1 or D2 conference (MIAA, GNAC); the full name tells them apart.
CONFS = {
    "Allegheny Mountain Collegiate": ("Allegheny Mountain Collegiate Conference", "AMCC"),
    "American Rivers": ("American Rivers Conference", "A-R-C"),
    "American Southwest": ("American Southwest Conference", "ASC"),
    "Atlantic East": ("Atlantic East Conference", "Atlantic East"),
    "Carolinas": ("Conference Carolinas", "Carolinas"),
    "Centennial": ("Centennial Conference", "Centennial"),
    "City University of New York Athletic": ("City University of New York Athletic Conference", "CUNYAC"),
    "Coast-To-Coast Athletic": ("Coast to Coast Athletic Conference", "C2C"),
    "College  of Illinois & Wisconsin": ("College Conference of Illinois and Wisconsin", "CCIW"),
    "Collegiate  of the South": ("Collegiate Conference of the South", "CCS"),
    "Empire 8": ("Empire 8", "Empire 8"),
    "Great Northeast": ("Great Northeast Athletic Conference", "GNAC"),
    "Great Northeast Athletic": ("Great Northeast Athletic Conference", "GNAC"),
    "Heartland Collegiate Athletic": ("Heartland Collegiate Athletic Conference", "HCAC"),
    "Landmark": ("Landmark Conference", "Landmark"),
    "Liberty League": ("Liberty League", "Liberty League"),
    "Little East": ("Little East Conference", "Little East"),
    "Massachusetts State Collegiate Athletic": ("Massachusetts State Collegiate Athletic Conference", "MASCAC"),
    "Michigan Intercol. Ath. Assn.": ("Michigan Intercollegiate Athletic Association", "MIAA"),
    "Middle Atlantic": ("Middle Atlantic Conferences", "Middle Atlantic"),
    "Middle Atlantic  Commonwealth": ("MAC Commonwealth (Middle Atlantic Conferences)", "MAC Commonwealth"),
    "Middle Atlantic  Freedom": ("MAC Freedom (Middle Atlantic Conferences)", "MAC Freedom"),
    "Midwest": ("Midwest Conference", "Midwest Conf."),
    "Minnesota Intercollegiate Athletic": ("Minnesota Intercollegiate Athletic Conference", "MIAC"),
    "New England Small College Athletic": ("New England Small College Athletic Conference", "NESCAC"),
    "New England Women's and Men's Athletic": ("New England Women's and Men's Athletic Conference", "NEWMAC"),
    "New Jersey Athletic": ("New Jersey Athletic Conference", "NJAC"),
    "North Atlantic": ("North Atlantic Conference", "NAC"),
    "North Coast Athletic": ("North Coast Athletic Conference", "NCAC"),
    "Northern Athletics Collegiate": ("Northern Athletics Collegiate Conference", "NACC"),
    "Northwest": ("Northwest Conference", "NWC"),
    "Ohio Athletic": ("Ohio Athletic Conference", "OAC"),
    "Old Dominion Athletic Conf.": ("Old Dominion Athletic Conference", "ODAC"),
    "Presidents' Athletic": ("Presidents' Athletic Conference", "PAC"),
    "Skyline": ("Skyline Conference", "Skyline"),
    "Southern Athletic Association": ("Southern Athletic Association", "SAA"),
    "Southern California Intercollegiate Athletic Conf.": ("Southern California Intercollegiate Athletic Conference", "SCIAC"),
    "Southern Collegiate Athletic": ("Southern Collegiate Athletic Conference", "SCAC"),
    "St. Louis Intercollegiate Athletic": ("St. Louis Intercollegiate Athletic Conference", "SLIAC"),
    "State University of New York Athletic": ("State University of New York Athletic Conference", "SUNYAC"),
    "USA South": ("USA South Athletic Conference", "USA South"),
    "USA South Athletic": ("USA South Athletic Conference", "USA South"),
    "United East": ("United East Conference", "United East"),
    "University Athletic Association": ("University Athletic Association", "UAA"),
    "Upper Midwest Athletic": ("Upper Midwest Athletic Conference", "UMAC"),
    "Wisconsin Intercollegiate Athletic": ("Wisconsin Intercollegiate Athletic Conference", "WIAC"),
    "of New England": ("Conference of New England", "CNE"),
    "Independent": ("Independent", "Independent"),
}

# Checked by hand: EADA name -> NCAA.com slug (None = leave out: no NCAA.com page, a school that
# closed, or one whose teams are already listed under another school).
OVERRIDE = {
    "Massachusetts Institute of Technology": "mit",
    "Pomona College": "pomona-pitzer",        # Pomona-Pitzer is one athletics program
    "Pitzer College": None,
    "Hobart William Smith Colleges": "hobart",
    "United States Merchant Marine Academy": "merchant-marine",
    "University of Hartford": "hartford",     # moved from D1 to D3 in 2023-24; NCAA.com still says D1
    "State University of New York at Cortland": "suny-cortland",
    "SUNY Brockport": None,                   # no NCAA.com page
    "State University of New York at Oswego": "oswego-st",
    "State University of New York at New Paltz": "suny-new-paltz",
    "SUNY Buffalo State University": "buffalo-st",
    "SUNY College of Agriculture and Technology at Cobleskill": "cobleskill-st",
    "SUNY College of Technology at Alfred": "alfred-st",
    "SUNY Morrisville": None,
    "Pennsylvania State University-Penn State Abington": "penn-st-abington",
    "Pennsylvania State University-Penn State Altoona": "penn-st-altoona",
    "Pennsylvania State University-Penn State Berks": "penn-st-berks",
    "Pennsylvania State University-Penn State Erie-Behrend College": "penn-st-behrend",
    "Pennsylvania State University-Penn State Harrisburg": "penn-st-harrisburg",
    "Pennsylvania College of Technology": "penn-tech",
    "Saint Mary's University of Minnesota": "st-marys-mn",
    "CUNY Bernard M Baruch College": "baruch",
    "College of Our Lady of the Elms": "elms",
    "Cairn University-Langhorne": "cairn",
    "Rosemont College": None,                 # closed in 2025
    "New Jersey City University": None,
    "Anna Maria College": None,
    "Trinity Washington University": None,
    "William Peace University": None,
    "University of Valley Forge": None,
    "Columbia-Greene Community College": None,
    "Carlow University": None,
    "Mississippi University for Women": None,
    "Johnson & Wales University-Charlotte": None,
}

# slug -> conference text, where NCAA.com shows the wrong one (or none)
CONF_FIX = {"william-smith": "Liberty League", "wellesley": "New England Women's and Men's Athletic",
            "st-catherine": "Minnesota Intercollegiate Athletic"}

# Names NCAA.com shortens further than a broadcast would.
NAME_FIX = {
    "Suny-Oswego": "SUNY Oswego", "Suny-Cobleskill": "SUNY Cobleskill", "Hobart": "Hobart and William Smith",
    "Pomona-Pitzer": "Pomona-Pitzer", "Claremont-M-S": "Claremont-Mudd-Scripps",
    "Chris. Newport": "Christopher Newport", "Colorado Col.": "Colorado College", "Concordia (Wis.)": "Concordia (WI)",
    "Connecticut Col.": "Connecticut College", "East. Mennonite": "Eastern Mennonite", "Emmanuel (Mass.)": "Emmanuel (MA)",
    "Frank. & Marsh.": "Franklin & Marshall", "Gust. Adolphus": "Gustavus Adolphus", "Illinois Col.": "Illinois College",
    "Me.-Farmington": "Maine-Farmington", "Me.-Presque Isle": "Maine-Presque Isle", "Milwaukee Engr.": "MSOE",
    "Mt. Aloysius": "Mount Aloysius", "Mt. St. Mary (NY)": "Mount Saint Mary (NY)", "Mt. St. Vincent": "Mount Saint Vincent",
    "New England Col.": "New England College", "New York U.": "NYU", "Penn St. Brandywine": "Penn State-Brandywine",
    "Pitt.-Bradford": "Pitt-Bradford", "Pitt.-Greensburg": "Pitt-Greensburg", "Rhode Island Col.": "Rhode Island College",
    "Saint Mary's (Minn.)": "Saint Mary's (MN)", "Southern Me.": "Southern Maine", "St. Joseph's (Brkln)": "St. Joseph's (Brooklyn)",
    "St. Joseph's (Me.)": "Saint Joseph's (ME)", "Suny-Old-Westbury": "SUNY Old Westbury", "Washington & Jeff.": "Washington & Jefferson",
    "Washington Col.": "Washington College", "Washington-St. Louis": "WashU", "Wentworth Inst.": "Wentworth",
    "Western New Eng.": "Western New England", "St. Thomas Houston": "St. Thomas (TX)",
}

# Nicknames missing from NCAA.com.
MASCOT_FIX = {"alverno": "Inferno", "cedar-crest": "Falcons", "dean-college": "Bulldogs", "notre-dame-md": "Gators", "penn-tech": "Wildcats",
              "st-catherine": "Wildcats", "st-joseph-ct": "Blue Jays", "wellesley": "Blue"}

if __name__ == "__main__":
    import build_d2
    build_d2.main("D3")
