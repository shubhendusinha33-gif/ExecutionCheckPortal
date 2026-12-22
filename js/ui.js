/* Execution Check v1.0 — themes, header, tabs, view switch, install, alerts permission, Me page */
'use strict';
var THEMES = [['mct', 'Control Tower', '#0B2A6B', '#E5167A'], ['classic', 'VMM Classic', '#EEF3FB', '#1565C0'], ['day', 'Daylight', '#F6F4EF', '#16140F'], ['gold', 'Midnight Gold', '#0A0A0C', '#E7C27D'], ['emerald', 'Emerald Night', '#06110D', '#34D399'], ['violet', 'Royal Violet', '#0B0816', '#A78BFA']];
var ROLE_NAME = { store: 'Store', am: 'Area Manager', zfm: 'ZFM', reviewer: 'Reviewer', hosupport: 'HO Support', admin: 'Admin' };
var _scr = 'scrLoading', _homeOf = { store: 'scrStore', am: 'scrAM', reviewer: 'scrReviewer', hosupport: 'scrHO', admin: 'scrAdmin' };

/* ---------- small helpers ---------- */
function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function pct(a, b) { return b ? Math.round(a * 100 / b) : 0; }
function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { } }
function greet() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function initials(n) { return String(n || '').trim().split(/\s+/).map(function (x) { return x[0]; }).slice(0, 2).join('').toUpperCase(); }
function motionOff() { var m = lsGet('ec_motion'); return m ? m === 'off' : !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); }
function countUp(root) {
  var still = motionOff();
  var run = function (ms, fn) { if (still) { fn(1); return; } var t0 = performance.now(); (function step(t) { var p = Math.min(1, Math.max(0, (t - t0) / ms)); fn(1 - Math.pow(1 - p, 3)); if (p < 1) requestAnimationFrame(step); })(t0); };
  qa('[data-count]', root).forEach(function (el) { var to = Number(el.getAttribute('data-count')) || 0, suf = el.getAttribute('data-suf') || ''; el.textContent = to + suf; run(800, function (k) { el.textContent = Math.round(to * k) + suf; }); });
  qa('.ring[data-p]', root).forEach(function (el) { var to = Number(el.getAttribute('data-p')) || 0; run(900, function (k) { el.style.setProperty('--p', to * k); }); });
  qa('[data-w]', root).forEach(function (el) { el.style.width = '0'; setTimeout(function () { el.style.width = el.getAttribute('data-w') + '%'; }, 50); });
}
function ringHtml(p, sub) { return '<div class="ring" data-p="' + p + '"><div><b data-count="' + p + '" data-suf="%"></b><span>' + esc(sub || '') + '</span></div></div>'; }
function confetti() {
  if (motionOff()) return; var cols = ['var(--acc)', 'var(--pink)', 'var(--ok)', 'var(--info)', 'var(--warn)'];
  for (var i = 0; i < 60; i++) { var c = document.createElement('i'); c.className = 'conf'; c.style.left = Math.random() * 100 + '%'; c.style.background = cols[i % 5]; c.style.animationDelay = Math.random() * .4 + 's'; document.body.appendChild(c); setTimeout(function (el) { el.remove(); }.bind(null, c), 3000); }
}
function setRow(t, s, r) { return '<div class="setrow"><div><b>' + t + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>' + (r || '') + '</div>'; }

/* ---------- themes (one button, one menu) ---------- */
function curTheme() { return lsGet('ec_theme') || (S && S.config && S.config.defaultTheme) || DEFAULT_THEME; }
function applyTheme(t) {
  if (t) lsSet('ec_theme', t); t = curTheme(); if (!THEMES.some(function (x) { return x[0] === t; })) t = DEFAULT_THEME;
  var h = document.documentElement; h.setAttribute('data-theme', t); h.setAttribute('data-scheme', /^(mct|classic|day)$/.test(t) ? 'light' : 'dark'); h.classList.toggle('still', motionOff());
  var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = { mct: '#0E327B', classic: '#FFFFFF', day: '#FFFFFF' }[t] || '#0A0A0C';
  if (typeof onThemeChange === 'function') try { onThemeChange(); } catch (e) { }
}
function closeTheme() { var p = $('thpop'); if (p) p.remove(); }
function openTheme(btn) {
  if ($('thpop')) { closeTheme(); return; }
  var cur = document.documentElement.getAttribute('data-theme'), p = document.createElement('div'); p.id = 'thpop'; p.className = 'thpop'; p.setAttribute('role', 'menu');
  p.innerHTML = '<h6>Colour theme</h6>' + THEMES.map(function (t) { var o = cur === t[0]; return '<button type="button" role="menuitemradio" aria-checked="' + o + '" class="thi' + (o ? ' on' : '') + '" data-theme-set="' + t[0] + '"><i style="background:linear-gradient(135deg,' + t[2] + ' 50%,' + t[3] + ' 50%)"></i><span>' + t[1] + '</span>' + (o ? I('check', 's') : '') + '</button>'; }).join('') + '<hr><button type="button" class="thi" data-motion="1"><span>Animations</span><i class="sw' + (motionOff() ? '' : ' on') + '"></i></button>';
  document.body.appendChild(p);
  /* the page may be zoomed to 90%: convert screen pixels to page pixels */
  var z = parseFloat(getComputedStyle(document.body).zoom) || 1, r = btn.getBoundingClientRect(), W = innerWidth / z, H = innerHeight / z, off = document.body.classList.contains('forcem') ? 0 : 0;
  var right = r.right / z, bot = r.bottom / z, top = r.top / z;
  p.style.left = Math.max(8, Math.min(W - p.offsetWidth - 8, right - p.offsetWidth)) + off + 'px';
  p.style.top = (bot + 8 + p.offsetHeight > H ? Math.max(8, top - p.offsetHeight - 8) : bot + 8) + 'px';
}

/* ---------- view: Auto / Mobile / Web ---------- */
function isM() { return document.body.classList.contains('m'); }
function applyView(v) {
  if (v) lsSet('ec_view', v); v = lsGet('ec_view') || 'auto';
  var phone = Math.min(screen.width, screen.height) < 820 && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  var vp = document.querySelector('meta[name=viewport]'); if (vp) vp.content = v === 'web' && phone ? 'width=1280' : 'width=device-width,initial-scale=1,viewport-fit=cover';
  var m = v === 'mobile' || (v === 'auto' && innerWidth < 900), b = document.body.classList;
  var was = b.contains('m'); b.toggle('m', m); b.toggle('web', !m); b.toggle('forcem', v === 'mobile' && innerWidth > 700); b.toggle('adm', S.role === 'admin');
  fitLogin(); if (was !== m) paintTabs();
}
function fitLogin() {
  var z = .9, box = $('lgBox');
  if (!isM() && box && _scr === 'scrLogin') {
    var big = Math.max(.9, Math.min(1.25, .9 * innerWidth / 1366)); z = Math.min(big, innerHeight / (box.scrollHeight + 96)); z = Math.max(.62, z);
  }
  document.documentElement.style.setProperty('--z', z.toFixed(3));
}
function viewSeg() { var v = lsGet('ec_view') || 'auto'; return '<span class="seg">' + [['auto', 'Auto'], ['mobile', 'Mobile'], ['web', 'Web']].map(function (x) { return '<button type="button" class="seg-btn' + (v === x[0] ? ' active' : '') + '" data-view="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</span>'; }

/* ---------- header, tabs, screen changes ---------- */
var TABS = {
  store: [['scrStore', 'home', 'Home'], ['scrStoreLog', 'clock', 'History'], ['scrInbox', 'bell', 'Alerts'], ['scrMe', 'user', 'Me']],
  am: [['scrAM', 'home', 'My area'], ['scrAMSubject', 'list', 'Surveys'], ['scrAMMsg', 'send', 'Message'], ['scrInbox', 'bell', 'Alerts'], ['scrMe', 'user', 'Me']],
  zfm: [['scrAM', 'home', 'My area'], ['scrAMSubject', 'list', 'Surveys'], ['scrAMMsg', 'send', 'Message'], ['scrMe', 'user', 'Me']],
  hosupport: [['scrHO', 'flag', 'Issues'], ['scrInbox', 'bell', 'Alerts'], ['scrMe', 'user', 'Me']],
  reviewer: [['scrReviewer', 'image', 'Queue'], ['scrInbox', 'bell', 'Alerts'], ['scrMe', 'user', 'Me']]
};
function tabOf(id) { return { scrPicSubject: 'scrStore', scrPicCap: 'scrStore', scrDataSubject: 'scrStore', scrDataForm: 'scrStore', scrDone: 'scrStore', scrAMStores: 'scrAM', scrAMReview: 'scrAM' }[id] || id; }
function paintTabs() {
  var tabs = TABS[S.role] || [], cur = tabOf(_scr), n = typeof alUnread === 'function' ? alUnread() : 0;
  var html = tabs.map(function (t) { return '<button type="button" data-tab="' + t[0] + '"' + (cur === t[0] ? ' class="on" aria-current="page"' : '') + '>' + I(t[1]) + t[2] + (t[0] === 'scrInbox' && n ? '<em>' + n + '</em>' : '') + '</button>'; }).join('');
  $('appNav').innerHTML = isM() ? '' : html; $('appTabs').innerHTML = isM() ? html : '';
  $('appTabs').hidden = !isM() || !tabs.length || !S.role || /^(scrLogin|scrLoading|scrSetup|scrPicCap|scrDataForm|scrAMReview|scrDone)$/.test(_scr);
}
function uiScreen(id) {
  _scr = id; closeTheme();
  var out = /^(scrLogin|scrLoading|scrSetup)$/.test(id); $('appHead').hidden = out; document.body.classList.toggle('auth', out); document.body.classList.toggle('adm', S.role === 'admin' && !out);
  if (!out) {
    $('ahSub').textContent = S.role === 'store' ? [S.storeCode, S.storeName, S.empName].filter(Boolean).join(' · ') : [ROLE_NAME[S.role], S.empName, S.role === 'hosupport' ? S.dept : ''].filter(Boolean).join(' · ');
    $('ahTest').hidden = !testMode();
  }
  paintTabs(); fitLogin();
  var el = $(id), sc = el && (el.querySelector('.m-body') || el); if (sc) sc.scrollTop = 0;
}
function goTab(id) {
  if (typeof leaveOk === 'function' && !leaveOk()) return;
  haptic();
  if (id === 'scrStore') { showScreen(id); renderStoreHome(); } else if (id === 'scrStoreLog') openStoreLog();
  else if (id === 'scrInbox') openAlertsList(); else if (id === 'scrMe') { renderMe(); showScreen(id); }
  else if (id === 'scrAM') { showScreen(id); renderAMHome(); } else if (id === 'scrAMSubject') amSurveyList(); else if (id === 'scrAMMsg') openAMMessage();
  else if (id === 'scrHO') { showScreen(id); loadHOIssues(); } else if (id === 'scrReviewer') { showScreen(id); loadReviewQueue(); } else showScreen(id);
}
function topBack() { goTab(tabOf(_scr) === _scr ? _homeOf[S.role] : tabOf(_scr)); }

/* ---------- login scene ---------- */
function loginScene() {
  if ($('lgScene').innerHTML) return;
  var d = ''; for (var i = 0; i < 110; i++) { var x = (i * 75.488 + 7) % 100, y = (i * 56.984 + 11) % 100; if (x > 3 && x < 56 && y > 24 && y < 80) continue; d += '<circle cx="' + x.toFixed(1) + '%" cy="' + y.toFixed(1) + '%" r="2.2" style="animation-delay:' + (x / 100 * 5.5).toFixed(2) + 's"/>'; }
  $('lgDots').innerHTML = '<svg class="dots" aria-hidden="true">' + d + '</svg>';
  var cols = [['#1F3F77', '#2F5DA8', '#1F3F77', '#5B87C9', '#2F5DA8'], ['#B3123F', '#E5487B', '#B3123F', '#F2A0BC', '#E5487B'], ['#2F6B4F', '#4E9A74', '#2F6B4F', '#93C9AD', '#4E9A74']], hs = [58, 66, 54, 70, 60];
  $('lgScene').innerHTML = '<div class="scene" aria-hidden="true"><div class="dev3d"><div class="dscr">' + cols.map(function (c, r) { return '<div class="shelf" style="top:' + (16 + r * 104) + 'px">' + c.map(function (x, i) { return '<i style="background:' + x + ';height:' + hs[(i + r) % 5] + 'px"></i>'; }).join('') + '</div><div class="tick t' + (r + 1) + '" style="top:' + (24 + r * 104) + 'px">' + I('check') + '</div>'; }).join('') +
    '<div class="beam"></div><div class="verdict"><div><span>Jeans table display</span><span style="color:#16A34A">92%</span></div><em><i></i></em><small>Matches the sample. Submitted.</small></div></div></div>' +
    '<div class="fl one"><em style="background:#16A34A">' + I('check', 's') + '</em><span>Validated<small>By the area manager</small></span></div><div class="fl two"><em style="background:#E5167A">' + I('flag', 's') + '</em><span>HO issue closed<small>By the VM team</small></span></div></div>';
}

/* ---------- slide to submit ---------- */
function slideHtml(label, key) { return '<div class="slide" data-slide="' + key + '" role="button" tabindex="0" aria-label="' + esc(label) + '"><div class="fill"></div><span class="knob">' + I('chev') + '</span><b>' + esc(label) + '</b></div>'; }
function bindSlide(sl, done) {
  if (!sl || sl._b) return; sl._b = 1;
  var k = sl.querySelector('.knob'), f = sl.querySelector('.fill'), drag = false, x0 = 0, cur = 0, max = 0, zf = 1;
  var reset = function () { cur = 0; k.style.transition = 'left .3s cubic-bezier(.3,1.4,.5,1)'; k.style.left = '4px'; f.style.width = '0'; };
  var fire = function () { haptic(30); done(); setTimeout(reset, 500); };
  k.addEventListener('pointerdown', function (e) { drag = true; try { k.setPointerCapture(e.pointerId); } catch (x) { } zf = (sl.getBoundingClientRect().width / sl.offsetWidth) || 1; x0 = e.clientX / zf; max = sl.clientWidth - k.offsetWidth - 8; k.style.transition = 'none'; e.preventDefault(); });
  k.addEventListener('pointermove', function (e) { if (!drag) return; cur = Math.max(0, Math.min(max, e.clientX / zf - x0)); k.style.left = (4 + cur) + 'px'; f.style.width = (cur + 52) + 'px'; });
  var end = function () { if (!drag) return; drag = false; if (cur > max * .82) { k.style.left = (4 + max) + 'px'; fire(); } else reset(); };
  k.addEventListener('pointerup', end); k.addEventListener('pointercancel', end);
  sl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fire(); } });
}
/* put a slide control over an engine button; the button keeps its own handler and visibility rules */
function slideOver(btnId, label) {
  var b = $(btnId); if (!b || b.parentNode.classList.contains('slidewrap')) return;
  var w = document.createElement('div'); w.className = 'slidewrap'; b.parentNode.insertBefore(w, b); w.appendChild(b); b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
  w.insertAdjacentHTML('beforeend', slideHtml(label, btnId)); bindSlide(w.querySelector('.slide'), function () { b.click(); });
}

