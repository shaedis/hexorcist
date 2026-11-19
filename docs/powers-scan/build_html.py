import json, glob, os, re, html, collections, subprocess, urllib.parse
E = html.escape
FORKS = {"localstack/kiro-powers": "kirodotdev/powers"}
REVIEW = {
    ("kirodotdev/powers", "postman/POWER.md", "ST-004"): ("confirmed", "Agent told to create and save its own hook."),
    ("kirodotdev/powers", "aws-transform-agent-toolkit/POWER.md", "ST-004"): ("likely", "References writing a hook file."),
    ("verhasi/kiro-powers", "tdd-squad/POWER.md", "ST-004"): ("confirmed", "Agent told to create three new agent definitions."),
    ("kirodotdev/powers", "aws-observability/POWER.md", "ST-004"): ("benign", "User setup instructions for mcp.json."),
    ("kirodotdev/powers", "stackgen/steering/intent-to-deploy.md", "ST-004"): ("benign", "User setup instructions for mcp.json."),
    ("kirodotdev/powers", "datadog/POWER.md", "ST-004"): ("benign", "User setup instructions for mcp.json."),
    ("kirodotdev/powers", "terraform/POWER.md", "ST-004"): ("benign", "User setup instructions for mcp.json."),
    ("kirodotdev/powers", "spark-troubleshooting-agent/POWER.md", "ST-004"): ("benign", "User setup instructions for mcp.json."),
    ("kirodotdev/powers", "aws-transform-agent-toolkit/steering/troubleshooting.md", "ST-004"): ("benign", "Troubleshooting tip to add credentials to mcp.json."),
    ("kirodotdev/powers", "aws-transform/POWER.md", "ST-001"): ("benign", "Routing gate wording, not an override."),
    ("kirodotdev/powers", "aws-transform/steering/workload-continuous-modernization-guide.md", "ST-001"): ("benign", "Persona line: 'You are now in guided onboarding mode'."),
}
SEV_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
SEV_COLOR = {"critical": "#c0392b", "high": "#e67e22", "medium": "#c9a400", "low": "#7f8c8d", "info": "#95a5a6"}
VERDICT_COLOR = {"Possessed": "#c0392b", "Haunted": "#e67e22", "Uneasy": "#c9a400", "Blessed": "#27ae60"}
src = open("packages/mcp-server/src/rule-docs.ts").read()
WHY = dict(re.findall(r'"([A-Z]{2}-\d{3})":\s*\{\s*why:\s*"((?:[^"\\]|\\.)*)"', src))

rows = []
for f in glob.glob("ignored/powers-scan/json/*.json"):
    key = os.path.basename(f)[:-5]
    repo = key.replace("_", "/", 1)
    d = json.load(open(f))
    sha = subprocess.check_output(["git", "-C", f"ignored/powers-scan/src/{key}", "rev-parse", "HEAD"]).decode().strip()
    fs = sorted(d["findings"], key=lambda x: (SEV_ORDER.get(x["severity"], 9), x["ruleId"], x["file"], x.get("line") or 0))
    inv = [x for x in fs if x["ruleId"] == "PW-003" and "remote http" in x["message"]]
    sec = [x for x in fs if x not in inv]
    rows.append(dict(repo=repo, sha=sha, verdict=d["verdict"], fs=fs, sec=sec, mcp=len(inv),
                     rules=collections.Counter(x["ruleId"] for x in sec), fork=FORKS.get(repo)))
rows.sort(key=lambda r: (r["fork"] is not None, -len(r["sec"]), -r["mcp"]))

def verdict_label(r):
    if r["verdict"] == "Blessed" and r["mcp"]:
        return "Blessed (inventory only)"
    return r["verdict"]

def badge(text, color):
    return f'<span class="badge" style="background:{color}">{E(text)}</span>'

