
  /* ---------------- design partials (ui-design/src/build.py) ---------------- */
  var SPEAKER = I('volume-2', 28, 2.2);
  function appbar() {
    var gp = S.meta && S.meta.gp ? S.meta.gp : { name: { en: 'Kondapur' } };
    return '<header class="v-appbar v-appbar--main"><div class="v-appbar__brand"><img src="/img/icon.svg" alt="" width="32" height="32">' +
      '<div class="v-appbar__gp"><b style="font-family:' + fontOf(L()) + '">' + esc(t('gp')) + '</b><span>' + esc(t('gp_suffix', { gp: (gp.name && (gp.name[L()] || gp.name.en)) || 'Kondapur' })) + '</span></div></div>' +
      '<div class="v-appbar__actions">' + langPill() + guidePill() + replayBtn() +
      '<button class="v-iconbtn v-iconbtn--ghost" data-act="settings" aria-label="' + esc(t('a_settings')) + '">' + I('settings', 22, 2.2) + '</button></div></header>';
  }
  function back(title, helper) {
    return '<header class="v-appbar v-appbar--sub"><button class="v-iconbtn v-iconbtn--back" data-act="back" aria-label="' + esc(t('a_back')) + '">' + I('arrow-left', 24, 2.4) + '</button>' +
      '<div class="v-appbar__gp"><b style="font-family:' + fontOf(L()) + '">' + esc(title) + '</b>' + (helper ? '<span>' + esc(helper) + '</span>' : '') + '</div>' +
      '<div class="v-appbar__actions">' + (document.body.dataset.screen === 'settings' ? '' : langPill()) + guidePill() + replayBtn() + '</div></header>';
  }
  // Compact language pill in the app bar: one tap moves to the next language (తె → हिं → EN).
  var LANG_SHORT = { te: 'తె', hi: 'हिं', en: 'EN' };
  function langPill() {
    var l = L(), next = C.LANGS[(C.LANGS.indexOf(l) + 1) % C.LANGS.length];
    return '<button type="button" class="v-langpill" data-act="cyclelang" data-testid="lang-pill" aria-label="' + esc(t('a_lang', { l: langName(l), n: langName(next) })) + '">' +
      I('languages', 16, 2.2) + '<span style="font-family:' + fontOf(l) + '">' + LANG_SHORT[l] + '</span></button>';
  }
  // Native bottom navigation (Material 3 navigation bar / iOS tab bar) on the three main screens.
  var TABS = [
    ['home', 'house', { te: 'హోమ్', hi: 'होम', en: 'Home' }],
    ['needs', 'users-round', { te: 'సమస్యలు', hi: 'समस्याएँ', en: 'Problems' }],
    ['my', 'bell', { te: 'అప్‌డేట్స్', hi: 'अपडेट', en: 'My Updates' }],
  ];
  function tabbar(active) {
    var toVote = (typeof needs !== 'undefined' && needs ? needs.filter(function (x) { return !x.myVote; }).length : 0);
    return '<nav class="v-tabbar" aria-label="' + esc(t('a_main')) + '" data-testid="tabbar">' + TABS.map(function (tb) {
      var on = tb[0] === active;
      var badge = tb[0] === 'needs' && toVote ? '<em class="v-tab__badge">' + toVote + '</em>' : '';
      return '<button type="button" class="v-tab' + (on ? ' v-tab--on' : '') + '" data-act="tab" data-tab="' + tb[0] + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="v-tab__ind">' + I(tb[1], 22, on ? 2.5 : 2.1) + badge + '</span><span class="v-tab__l" style="font-family:' + fontOf(L()) + '">' + esc(tb[2][L()] || tb[2].en) + '</span></button>';
    }).join('') + '</nav>';
  }
  // Always-visible "Guide ON / Replay" pill: the whole app speaks; tap to mute or unmute the guide.
  function guidePill() {
    var on = guideOn();
    return '<button type="button" class="v-guide' + (on ? ' v-guide--on' : '') + '" data-act="guide" data-testid="guide-pill" aria-pressed="' + on + '" aria-label="' + esc(t('a_guide', { s: t(on ? 'a_on' : 'a_off') })) + '">' +
      I(on ? 'volume-2' : 'volume-x', 16, 2.4) + '<span style="font-family:' + fontOf(L()) + '">' + esc(t(on ? 'guide_on' : 'guide_off')) + '</span></button>';
  }
  // Two glyphs the icon set does not have, drawn in the same 24px stroke style.
  var SVG_CAMERA = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  var SVG_CARD = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2.2"/><path d="M5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 10h5M14 14h4"/></svg>';
  function replayBtn() {
    return '<button class="v-iconbtn v-replay' + (A.state().speaking ? ' v-replay--speaking' : '') + '" data-act="replay" aria-label="' + esc(t('a_replay')) + '">' + SPEAKER + '</button><div class="v-speakbar" aria-hidden="true"><i></i></div>';
  }
  function trail(step) {
    var icons = ['map-pin', 'languages', 'shield-check', 'user'];
    return '<div class="v-trail" aria-label="' + esc(t('a_step', { n: step + 1 })) + '">' + icons.map(function (ic, i) {
      var cls = i < step ? ' v-trail__step--done' : i === step ? ' v-trail__step--now' : '';
      var s = '<span class="v-trail__step' + cls + '">' + (i < step ? I('check', 18, 3) : I(ic, 20, 2.2)) + '</span>';
      if (i < 3) s += '<span class="v-trail__line' + (i < step ? ' v-trail__line--done' : '') + '"></span>';
      return s;
    }).join('') + '</div>';
  }
  function title(k, opts) {
    opts = opts || {};
    return '<div class="v-title" style="' + (opts.style || '') + '"><h1 style="font-family:' + fontOf(L()) + (opts.size ? ';font-size:' + opts.size + 'px' : '') + '">' +
      esc(opts.text || t(k)) + '</h1>' + ((opts.helper || h(k)) ? '<p>' + esc(opts.helper || h(k)) + '</p>' : '') + '</div>';
  }
  function btn(act, cls, icon, label, extra) {
    return '<button class="v-btn ' + cls + '" data-act="' + act + '"' + (extra || '') + '>' + (icon ? '<span class="v-btn__ic">' + icon + '</span>' : '') +
      '<span style="font-family:' + fontOf(L()) + '">' + esc(label) + '</span></button>';
  }
  function ico(tone, icon, size, stroke) { return '<span class="ico ico--' + tone + '">' + I(icon, size, stroke) + '</span>'; }
  function otherIco(size) { return '<span class="ico" style="background:var(--cream-200);color:var(--ink-700)">' + I('more-horizontal', size || 26, 2.4) + '</span>'; }
  function sayhint(k) {
    return '<div class="v-sayhint" data-act="listen" role="button" tabindex="0"><span class="v-sayhint__mic">' + I('mic', 16, 2.4) + '</span><span style="font-family:' + fontOf(L()) + '">' + esc(t(k)) + '</span></div>';
  }
  function bars(levels, n, lo, hi, played) {
    var out = '';
    for (var i = 0; i < n; i++) {
      var v = levels && levels.length ? levels[Math.floor(i * levels.length / n)] : 0.35 + 0.6 * Math.abs(Math.sin(i * 1.7 + n));
      out += '<i' + (i < (played || 0) ? ' class="p"' : '') + ' style="height:' + Math.round(lo + (hi - lo) * Math.max(0.12, Math.min(1, v))) + 'px"></i>';
    }
    return out;
  }
  function wave(seed, n, lo, hi) {
    var x = seed, out = [];
    for (var k = 0; k < n; k++) {
      x = (x * 9301 + 49297) % 233280;
      out.push((0.55 + 0.45 * Math.abs(Math.sin(k / n * 7.2 + x / 233280))) * (0.45 + 0.55 * x / 233280));
    }
    return bars(out, n, lo, hi);
  }
  function homeInd() { return '<div class="v-home-ind"></div>'; }
  function topicChip(topic) {
    var tp = C.TOPICS[topic] || C.TOPICS.other;
    return '<span class="v-chip" style="background:var(--t-' + tp.tone + '-bg,var(--cream-200));color:var(--t-' + tp.tone + ',var(--ink-700))">' + I(tp.icon, 18, 2.4) +
      '<span style="color:var(--ink-900);font-family:' + fontOf(L()) + '">' + esc(tp[L()]) + '</span></span>';
  }
  function wardChip(n, sm) { return '<span class="v-chip' + (sm ? ' v-chip--sm' : '') + '">' + I('map-pin', sm ? 15 : 18, 2.4) + esc(t('ward_n', { n: n })) + '</span>'; }
  function footer1(act, icon, label) { return '<div class="v-footer">' + btn(act, 'v-btn--xl v-btn--primary', icon, label) + '</div>'; }
  function okFooter(disabled) {
    return '<div class="v-footer"><button class="v-btn v-btn--xl v-btn--primary" data-act="ok"' + (disabled ? ' disabled' : '') + '><span style="font-family:' + fontOf(L()) + '">' + esc(t('ok')) +
      '</span><span class="v-btn__ic">' + I('arrow-right', 24, 2.6) + '</span></button></div>';
  }
  function pictureButtons(big) {
    return C.PICTURES.map(function (p) {
      var o = C.OBJECTS[p.object], tp = C.TOPICS[o.topic];
      var icon = p.object === 'other' ? otherIco(26) : ico(tp.tone, o.icon, big && p.object === 'handpump' ? 28 : 26, p.object === 'handpump' ? 2 : 2.2);
      return '<button class="pic" data-act="pic" data-o="' + p.object + '">' + icon + '<b style="font-family:' + fontOf(L()) + '">' + esc(p[L()]) + '</b></button>';
    }).join('');
  }