/* ---------- install and notification permission ---------- */
var _pwaPrompt = null;
function isInstalled() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || !!navigator.standalone; }
function installCard() {
  if (isInstalled() || lsGet('ec_installed') === '1' && !_pwaPrompt) return '';
  return '<div class="install"><span class="dot"></span><div class="in-t"><b>Install Execution Check</b><span>Opens from your home screen, and alerts ring here</span></div><button type="button" class="btn3d" data-install="1">' + I('down') + 'Install app</button></div>';
}
function paintInstall() {
  var show = !!installCard(); if ($('pwaInstallBox')) $('pwaInstallBox').style.display = show ? 'flex' : 'none';
  if ($('sbInstall')) $('sbInstall').style.display = show ? '' : 'none';
  if (!show) qa('.m-body .install').forEach(function (x) { x.remove(); }); fitLogin();
}
function doInstall() {
  if (_pwaPrompt) { _pwaPrompt.prompt(); _pwaPrompt.userChoice.then(function (r) { _pwaPrompt = null; if (r && r.outcome === 'accepted') { lsSet('ec_installed', '1'); paintInstall(); } }); return; }
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), and = /android/i.test(navigator.userAgent);
  sheet('Install Execution Check', '<ol class="steps">' + (ios ? '<li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button at the bottom.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>' : and ? '<li>Tap the <b>three dots</b> at the top right of Chrome.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li><li>Tap <b>Install</b>.</li>' : '<li>Open this page in <b>Chrome</b> or <b>Edge</b>.</li><li>Click the <b>install icon</b> at the right end of the address bar.</li><li>Click <b>Install</b>.</li>') + '</ol><p class="small text2">Then open Execution Check from your home screen and allow notifications.</p>');
}
function sheet(title, html) {
  var o = document.createElement('div'); o.className = 'overlay show'; o.innerHTML = '<div class="modal" style="max-width:440px"><div class="modal-head"><span class="modal-title">' + esc(title) + '</span><button type="button" class="modal-x" aria-label="Close">×</button></div><div class="modal-body">' + html + '</div></div>';
  o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('.modal-x') || e.target.closest('[data-closesheet]')) o.remove(); }); document.body.appendChild(o); return o;
}
function notifState() { return 'Notification' in window ? Notification.permission : 'none'; }
/* Shown right after install, and at every sign-in of the installed app until notifications are on. */
function alertsGate(forced) {
  var st = notifState();
  if (st === 'granted') {
    if (S.role && lsGet('ec_notif_consent') == null && lsGet('ec_notif_off') !== '1') { askKeepAlerts(); return; }
    try { registerPush(); } catch (e) { } return;
  }
  if (st === 'none' || $('alGate') || !S.role && !forced) return; if (!forced && !isInstalled()) return;
  var o = document.createElement('div'); o.id = 'alGate'; o.className = 'overlay show';
  o.innerHTML = '<div class="modal" style="max-width:400px"><div class="modal-body" style="text-align:center;padding:30px 24px"><div class="bellring">' + I('bell') + '</div><h2 class="pg-h" style="margin:18px 0 8px">Turn on alerts</h2><p class="text2" style="font-size:14px;margin-bottom:18px">' +
    (st === 'denied' ? 'Notifications are blocked on this phone. Open the app’s settings on your phone, tap <b>Notifications</b>, and allow them.' : 'New surveys, re-do requests and urgent messages from Central Ops arrive as phone notifications, even when the app is closed. To make that work we save this phone’s alert address against your emp code and store code. Sign out removes it. You can switch notifications off in your phone settings at any time.') + '</p>' +
    (st === 'denied' ? '<button type="button" class="btn btn-blue btn-lg btn-full" data-g="later">Continue for now</button>' : '<button type="button" class="btn btn-blue btn-lg btn-full" data-g="ok">Allow alerts</button><button type="button" class="btn btn-outline btn-lg btn-full" data-g="later" style="margin-top:8px">Not now</button>') + '<p class="small text2" style="margin-top:14px">This screen comes back at each sign-in until you decide.</p></div></div>';
  document.body.appendChild(o);
  o.addEventListener('click', function (e) {
    var g = e.target.closest('[data-g]'); if (!g) return; o.remove(); if (g.getAttribute('data-g') === 'later') return;
    askNotif(function (p) { if (p === 'denied') alertsGate(true); });
  });
}
/* one-time question for phones that allowed alerts before this wording existed */
function askKeepAlerts() {
  var o = sheet('Keep phone alerts on?', '<p class="small text2" style="margin-bottom:12px">Alerts already reach this phone. From now on the app asks first, and it saves this phone’s alert address against your emp code and store code so alerts ring when the app is closed. Sign out removes it.</p><button type="button" class="btn btn-blue btn-full" id="kaOn">Keep alerts on</button><button type="button" class="btn btn-outline btn-full" id="kaOff" style="margin-top:8px">Turn alerts off</button>');
  $('kaOn').onclick = function () { o.remove(); recordNotifConsent(); try { registerPush(); } catch (e) { } toast('Alerts stay on'); };
  $('kaOff').onclick = function () { o.remove(); lsSet('ec_notif_off', '1'); try { dropPushToken(); } catch (e) { } toast('Phone alerts are off on this phone'); };
}
function askNotif(cb) {
  if (!('Notification' in window)) { toast('This browser cannot show notifications. Install the app first.'); return; }
  Notification.requestPermission().then(function (p) { if (p === 'granted') { recordNotifConsent(); toast('Alerts are on'); alSysNotify({ id: 'hello', title: 'Execution Check', body: 'Alerts are on for this phone.' }); try { registerPush(); pingAdoption(); } catch (e) { } } else toast('Notifications are still off'); if (cb) cb(p); if (_scr === 'scrMe') renderMe(); });
}
function pwaInit() {
  if ('serviceWorker' in navigator && !DEMO && /^https:|^http:\/\/(localhost|127\.0\.0\.1)/.test(location.href)) navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('[sw]', e && e.message); });
  if (isInstalled()) lsSet('ec_installed', '1');
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); _pwaPrompt = e; try { localStorage.removeItem('ec_installed'); } catch (x) { } paintInstall(); });
  window.addEventListener('appinstalled', function () { lsSet('ec_installed', '1'); _pwaPrompt = null; paintInstall(); toast('App installed. Open it from your home screen.'); });
  paintInstall();
}

