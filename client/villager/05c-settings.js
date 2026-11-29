
  /* ---------------- villager settings ---------------- */
  function applyPersonal(prefs, pub) {
    prefs = prefs || {};
    var theme = prefs.theme || (pub && pub.appearance && pub.appearance.theme) || 'system';
    if (theme === 'system') theme = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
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
        '<label class="set-field"><span>Language</span><select name="lang">' + ['te', 'hi', 'en'].map(function (l) { return '<option value="' + l + '"' + (L() === l ? ' selected' : '') + '>' + esc(C.LANG_INFO[l].name) + '</option>'; }).join('') + '</select></label>' +
        '<label class="set-field"><span>Text size</span><select name="textSize">' + [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']].map(function (o) { return '<option value="' + o[0] + '"' + ((p.textSize || 'md') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        '<label class="set-field"><span>Voice speed</span><input name="speed" type="range" min="0.8" max="1.4" step="0.1" value="' + speed + '"></label>' +
        '<label class="set-check"><input name="replayIntro" type="checkbox"' + (p.replayIntro !== false ? ' checked' : '') + '> Replay the intro on each screen</label>' +
        '<label class="set-check"><input name="notifySpoken" type="checkbox"' + (p.notifySpoken !== false ? ' checked' : '') + '> Hear spoken updates</label></section>' +
        '<section class="v-card setcard"><h2>My ward</h2><p>Ward ' + esc(S.ward || '–') + ' · ' + esc(v.phone || '') + '</p><p>Verification: <b data-testid="v-verify">' + esc(v.verification || 'none') + '</b></p></section>' +
        '<div class="v-footer"><button class="v-btn v-btn--yes" type="button" data-act="save-prefs" data-testid="save-prefs">Save</button>' +
        '<button class="v-btn v-btn--outline" type="button" data-act="signout">Sign out</button></div></form>' + homeInd();
    },
    prompt: function () { return ['GEN-01']; },
    act: {
      'save-prefs': function () {
        var f = document.getElementById('v-settings');
        var body = {
          lang: f.lang.value, textSize: f.textSize.value, speed: Number(f.speed.value),
          replayIntro: f.replayIntro.checked, notifySpoken: f.notifySpoken.checked,
          theme: (S.villager.prefs && S.villager.prefs.theme) || 'system',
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
