#!/usr/bin/env python3
"""Build docs/powers-scan/wide.html: a static, filterable list of the 378 repos in the wide scan.

Reads wide-summary.csv (verdict and counts per repo) and wide-critical-labels.csv (my labels of the critical
findings). Writes one self-contained HTML file with a small inline script for filtering. Offline, no network.
Run from the repo root: python3 docs/powers-scan/build_wide_html.py
"""
import collections, csv, html

E = html.escape
rows = list(csv.DictReader(open("docs/powers-scan/wide-summary.csv")))
labels = list(csv.DictReader(open("docs/powers-scan/wide-critical-labels.csv")))

# repos where a labelled agent-writes (TP) ST-004 critical is still critical after the precision fixes
writes = collections.Counter(
    l["repo"] for l in labels
    if l["rule"] == "ST-004" and l["label"] == "TP" and l.get("severity_after_precision_batch") == "critical"
)
verdict_order = {"Possessed": 0, "Haunted": 1, "Uneasy": 2, "Blessed": 3}
counts = collections.Counter(r["verdict"] for r in rows)
files = sum(int(r["files_scanned"]) for r in rows)
incomplete = sum(int(r["incomplete"]) for r in rows)
COLORS = {"Possessed": "#b8281c", "Haunted": "#b45f06", "Uneasy": "#8a6d00", "Blessed": "#1e7b43"}

rows.sort(key=lambda r: (verdict_order[r["verdict"]], -int(r["critical"]), -int(r["high"]), r["repo"].lower()))
body = []
for r in rows:
    repo = r["repo"]
    w = writes.get(repo, 0)
    note = f"{w} labelled" if w else ""
    inc = " (incomplete)" if r["incomplete"] == "1" else ""
    body.append(
        f'<tr data-v="{E(r["verdict"])}"><td><a href="https://github.com/{E(repo)}/tree/{E(r["commit"])}" '
        f'target="_blank" rel="noopener">{E(repo)}</a><div class="sha">commit {E(r["commit"])}</div></td>'
        f'<td><span class="b" style="background:{COLORS[r["verdict"]]}">{E(r["verdict"])}</span>{inc}</td>'
        f'<td class="n">{r["files_scanned"]}</td><td class="n">{r["critical"]}</td><td class="n">{r["high"]}</td>'
        f'<td class="n">{r["medium"]}</td><td>{E(note)}</td></tr>'
    )
chips = "".join(
    f'<button class="chip" data-f="{v}" aria-pressed="false">{v} <b>{counts[v]}</b></button>'
    for v in ("Possessed", "Haunted", "Uneasy", "Blessed")
)
page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hexorcist: 378 public Kiro Powers, pre-scanned</title>
<style>
:root{{--bg:#fafafa;--fg:#1b1b1b;--mute:#555;--card:#fff;--line:#d9d9d9}}
@media (prefers-color-scheme:dark){{:root{{--bg:#16181c;--fg:#ececec;--mute:#a9adb3;--card:#1f2228;--line:#363a42}}}}
body{{font-family:-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:28px 16px;background:var(--bg);color:var(--fg)}}
.wrap{{max-width:1150px;margin:auto}} h1{{margin:0 0 6px;font-size:26px}} .sub{{color:var(--mute);margin-bottom:16px}}
.note{{background:var(--card);border:1px solid var(--line);border-left:4px solid #8a6d00;padding:12px 14px;border-radius:6px;font-size:14px;line-height:1.5;margin-bottom:18px}}
.stats{{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px}} .stat{{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 16px}}
.stat b{{display:block;font-size:24px}} .chips{{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}}
.chip{{font:inherit;font-size:14px;padding:6px 12px;border:1px solid var(--line);background:var(--card);color:var(--fg);border-radius:16px;cursor:pointer}}
.chip[aria-pressed=true]{{outline:2px solid var(--fg)}} input{{font:inherit;padding:7px 10px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--fg);min-width:240px}}
table{{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line)}}
th,td{{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;font-size:14px;vertical-align:top}} th{{background:var(--bg)}} td.n{{text-align:right}}
.b{{color:#fff;padding:2px 9px;border-radius:12px;font-size:12px;font-weight:600}} .sha{{font-family:monospace;font-size:11px;color:var(--mute)}}
.tbl{{overflow-x:auto}} a{{color:inherit}}
</style></head><body><div class="wrap">
<h1>378 public Kiro Powers, pre-scanned</h1>
<div class="sub">Scanned 2026-12-01 with Hexorcist, static analysis only (nothing was run). {files:,} files; {incomplete} scans are incomplete.</div>
<div class="note"><b>How to read this.</b> These are automated verdicts from a heuristic scanner, not accusations. A verdict says the rules
found text that could steer an agent; it does not say the Power is malicious, and none of them is confirmed malicious. The first pass
found 101 critical findings and 72 were not real risks; after fixing five rules against hand labels, 41 remain. The last column counts
critical findings that tell the agent to write its own hook, steering or agent files (one reviewer's labels, see
<code>wide-critical-labels.csv</code>). This is a sample found by GitHub search, not every public Power. Method and limits: <code>WIDE.md</code>.</div>
<div class="stats"><div class="stat"><b>{len(rows)}</b>repos</div><div class="stat"><b>{files:,}</b>files</div>
<div class="stat"><b>41</b>critical findings</div><div class="stat"><b>{sum(1 for r in rows if writes.get(r["repo"]))}</b>repos with a labelled agent-writes finding</div></div>
<div class="chips" role="group" aria-label="Filter by verdict">{chips}<input id="q" type="search" placeholder="Search repo name" aria-label="Search repo name"></div>
<div class="tbl"><table><thead><tr><th>Repository (pinned commit)</th><th>Verdict</th><th>Files</th><th>Critical</th><th>High</th><th>Medium</th><th>Agent writes config</th></tr></thead>
<tbody id="rows">{''.join(body)}</tbody></table></div>
</div>
<script>
const rows=[...document.querySelectorAll('#rows tr')],chips=[...document.querySelectorAll('.chip')],q=document.getElementById('q');
function apply(){{const on=chips.filter(c=>c.getAttribute('aria-pressed')==='true').map(c=>c.dataset.f),t=q.value.trim().toLowerCase();
rows.forEach(r=>{{const ok=(!on.length||on.includes(r.dataset.v))&&(!t||r.textContent.toLowerCase().includes(t));r.hidden=!ok}})}}
chips.forEach(c=>c.addEventListener('click',()=>{{c.setAttribute('aria-pressed',c.getAttribute('aria-pressed')==='true'?'false':'true');apply()}}));
q.addEventListener('input',apply);
</script></body></html>"""
open("docs/powers-scan/wide.html", "w").write(page)
print(len(rows), "repos;", dict(counts), "| repos with agent-writes:", sum(1 for r in rows if writes.get(r["repo"])))
