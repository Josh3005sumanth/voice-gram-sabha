'use strict';
/* Shared mobile layout audit (runs in the page): overflow, >=44px controls, clipped text, overlapping controls. */
function audit() {
  const out = { overflow: document.documentElement.scrollWidth > window.innerWidth, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, small: [], clipped: [], overlap: [] };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[hidden], details:not([open]) > :not(summary)'); };
  const ctrls = [...document.querySelectorAll('#screen button, #screen [role=button], #screen label.vc__tile, #screen a, #screen summary, #screen input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file])')].filter(vis);
  for (const el of ctrls) { const r = el.getBoundingClientRect(); if (r.height < 43.5) out.small.push((el.className || el.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + (el.textContent || '').trim().slice(0, 24)); }
  document.querySelectorAll('#screen *').forEach((el) => {
    if (!vis(el) || el.closest('.vc__sample')) return;
    const own = [...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim());
    if (!own) return;
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && cs.overflowX !== 'visible') out.clipped.push(el.className + ' "' + el.textContent.trim().slice(0, 24) + '"');
    const r = el.getBoundingClientRect();
    if (r.right > window.innerWidth + 1 || r.left < -1) out.clipped.push('offscreen ' + el.className + ' "' + el.textContent.trim().slice(0, 24) + '"');
  });
  const boxes = ctrls.filter((el) => !el.closest('.v-tabbar') || true).map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const fixed = (el) => { for (; el && el !== document.body; el = el.parentElement) { if (getComputedStyle(el).position === 'fixed') return true; } return false; };
    const fa = fixed(a.el), fb = fixed(b.el);
    if (fa !== fb) continue; // fixed bar floats over scrolled content by design
    const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (ix > 2 && iy > 2) out.overlap.push((a.el.className || a.el.tagName) + ' x ' + (b.el.className || b.el.tagName));
  }
  return out;
}
module.exports = { audit };
