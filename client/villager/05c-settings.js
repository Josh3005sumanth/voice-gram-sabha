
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
    settings: function () { if (!S.authed) return show('phone'); show('settings'); },
  };
  var _oldClick = null;
  SCREENS.settings = {
    n: 'S2',
    render: function () {
      var p = (S.villager && S.villager.prefs) || {};
      var v = S.villager || {};
      var speed = p.speed || 1;
      return back('Settings', 'Your phone') +
        '<form id="v-settings" class="v-settings" data-testid="app-settings">' +
        '<section class="v-card setcard"><h2 style="font-family:' + fontOf(L()) + '">Language and voice</h2>' +
        '<span class="set-label">Language</span><div class="lang-seg" role="radiogroup" aria-label="Language">' + ['te', 'hi', 'en'].map(function (l) {
          return '<button type="button" class="lang-seg__b' + (L() === l ? ' on' : '') + '" data-act="pick-lang" data-lang="' + l + '" role="radio" aria-checked="' + (L() === l) + '">' + esc(C.LANG_INFO[l].name) + '</button>';
        }).join('') + '</div><input type="hidden" name="lang" value="' + esc(L()) + '">' +
        '<span class="set-label">Appearance</span><div class="theme-seg" role="radiogroup" aria-label="Theme">' +
        [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(function (t) {
          var cur = p.theme || 'system';
          return '<label><input type="radio" name="theme" value="' + t[0] + '"' + (cur === t[0] ? ' checked' : '') + '>' + t[1] + '</label>';
        }).join('') + '</div>' +
        '<label class="set-field"><span>Text size</span><select name="textSize">' + [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']].map(function (o) { return '<option value="' + o[0] + '"' + ((p.textSize || 'md') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        '<label class="set-field"><span>Voice speed</span><input name="speed" type="range" min="0.8" max="1.4" step="0.1" value="' + speed + '"></label>' +
        '<label class="set-check"><input name="replayIntro" type="checkbox"' + (p.replayIntro !== false ? ' checked' : '') + '><span>Replay the intro on each screen</span></label>' +
        '<label class="set-check"><input name="notifySpoken" type="checkbox"' + (p.notifySpoken !== false ? ' checked' : '') + '><span>Hear spoken updates</span></label></section>' +
        '<section class="v-card setcard"><h2>My ward</h2><p>Ward ' + esc(S.ward || '–') + ' · ' + esc(v.phone || '') + '</p><p>Verification: <b data-testid="v-verify">' + esc(v.verification || 'none') + '</b></p></section>' +
        '<div class="v-footer"><button class="v-btn v-btn--yes" type="button" data-act="save-prefs" data-testid="save-prefs">Save</button>' +
        '<button class="v-btn v-btn--outline" type="button" data-act="signout">Sign out</button></div></form>' + homeInd();
    },
    prompt: function () { return ['GEN-01']; },
    act: {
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
          lang: f.lang.value, textSize: f.textSize.value, speed: Number(f.speed.value),
          replayIntro: f.replayIntro.checked, notifySpoken: f.notifySpoken.checked,
          theme: (f.querySelector('[name=theme]:checked') || {}).value || 'system',
        };
        api('/api/me/prefs', { body: body }).then(function (r) {
          S.villager = r.villager; S.lang = r.villager.lang; document.documentElement.lang = S.lang; save();
          applyPersonal(r.villager.prefs, S.meta && S.meta.settings);
          A.setLang(S.lang);
          show('home');
        }).catch(failed);
      },
      signout: function () {
        api('/api/auth/logout', { body: {} }).catch(function () {}).then(function () {
          S.authed = false; S.villager = null; save(); show('phone');
        });
      },
    },
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act=settings]');
    if (el) ACT_SETTINGS.settings();
  });