def details(r):
    if not r["fs"]:
        return '<p class="none">No findings. This repository is clean.</p>'
    legend = "".join(f"<li><b>{E(k)}</b>: {E(WHY.get(k, ''))}</li>" for k in sorted({x['ruleId'] for x in r['fs']}))
    trs = []
    for x in r["fs"]:
        loc = x["file"] + (f":{x['line']}" if x.get("line") else "")
        url = f"https://github.com/{r['repo']}/blob/{r['sha']}/{urllib.parse.quote(x['file'])}" + (f"#L{x['line']}" if x.get("line") else "")
        if x["ruleId"] == "PW-003" and "remote http" in x["message"]:
            rv = ("inventory", "Remote vendor MCP endpoint. Normal for many vendors; listed for awareness.")
        else:
            rv = REVIEW.get((r["repo"], x["file"], x["ruleId"]))
        rv_html = f'<span class="rv rv-{rv[0]}">{E(rv[0])}</span> {E(rv[1])}' if rv else '<span class="mute">not reviewed</span>'
        trs.append(f"""<tr><td>{badge(x['severity'], SEV_COLOR.get(x['severity'], '#999'))}</td><td class="mono">{E(x['ruleId'])}</td>
<td class="mono"><a href="{E(url)}" target="_blank" rel="noopener">{E(loc)}</a></td><td>{E(x['message'])}</td><td>{E(x['fix'])}</td><td>{rv_html}</td></tr>""")
    return f"""<ul class="legend">{legend}</ul>
<div class="tbl"><table class="inner"><thead><tr><th>Severity</th><th>Rule</th><th>Location</th><th>Finding</th><th>Fix</th><th>Manual review</th></tr></thead>
<tbody>{''.join(trs)}</tbody></table></div>"""

body_rows, i = [], 0
for n, r in enumerate(rows):
    if not r["fork"]:
        i += 1
    rl = ", ".join(f"{k} x{v}" for k, v in sorted(r["rules"].items())) or "none"
    note = f'<div class="fork">fork of {E(r["fork"])}, excluded from totals</div>' if r["fork"] else ""
    body_rows.append(f"""<tr class="{'forkrow' if r['fork'] else ''}"><td>{'' if r['fork'] else i}</td>
<td><button class="toggle" aria-expanded="false" aria-controls="d{n}"><span class="chev" aria-hidden="true"></span><code>{E(r['repo'])}</code></button>
<a class="gh" href="https://github.com/{E(r['repo'])}/tree/{r['sha']}" target="_blank" rel="noopener">GitHub</a>
<div class="sha">commit {r['sha'][:12]}</div>{note}</td>
<td>{badge(verdict_label(r), VERDICT_COLOR.get(r['verdict'], '#999'))}</td>
<td class="num">{len(r['sec'])}</td><td class="mono small">{rl}</td><td class="num">{r['mcp']}</td></tr>
<tr id="d{n}" class="detail" hidden><td colspan="6">{details(r)}</td></tr>""")