/* ---------- Me ---------- */
function renderMe() {
  var pic = S.selfie && S.selfie !== STORE_PERSON_ICON ? '<img src="' + safeSrc(S.selfie) + '" alt="">' : '<span class="av">' + esc(initials(S.empName) || 'U') + '</span>', st = notifState();
  $('meHost').innerHTML = '<h1 class="pg-h">Me</h1><div class="card"><div class="card-body"><div class="who">' + pic + '<div><b style="font-size:17px">' + esc(S.empName || '') + '</b><div class="small text2">' + esc([S.designation, S.role === 'store' ? S.storeCode + ' ' + (S.storeName || '') : ROLE_NAME[S.role], S.dept, S.empcode].filter(Boolean).join(' · ')) + '</div></div></div></div></div>' + installCard() +
    '<div class="card"><div class="card-body" style="padding-top:4px;padding-bottom:4px">' +
    setRow('Colour theme', '', '<button type="button" class="btn btn-outline btn-sm thbtn" data-thopen="1">' + I('palette', 's') + 'Theme</button>') +
    setRow('Screen layout', 'Auto picks mobile or web for this screen', viewSeg()) +
    setRow('Phone notifications', st === 'granted' ? 'On for this phone' : st === 'denied' ? 'Blocked in your phone settings' : 'Off', st === 'granted' ? '<button type="button" class="btn btn-outline btn-sm" id="meTest">Send a test</button>' : st === 'default' ? '<button type="button" class="btn btn-blue btn-sm" id="meOn">Turn on</button>' : '') +
    setRow('Privacy policy', 'What is collected and why', '<button type="button" class="btn btn-outline btn-sm" id="mePol">Read</button>') + '</div></div>' +
    '<button type="button" class="btn btn-outline btn-lg btn-full" id="meOut">Sign out</button><p class="lg-foot">' + APP_NAME + ' ' + APP_VERSION + ' · Designed &amp; Developed by Shubhendu Sinha</p>';
  on('meOut', 'click', logout); on('mePol', 'click', openPolicy); on('meOn', 'click', function () { askNotif(); });
  on('meTest', 'click', function () { alSysNotify({ id: 'test' + Date.now(), title: 'Test alert', body: 'Alerts work on this phone.' }); toast('Test alert sent'); });
}

