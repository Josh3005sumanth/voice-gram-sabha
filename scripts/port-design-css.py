#!/usr/bin/env python3
"""One-off helper: pull each approved design page's <style> block into
public/css/screens.css, scoped to [data-s="NN"] so class names don't clash.
Usage: python3 scripts/port-design-css.py <ui-design/src/pages> public/css/screens.css"""
import re, sys, pathlib
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
chunks = []
for p in sorted(src.glob('[01][0-9]-*.html')):
    n = p.name[:2]
    if n == '19':
        continue
    m = re.search(r'<style>(.*?)</style>', p.read_text(), re.S)
    if not m:
        continue
    css = m.group(1)
    res = []
    for block in re.finditer(r'(@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})*\s*\})|([^{}]+)\{([^}]*)\}', css):
        if block.group(1):
            res.append(block.group(1).strip()); continue
        sels = [s.strip() for s in block.group(2).split(',') if s.strip()]
        scoped = []
        for s in sels:
            if s.startswith(('html', 'body', ':root')):
                s = re.sub(r'^(html|body|:root)', '', s).strip()
            scoped.append(f'[data-s="{n}"] {s}' if s else f'[data-s="{n}"]')
        res.append(f'{", ".join(scoped)} {{{block.group(3).strip()}}}')
    chunks.append(f'/* ---- {p.stem} ---- */\n' + '\n'.join(res))
out.write_text('/* Generated from the approved designs (ui-design/src/pages) by scripts/port-design-css.py. */\n' + '\n\n'.join(chunks) + '\n')
print('wrote', out, out.stat().st_size)
