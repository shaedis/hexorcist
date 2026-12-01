#!/usr/bin/env python3
"""Rescan the local clones with the current CLI build and compare the result to the hand labels.

Needs the clones from scan.sh (ignored/powers-scan/src) and scan-wide.sh (ignored/powers-wide/src), and a built
CLI (`pnpm build`). Static analysis only. Usage: python3 docs/powers-scan/measure_precision.py [out_dir]
Prints, per rule, how labelled findings changed severity, so a rule fix can be judged on numbers.
"""
import collections, csv, glob, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/measure"
os.makedirs(OUT, exist_ok=True)
# Only repos that belong to one of the two labelled sets: wide-repos.txt and the 8 unique repos in labels.csv.
WIDE = {l.strip().replace("/", "_", 1) for l in open("docs/powers-scan/wide-repos.txt") if l.strip()}
CORE = {r["repo"].replace("/", "_", 1) for r in csv.DictReader(open("docs/powers-scan/labels.csv"))}
SRC = [d for d in sorted(glob.glob("ignored/powers-wide/src/*") + glob.glob("ignored/powers-scan/src/*"))
       if (os.path.basename(d) in WIDE and "powers-wide" in d) or (os.path.basename(d) in CORE and "powers-scan" in d)]

def scan(d):
    out = os.path.join(OUT, d.replace("/", "__") + ".json")
    r = subprocess.run(["node", "packages/cli/dist/index.js", "scan", d, "--format=json"], capture_output=True, text=True)
    open(out, "w").write(r.stdout)
    return d, json.loads(r.stdout) if r.stdout.strip() else None

with ThreadPoolExecutor(6) as ex:
    results = dict(ex.map(scan, SRC))

# (repo, file, rule) -> list of severities now
now = collections.defaultdict(list)
totals = collections.Counter()
for d, rep in results.items():
    if not rep:
        continue
    repo = os.path.basename(d).replace("_", "/", 1)
    for f in rep["findings"]:
        now[(repo, f["file"], f["ruleId"])].append(f["severity"])
        totals[(f["ruleId"], f["severity"])] += 1

rank = {"critical": 4, "high": 3, "medium": 2, "low": 1, "info": 0}
def top(sevs):
    return max(sevs, key=lambda s: rank[s]) if sevs else "none"

labelled = []  # (repo, file, rule, label)
for r in csv.DictReader(open("docs/powers-scan/wide-critical-labels.csv")):
    labelled.append((r["repo"], r["file"], r["rule"], r["label"]))
for r in csv.DictReader(open("docs/powers-scan/labels.csv")):
    if r["rule"] in ("ST-004", "ST-001"):
        labelled.append((r["repo"], r["file"], r["rule"], r["label"]))
labelled = sorted(set(labelled))

print(f"scanned {len(results)} repos")
for level in ("critical", "high"):
    print(f"\n{level} findings now, by rule:")
    for (rule, sev), n in sorted(totals.items()):
        if sev == level:
            print(f"  {rule:8} {n}")

print("\nlabelled findings: severity now (rows = rule + label)")
tab = collections.defaultdict(collections.Counter)
for repo, file, rule, label in labelled:
    tab[(rule, label)][top(now.get((repo, file, rule), []))] += 1
cols = ["critical", "high", "medium", "low", "info", "none"]
print(f"  {'rule/label':16}" + "".join(f"{c:>9}" for c in cols) + "    total")
for k in sorted(tab):
    print(f"  {k[0]+'/'+k[1]:16}" + "".join(f"{tab[k][c]:>9}" for c in cols) + f"{sum(tab[k].values()):>9}")

labelled_keys = {(r, f, ru) for r, f, ru, _ in labelled}
new_crit = [(k, v) for k, v in now.items() if "critical" in v and k not in labelled_keys]
print(f"\ncritical findings with no label (new or moved): {len(new_crit)}")
for (repo, file, rule), _ in new_crit[:15]:
    print(f"  {rule} {repo} {file}")