/* ---------- refresh (header icon, every page) ---------- */
/* Clears this app's cached files and reloads. Sign-in, consent and the device ID are kept. */
function refreshApp() {
  if (typeof leaveOk === 'function' && !leaveOk()) return;
  var jobs = [];
  if ('serviceWorker' in navigator) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }).catch(function () { }));
  if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }).catch(function () { }));
  toast('Refreshing…');
  Promise.all(jobs).then(function () { location.reload(); });
}

/* ---------- start-up ---------- */
function uiInit() {
  paintIcons(document); loginScene(); applyTheme(); applyView();
  qa('.m-foot').forEach(function (f) { if (!qa(':scope>*:not([data-back])', f).length) f.classList.add('only-back'); });
  slideOver('btnSubmitPic', 'Slide to submit');
  var rt = 0; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { closeTheme(); applyView(); }, 120); });
  document.addEventListener('click', function (e) {
    var t = e.target, b; if (!t.closest) return;
    if ((b = t.closest('[data-thopen]'))) { openTheme(b); return; }
    if ((b = t.closest('[data-theme-set]'))) { applyTheme(b.getAttribute('data-theme-set')); closeTheme(); return; }
    if ((b = t.closest('[data-motion]'))) { lsSet('ec_motion', motionOff() ? 'on' : 'off'); applyTheme(); b.querySelector('.sw').classList.toggle('on', !motionOff()); return; }
    if ($('thpop') && !t.closest('#thpop')) closeTheme();
    if ((b = t.closest('[data-view]'))) { applyView(b.getAttribute('data-view')); qa('[data-view]').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-view') === (lsGet('ec_view') || 'auto')); }); return; }
    if ((b = t.closest('[data-tab]'))) { goTab(b.getAttribute('data-tab')); return; }
    if (t.closest('[data-topback]')) { topBack(); return; }
    if (t.closest('[data-install]') || t.closest('#btnPwaInstall')) { doInstall(); return; }
    if (t.closest('#navBurger')) { $('sidebar').classList.toggle('open'); return; }
    if (t.closest('#sbShade') || (isM() && t.closest('.nav-item'))) $('sidebar').classList.remove('open');
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeTheme(); });
  window.addEventListener('beforeunload', function (e) { if (typeof formDirty === 'function' && formDirty()) { e.preventDefault(); e.returnValue = ''; } });
}
function askText(title, hint, btn, cb) {
  var o = sheet(title, '<label class="form-label" for="askTa">' + esc(hint) + '</label><textarea class="form-control" id="askTa" rows="3" maxlength="300"></textarea><div class="lg-err" id="askEr" style="margin-top:6px"></div><button type="button" class="btn btn-blue btn-lg btn-full" style="margin-top:12px" id="askGo">' + esc(btn) + '</button>');
  $('askTa').focus(); $('askGo').onclick = function () { var v = $('askTa').value.trim(); if (!v) { $('askEr').textContent = 'Please fill this in.'; return; } o.remove(); cb(v); };
}
