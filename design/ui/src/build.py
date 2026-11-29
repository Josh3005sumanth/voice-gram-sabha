#!/usr/bin/env python3
"""Expand page templates in src/pages into self-contained screens/*.html.
Template tokens:
  {{i:name[:size[:stroke]]}}   inline Lucide (assets/lucide) or custom icon (CUSTOM)
  {{wave:seed:n:min:max[:played]}}  deterministic waveform bars (<i> elements)
  {{>partial[:arg[:arg]]}}     shared chrome (status bar, app bar, sidebar...)
First line of a template:  <!-- title | kind -->   kind = v (villager) | d (desktop) | p (page)
"""
import re, pathlib, random, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
LUCIDE = ROOT / "assets" / "lucide"

CUSTOM = {
 "github": '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>',
 "handpump": '<path d="M8 6.5h8"/><rect x="9" y="6.5" width="6" height="10.5" rx="1.5"/><path d="M15.5 6.5 21 3"/><path d="M9 10H5.5v2"/><path d="M12 17v4"/><path d="M8 21h8"/><path d="M4.4 16.4c0-1 1.1-2.2 1.1-2.2s1.1 1.2 1.1 2.2a1.1 1.1 0 0 1-2.2 0z"/>',
 "streetlight": '<path d="M6 21h6"/><path d="M9 21V7a4 4 0 0 1 4-4h3"/><path d="M14 5.5h5.5L18.5 8h-3.5z"/><path d="M15.5 11l-.6 1.6M18.5 11l.6 1.6"/>',
 "drain": '<path d="M3 7h18"/><path d="M5 7v4a7 7 0 0 0 14 0V7"/><path d="M8.5 7v4M12 7v6M15.5 7v4"/><path d="M3 20c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1"/>',
}

def lucide(name):
    p = LUCIDE / f"{name}.svg"
    if not p.exists():
        sys.exit(f"missing icon: {name}")
    s = p.read_text()
    inner = re.search(r"<svg[^>]*>(.*)</svg>", s, re.S).group(1)
    return re.sub(r"\s+", " ", inner).strip()

def icon(name, size="24", stroke="2"):
    inner = CUSTOM.get(name) or lucide(name)
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="{stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{inner}</svg>')

def wave(seed, n, lo, hi, played="0"):
    r = random.Random(seed); out = []
    n, lo, hi, played = int(n), float(lo), float(hi), int(played)
    for k in range(n):
        env = 0.55 + 0.45 * abs(__import__("math").sin(k / n * 3.14159 * 2.3 + r.random()))
        h = lo + (hi - lo) * env * (0.45 + 0.55 * r.random())
        cls = ' class="p"' if k < played else ""
        out.append(f'<i{cls} style="height:{h:.0f}px"></i>')
    return "".join(out)

def status(net="on", time="9:41"):
    sig = icon("signal", 17, 2.4) if net == "on" else '<span style="display:flex;gap:4px;align-items:center;color:var(--no-600)">' + icon("signal", 17, 2.4).replace('stroke="currentColor"', 'stroke="#C9C1B2"') + '</span>'
    wifi = icon("wifi", 17, 2.4) if net == "on" else ""
    return (f'<div class="v-status"><span>{time}</span><span class="v-status__r">{sig}{wifi}'
            f'<svg width="27" height="13" viewBox="0 0 27 13" aria-hidden="true"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/>'
            f'<rect x="2" y="2" width="17" height="9" rx="2" fill="currentColor"/><path d="M25 4.5v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".45"/></svg></span></div>')

def appbar(mode="idle"):
    cls = "v-iconbtn v-replay" + (" v-replay--speaking" if mode == "speaking" else "")
    return (f'<header class="v-appbar"><div class="v-appbar__brand"><img src="../assets/logo/icon.svg" alt="">'
            f'<div class="v-appbar__gp"><b>కొండాపూర్ పంచాయతీ</b><span>Kondapur Gram Panchayat</span></div></div>'
            f'<button class="{cls}" aria-label="Hear again">{icon("volume-2", 28, 2.2)}</button></header>')

def back(te="", en="", mode="idle"):
    cls = "v-iconbtn v-replay" + (" v-replay--speaking" if mode == "speaking" else "")
    return (f'<header class="v-appbar"><button class="v-iconbtn v-iconbtn--back" aria-label="Back">{icon("arrow-left", 30, 2.4)}</button>'
            f'<div class="v-appbar__gp" style="flex:1"><b style="font-size:22px;font-weight:700">{te}</b><span>{en}</span></div>'
            f'<button class="{cls}" aria-label="Hear again">{icon("volume-2", 28, 2.2)}</button></header>')

