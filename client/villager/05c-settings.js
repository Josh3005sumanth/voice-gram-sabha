
  /* ---------------- villager settings ---------------- */
  function applyPersonal(prefs, pub) {
    prefs = prefs || {};
    var theme = prefs.theme || (pub && pub.appearance && pub.appearance.theme) || 'system';
    if (theme !== 'light' && theme !== 'dark') theme = 'system';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('vgs-theme', theme); } catch (e) {}
    document.documentElement.dataset.text = prefs.textSize || (pub && pub.appearance && pub.appearance.textSize) || 'md';
    document.documentElement.dataset.contrast = prefs.contrast ? 'high' : 'off';
    document.documentElement.dataset.rate = prefs.speed || (pub && pub.voice && pub.voice.speed) || 1;
    var aiOn = pub && pub.voice ? pub.voice.aiVoice !== false : true;
    document.documentElement.dataset.ai = aiOn ? 'on' : 'off';
  }
  var ACT_SETTINGS = {
    settings: function () { if (!S.authed) return show('voter'); show('settings'); },
  };
  var _oldClick = null;
  SCREENS.settings = {
    n: 'S2',
    render: function () {
      var p = (S.villager && S.villager.prefs) || {};
      var v = S.villager || {};
      var speed = p.speed || 1;
      var lw = function (k) { return '<span style="font-family:' + fontOf(L()) + '">' + esc(t(k)) + '</span>'; };
      return back(t('settings'), h('settings')) +
        '<form id="v-settings" class="v-settings" data-testid="app-settings">' +
        '<section class="v-card setcard"><h2 style="font-family:' + fontOf(L()) + '">' + esc(t('s_lang_voice')) + '</h2>' +
        '<span class="set-label">' + lw('s_lang') + '</span><div class="lang-seg" role="radiogroup" aria-label="' + esc(t('a_language')) + '">' + ['te', 'hi', 'en'].map(function (l) {
          return '<button type="button" class="lang-seg__b' + (L() === l ? ' on' : '') + '" data-act="pick-lang" data-lang="' + l + '" role="radio" aria-checked="' + (L() === l) + '">' + esc(C.LANG_INFO[l].name) + '</button>';
        }).join('') + '</div><input type="hidden" name="lang" value="' + esc(L()) + '">' +
        '<span class="set-label">' + lw('s_look') + '</span><div class="theme-seg" role="radiogroup" aria-label="' + esc(t('a_theme')) + '">' +
        [['system', 's_system'], ['light', 's_light'], ['dark', 's_dark']].map(function (o) {
          var cur = p.theme || 'system';
          return '<label><input type="radio" name="theme" value="' + o[0] + '"' + (cur === o[0] ? ' checked' : '') + '>' + lw(o[1]) + '</label>';
        }).join('') + '</div>' +
        '<span class="set-label">' + lw('s_text') + '</span><div class="theme-seg text-seg" role="radiogroup" aria-label="' + esc(t('a_textsize')) + '">' + [['sm', 's_sm'], ['md', 's_md'], ['lg', 's_lg']].map(function (o) {
          return '<label><input type="radio" name="textSize" value="' + o[0] + '"' + ((p.textSize || 'md') === o[0] ? ' checked' : '') + '>' + lw(o[1]) + '</label>';
        }).join('') + '</div>' +
        '<label class="set-field">' + lw('s_speed') + '<input name="speed" type="range" min="0.8" max="1.4" step="0.1" value="' + speed + '"></label>' +
        '<label class="set-check"><input name="replayIntro" type="checkbox"' + (p.replayIntro !== false ? ' checked' : '') + '>' + lw('s_replay') + '</label>' +
        '<label class="set-check"><input name="notifySpoken" type="checkbox"' + (p.notifySpoken !== false ? ' checked' : '') + '>' + lw('s_spoken') + '</label></section>' +
        '<section class="v-card setcard"><h2 style="font-family:' + fontOf(L()) + '">' + esc(t('s_ward')) + '</h2><p>' + esc(t('ward_n', { n: S.ward || '–' })) + ' · ' + esc(v.phone || '') + (v.voterIdMasked ? ' · ' + esc(v.voterIdMasked) : '') + '</p><p>' + lw('s_verif') + ': <b data-testid="v-verify">' + esc(t('v_' + (v.verification || 'none'))) + '</b></p>' +
        '<button class="datalink" type="button" data-act="mydata">' + I('shield-check', 16, 2.4) + lw('my_data') + '</button></section>' +
        '<div class="v-footer"><button class="v-btn v-btn--yes" type="button" data-act="save-prefs" data-testid="save-prefs">' + lw('save') + '</button>' +
        '<button class="v-btn v-btn--outline" type="button" data-act="signout">' + lw('signout') + '</button></div></form>' + homeInd();
    },
    prompt: function () { return [G('settings')]; },
    act: {
      mydata: function () { show('data'); },
      'pick-lang': function (el) {
        var lang = el.getAttribute('data-lang');
        var f = document.getElementById('v-settings');
        if (f && f.lang) f.lang.value = lang;
        document.querySelectorAll('.lang-seg__b').forEach(function (b) {
          var on = b.getAttribute('data-lang') === lang;
          b.classList.toggle('on', on);
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
      },
      'save-prefs': function () {
        var f = document.getElementById('v-settings');
        var body = {
          lang: f.lang.value, textSize: (f.querySelector('[name=textSize]:checked') || {}).value || 'md', speed: Number(f.speed.value),
          replayIntro: f.replayIntro.checked, notifySpoken: f.notifySpoken.checked,
          theme: (f.querySelector('[name=theme]:checked') || {}).value || 'system',
        };
        var before = L();
        api('/api/me/prefs', { body: body }).then(function (r) {
          S.villager = r.villager; S.lang = r.villager.lang; document.documentElement.lang = S.lang; save();
          applyPersonal(r.villager.prefs, S.meta && S.meta.settings);
          var changed = S.lang !== before;
          A.setLang(S.lang).then(function () {
            if (!changed) return show('home');
            show('home', {}, { silent: true });
            A.play([{ text: C.guide('lang_switched', S.lang), lang: S.lang }, 'VP-05'], { key: 'home' });
          });
        }).catch(failed);
      },
      signout: function () {
        api('/api/auth/logout', { body: {} }).catch(function () {}).then(function () {
          S.authed = false; S.villager = null; save(); show('voter');
        });
      },
    },
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act=settings]');
    if (el) ACT_SETTINGS.settings();
  });
