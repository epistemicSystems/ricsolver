#!/usr/bin/env python3
# Curation aid for this family (not application code): cross-checks the <position>-<token>-sizes constraints of a
# draft grammar against the type-code availability matrix as the PDF *text layer* prints it (pdftoppm-free; column
# positions are exact, which is where vision reads shift). Run from the repo root:
#   python3 data/families/rexroth-a10vso-31/sources/availability-check.py data/families/rexroth-a10vso-31/drafts/grammar.draft.json
"""Deterministic cross-check: availability matrix rows (● ○ –) from the PDF text layer (pdftotext -layout,
column positions preserved) vs. the <positionId>-<token>-sizes constraints of a draft grammar."""
import json, re, subprocess, sys
pdf = "data/families/rexroth-a10vso-31/sources/RE92711-2026-03-02.pdf"
SIZES = ["18","28","45","71","88","100"]
BOX = {"01":"version","02":"unit","03":"mode","04":"size","05":"control","06":"series","07":"rot","08":"seals","09":"shaft","10":"flange","11":"ports","12":"throughdrive","13":"connector"}
rows = {}   # (positionId, code) -> set(sizes available)
box = None
for page in (2,3):
    t = subprocess.run(["pdftotext","-f",str(page),"-l",str(page),"-layout",pdf,"-"],capture_output=True,text=True).stdout
    header = None
    for line in t.splitlines():
        bm = re.match(r"\s{0,6}(\d{2})\s{2,}\S", line)
        if bm and bm.group(1) in BOX: box = BOX[bm.group(1)]
        m = re.search(r"\b18\s+28\s+45\s+71\s+88\s+100\b", line)
        if m:
            header = [line.index(s, m.start()) for s in SIZES]  # column x of each size
            # find each size label's actual x (labels are separated)
            xs=[]; pos=m.start()
            for s in SIZES:
                i=line.index(s,pos); xs.append(i+len(s)/2); pos=i+len(s)
            header=xs; continue
        if header and re.search(r"[●○–]", line):
            marks = [(mm.start(), mm.group()) for mm in re.finditer(r"[●○–]", line)]
            code = re.search(r"\s([A-Z0-9]{1,5})\s*$", line)
            if not code or len(marks) < 6: continue
            avail=set()
            for x,mark in marks:
                s = min(SIZES, key=lambda s: abs(header[SIZES.index(s)]-x))
                if mark in "●○": avail.add(s)
            rows[(box, code.group(1))] = avail
draft = json.load(open(sys.argv[1]))
cons = {c["id"]: c for c in draft["constraints"]}
tokens = [(p["id"], t["value"]) for p in draft["positions"] for t in p["tokens"] if p["id"] != "size"]
problems = 0
for pid, val in tokens:
    if (pid, val) not in rows: continue
    printed = rows[(pid, val)]; cid = f"{pid}-{val}-sizes"
    if printed == set(SIZES):
        if cid in cons: print(f"✗ {cid}: printed all-available but draft constrains to {cons[cid]['require']}"); problems += 1
        continue
    if cid not in cons: print(f"✗ {cid}: printed {sorted(printed, key=int)} but draft has no constraint"); problems += 1; continue
    req = set(cons[cid]["require"]["in"][1])
    if req != printed: print(f"✗ {cid}: printed {sorted(printed,key=int)} vs draft {sorted(req,key=int)}"); problems += 1
print(f"{sys.argv[1]}: {len(rows)} matrix rows read from the text layer; {problems} disagreement(s)")