def homeind():
    return '<div class="v-home-ind"></div>'

NAV = [("needs","list-ordered","Ranked needs",""),("agenda","calendar-check","Agenda","5"),("meeting","presentation","Meeting mode",""),
       ("updates","megaphone","Spoken updates",""),("review","inbox","Review queue","6"),("impact","chart-column","Impact & inclusion","")]
USERS = {"padma": ("PS","Padma Sarpanch","Sarpanch · Kondapur"), "anil": ("AK","Anil Kumar","Panchayat secretary")}

def side(active="needs", user="padma"):
    links = []
    for key, ic, label, cnt in NAV:
        c = ""
        if cnt:
            c = f'<span class="cnt{" cnt--muted" if key=="agenda" else ""}">{cnt}</span>'
        links.append(f'<a href="#" class="{"on" if key==active else ""}">{icon(ic,18,2)}{label}{c}</a>')
        if key == "meeting":
            links.append('<div class="d-nav__label">Operations</div>')
    ini, name, role = USERS[user]
    return (f'<aside class="d-side"><div class="d-side__brand"><img src="../assets/logo/icon.svg" alt=""><div><b>Voice Gram Sabha</b><span>Panchayat console</span></div></div>'
            f'<div class="d-gp"><b>Kondapur Gram Panchayat</b><span class="te">కొండాపూర్ గ్రామ పంచాయతీ</span><br><span>Siddipet · Telangana · 4 wards</span></div>'
            f'<div class="d-nav__label">Gram Sabha</div><nav class="d-nav">{"".join(links)}'
            f'<a href="#">{icon("settings",18,2)}Settings</a></nav>'
            f'<div class="d-side__foot"><div class="d-avatar" style="{"background:#0F7C74" if user=="anil" else ""}">{ini}</div><div><b>{name}</b><span>{role}</span></div>'
            f'<span style="margin-left:auto;color:#7D887F">{icon("more-horizontal",18,2)}</span></div></aside>')

def top(extra=""):
    return (f'<div class="d-top"><div class="d-search">{icon("search",16,2)}Search needs, wards, request no.<kbd>/</kbd></div>'
            f'<span class="d-live"><i></i>Live · updated 12 s ago</span><span style="flex:1"></span>{extra}'
            f'<div class="d-seg"><button class="on">EN</button><button class="te">తెలుగు</button></div>'
            f'<button class="d-btn d-btn--secondary" style="width:40px;padding:0;justify-content:center;position:relative">{icon("bell",18,2)}'
            f'<span style="position:absolute;top:8px;right:9px;width:8px;height:8px;border-radius:50%;background:var(--terracotta-600);box-shadow:0 0 0 2px #fff"></span></button></div>')

PARTIALS = {"status": status, "appbar": appbar, "back": back, "homeind": homeind, "side": side, "top": top}

HEAD = """<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · Voice Gram Sabha</title>
<link rel="icon" href="../assets/logo/favicon.svg">
<link rel="stylesheet" href="../tokens.css"><link rel="stylesheet" href="../components.css">
</head><body>
"""

def expand(text):
    text = re.sub(r"\{\{i:([\w-]+)(?::([\d.]+))?(?::([\d.]+))?\}\}", lambda m: icon(m[1], m[2] or "24", m[3] or "2"), text)
    text = re.sub(r"\{\{wave:([^}]+)\}\}", lambda m: wave(*m[1].split(":")), text)
    def part(m):
        bits = m[1].split(":")
        return PARTIALS[bits[0]](*bits[1:])
    text = re.sub(r"\{\{>([^}]+)\}\}", part, text)
    return text

def main():
    out = ROOT / "screens"; out.mkdir(exist_ok=True)
    for t in sorted((ROOT / "src" / "pages").glob("*.html")):
        raw = t.read_text()
        first, body = raw.split("\n", 1)
        title, kind = [x.strip() for x in re.match(r"<!--(.*)-->", first)[1].split("|")]
        html = HEAD.format(title=title, lang="te" if kind == "v" else "en") + expand(body) + "\n</body></html>\n"
        (out / t.name).write_text(html)
        print("built", t.name)

if __name__ == "__main__":
    main()