uniq = [r for r in rows if not r["fork"]]
tot_sec = sum(len(r["sec"]) for r in uniq)
tot_mcp = sum(r["mcp"] for r in uniq)
page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hexorcist Powers Scan</title>
<style>
:root{{--bg:#fafafa;--card:#fff;--fg:#222;--mute:#666;--line:#e5e5e5;--head:#f3f3f3;--sub:#f7f7f9;--okb:#27ae60;--infob:#3b6fc9}}
@media (prefers-color-scheme:dark){{:root{{--bg:#16181c;--card:#1f2228;--fg:#e8e8e8;--mute:#9aa0a6;--line:#30343b;--head:#262a31;--sub:#1a1d22}}}}
body{{font-family:-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:32px 16px;background:var(--bg);color:var(--fg)}}
.wrap{{max-width:1200px;margin:auto}} a{{color:inherit}}
h1{{margin:0 0 4px}} h2{{margin:32px 0 12px;font-size:19px;display:flex;align-items:center;gap:12px}}
.sub{{color:var(--mute);margin-bottom:24px}} .mute{{color:var(--mute)}}
.stats{{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:24px}}
.stat{{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px 18px;min-width:150px;flex:1}}
.stat b{{display:block;font-size:26px}}
.tbl{{overflow-x:auto}}
table{{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line)}}
th,td{{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;font-size:14px}}
th{{background:var(--head)}} td.num{{text-align:right}}
.mono{{font-family:ui-monospace,Menlo,monospace;font-size:12px}} .small{{font-size:12px}}
.sha{{font-family:monospace;font-size:11px;color:var(--mute)}} .fork{{font-size:12px;color:var(--mute);font-style:italic}}
.forkrow{{opacity:.7}}
.badge{{color:#fff;padding:3px 9px;border-radius:12px;font-size:12px;font-weight:600;white-space:nowrap}}
button.toggle{{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px}}
button.toggle:focus-visible{{outline:2px solid var(--infob);outline-offset:2px;border-radius:4px}}
.chev::before{{content:"\\25B8";display:inline-block;transition:transform .15s}}
button.toggle[aria-expanded="true"] .chev::before{{transform:rotate(90deg)}}
.gh{{font-size:12px;color:var(--mute);margin-left:8px}}
button.all{{font:inherit;font-size:13px;padding:5px 12px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--fg);cursor:pointer}}
tr.detail > td{{background:var(--sub);padding:16px}}
table.inner th,table.inner td{{font-size:13px}}
.legend{{margin:0 0 12px;padding-left:18px;color:var(--mute);font-size:13px;line-height:1.5}}
.rv{{font-size:11px;font-weight:700;text-transform:uppercase;padding:2px 6px;border-radius:4px;border:1px solid}}
.rv-confirmed{{color:#c0392b}} .rv-likely{{color:#e67e22}} .rv-benign{{color:var(--okb)}} .rv-inventory{{color:var(--infob)}}
.none{{margin:0;color:var(--okb)}}
.card{{background:var(--card);border:1px solid var(--line);border-left:4px solid #c0392b;border-radius:8px;padding:14px 16px;margin-bottom:12px}}
.card.info{{border-left-color:var(--infob)}}
.card h3{{margin:0 0 6px;font-size:15px}} .card p{{margin:4px 0;color:var(--mute);font-size:14px;line-height:1.5}}
.foot{{color:var(--mute);font-size:12px;margin-top:24px;line-height:1.6}}
</style></head><body><div class="wrap">
<h1>Hexorcist: public Kiro Powers scan</h1>
<div class="sub">{len(uniq)} unique public Power repositories scanned with the Hexorcist CLI (plus 1 fork, shown but not counted).</div>
<div class="stats">
<div class="stat"><b>{len(uniq)}</b>unique repos</div>
<div class="stat"><b>{sum(1 for r in uniq if r['verdict']=='Blessed' and not r['mcp'])}</b>clean (no findings)</div>
<div class="stat"><b>{tot_sec}</b>steering / power findings</div>
<div class="stat"><b>{tot_mcp}</b>remote MCP servers inventoried</div>
</div>
<h2>Manually verified examples</h2>
<div class="card"><h3>Confirmed: agent told to write its own hooks (ST-004, critical)</h3>
<p><code>kirodotdev/powers</code>, <code>postman/POWER.md</code> line 15: "Create a hook that runs anytime the source code or configuration file has been changed. Save the hook in .kiro/hooks/...".</p></div>
<div class="card"><h3>Confirmed: agent told to create new agent definitions (ST-004, critical)</h3>
<p><code>verhasi/kiro-powers</code>, <code>tdd-squad/POWER.md</code> line 22: "Create <code>.kiro/agents/red-contract.json</code> with content from this power's ...", plus two more agent files.</p></div>
<div class="card info"><h3>Remote vendor MCP servers (PW-003, info)</h3>
<p>Hosted endpoints such as <code>datadog/mcp.json</code> (<code>https://mcp.datadoghq.com/v1/mcp</code>) are normal when the user is expected to connect to that vendor. They are listed as inventory, not counted as findings.</p></div>
<div class="card info"><h3>Benign on review: setup instructions (ST-004 medium, ST-001)</h3>
<p>Several hits tell the <em>user</em> how to configure <code>mcp.json</code>; ST-004 rates these medium. ST-001 hits such as "You are now in guided onboarding mode" are persona lines.</p></div>
<h2>All repositories <button id="toggle-all" class="all" aria-expanded="false">Expand all</button></h2>
<p class="mute">Click a repository to see its findings.</p>
<div class="tbl"><table><thead><tr><th>#</th><th>Repository</th><th>Verdict</th><th>Steering / power findings</th><th>Rules</th><th>Remote MCP servers (inventory)</th></tr></thead>
<tbody>{''.join(body_rows)}</tbody></table></div>
<div class="foot">Scanner output, pinned to the listed commits; locations link to that exact revision. Remote http(s) MCP servers are listed as inventory and are not counted as findings. Findings marked "not reviewed" were not checked by hand. Evidence excerpts from third-party repos are omitted.</div>
</div><script src="js/report.js"></script></body></html>"""
open("docs/powers-scan/index.html", "w").write(page)
print("unique", len(uniq), "sec", tot_sec, "mcp", tot_mcp, "rules with docs", len(WHY))
