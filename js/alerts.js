/* Execution Check v1.0 — receiving alerts (store, AM, HO Support, Reviewer).
   alerts/{id} is written by Admin, or by an AM for their own stores. Open apps hear it live;
   closed apps are rung by the Cloud Function that watches the same collection (see push.js). */
'use strict';
var AL_SEEN = 'ecp_alert_seen_v42', _alUnsub = null, _alRows = [], _alWho = null, _alF = 'all';
function alWho() {
  if (S.role === 'store') { var st = (S.stores || {})[S.storeCode] || {}; return { role: 'store', id: S.storeCode, store: S.storeCode, am: String(st.amCode || ''), zm: [String(st.zfmCode || ''), String(st.zfmName || '')] }; }
  if (S.role === 'am') return { role: 'am', id: 'AM' + S.empcode, am: String(S.empcode || ''), zm: [] };
  if (S.role === 'hosupport') return { role: 'hosupport', id: 'HO' + S.empcode, zm: [] };
  if (S.role === 'reviewer') return { role: 'reviewer', id: 'RV' + S.empcode, zm: [] };
  return null;
}
function alHits(a, w) {
  var t = a.target || {}, roles = t.roles || ['store', 'am'];
  if (roles.indexOf(w.role) < 0) return false;
  if (a.expiresAt && a.expiresAt < nowISO()) return false;
  if (a.fromAm && w.am !== String(a.fromAm)) return false;             // an AM can only reach their own stores
  if (w.role === 'hosupport' || w.role === 'reviewer') return true;    // these roles have no area
  if (t.mode === 'all') return true;
  if (w.store) { if ((t.stores || []).length) return t.stores.indexOf(w.store) > -1; }
  if (w.am && (t.ams || []).indexOf(w.am) > -1) return true;
  return (t.zfms || []).some(function (z) { return z && w.zm.indexOf(String(z)) > -1; });
}
function alSeen() { try { return JSON.parse(lsGet(AL_SEEN) || '{}') || {}; } catch (e) { return {}; } }
function alMarkSeen(id) { var s = alSeen(); s[id] = Date.now(); var ks = Object.keys(s); if (ks.length > 300) ks.sort(function (a, b) { return s[a] - s[b]; }).slice(0, ks.length - 300).forEach(function (k) { delete s[k]; }); lsSet(AL_SEEN, JSON.stringify(s)); }
function alUnread() { var s = alSeen(); return _alRows.filter(function (a) { return !s[a.id]; }).length; }
function alBeep() { try { var A = window.AudioContext || window.webkitAudioContext; var ac = alBeep._ac = alBeep._ac || new A(), o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.35); } catch (e) { } }
function alUrgent(a) {
  if ($('alUrgentOv')) return;
  var o = document.createElement('div'); o.id = 'alUrgentOv'; o.className = 'al-urgent'; o.setAttribute('role', 'alertdialog');
  o.innerHTML = '<div><div class="al-pulse">!</div><h2>' + esc(a.title) + '</h2><p>' + esc(a.body) + '</p><img alt="" style="display:none">' + slideHtml(a.subjectId ? 'Slide to open the survey' : 'Slide: I have seen this', 'urgent') + '</div>';
  document.body.appendChild(o); alFillPic(a, o.querySelector('img'));
  alBeep(); var iv = setInterval(alBeep, 1500); haptic([400, 200, 400, 200, 400]);
  bindSlide(o.querySelector('.slide'), function () { clearInterval(iv); o.remove(); alRead(a); if (a.subjectId) alOpenSubject(a.subjectId); });
}
function alFillPic(a, im) { if (!im) return; if (a.imgData) { im.src = a.imgData; im.style.display = ''; } else if (a.img) refImgGet(a.img, function (u) { if (u) { im.src = u; im.style.display = ''; } }); }
function alSysNotify(a) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var opt = { body: a.body || '', tag: 'ec-' + a.id, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', requireInteraction: !!a.urgent, data: { open: a.subjectId || '' } };
    var plain = function () { try { new Notification(a.title || 'Alert', opt); } catch (e) { } };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.showNotification(a.title || 'Alert', opt); else plain(); }).catch(plain); else plain();
  } catch (e) { }
}
function alRead(a) {
  var w = _alWho; if (!w || !a || !a.id || alSeen()[a.id]) return;
  alMarkSeen(a.id); alPaintBell();
  db.collection('alertreads').doc(a.id + '__' + w.id).set({ alertId: a.id, who: w.id, role: w.role, storeCode: w.store || '', name: S.empName || '', at: nowISO() }).catch(function () { });
}
function alPaintBell() {
  var b = $('alertBell'); if (!b) return; var n = alUnread();
  b.style.display = _alWho && !isM() ? 'inline-flex' : 'none'; $('alertBellN').textContent = n ? String(n) : ''; $('alertBellN').style.display = n ? 'flex' : 'none'; paintTabs();
}
function startAlerts() {
  var w = alWho(); if (!w || !db) return;
  if (_alUnsub && _alWho && _alWho.id === w.id) { alPaintBell(); return; }
  stopAlerts(); _alWho = w; try { pingAdoption(); } catch (e) { } setTimeout(function () { alertsGate(false); }, 900);
  var since = new Date(Date.now() - 3 * 86400000).toISOString(), first = true;
  try {
    _alUnsub = db.collection('alerts').where('at', '>=', since).onSnapshot(function (qs) {
      var rows = []; qs.forEach(function (d) { var o = d.data(); o.id = d.id; if (alHits(o, w)) rows.push(o); });
      rows.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      var seen = alSeen(), fresh = rows.filter(function (a) { return !seen[a.id] && _alRows.every(function (x) { return x.id !== a.id; }); });
      _alRows = rows; alPaintBell(); if (_scr === 'scrInbox') paintAlerts(); if ($('homeAlert') && rows[0]) $('homeAlert').outerHTML = latestAlertCard();
      fresh.slice().reverse().forEach(function (a) {
        if (a.urgent) { alUrgent(a); if (!first) alSysNotify(a); }
        else if (!first) { toast(a.title + (a.body ? ': ' + a.body : ''), 6000); alBeep(); alSysNotify(a); }
      });
      first = false;
    }, function (e) { console.warn('[alerts]', e && e.message); });
  } catch (e) { console.warn('[alerts]', e); }
}
function stopAlerts() { try { if (_alUnsub) _alUnsub(); } catch (e) { } _alUnsub = null; _alWho = null; _alRows = []; alPaintBell(); }
function alOpenSubject(id) {
  if (!leaveOk()) return;
  if (S.role === 'store') { _home.at = 0; openSurveyById(id); return; }
  if (S.role === 'am') { AH.sel = id; showScreen('scrAM'); renderAMHome(); }
}
function alertCardHtml(a, isNew) {
  var link = a.subjectId && (S.role === 'store' || S.role === 'am');
  if (a.img && !a.imgData) setTimeout(paintRefImgs, 0);
  return '<div class="alc' + (isNew ? ' new' : '') + '" data-alid="' + esc(a.id || '') + '">' + (a.img || a.imgData ? '<img class="al-pic js-zoom" alt="" data-title="' + esc(a.title) + '"' + (a.imgData ? ' src="' + safeSrc(a.imgData) + '"' : ' data-refid="' + esc(a.img) + '"') + '>' : '') +
    '<div class="alc-b"><span class="ico"' + (a.urgent ? ' style="background:var(--red-bg);color:var(--bad)"' : '') + '>' + I(a.urgent ? 'alert' : a.kind === 'survey' ? 'clip' : a.kind === 'reminder' ? 'clock' : 'bell', 'l') + '</span><div class="f1"><div class="alc-m"><span>' + esc((a.by || 'Central Ops') + ' · ' + fmtWhen(a.at)) + '</span>' + (isNew ? '<b>New</b>' : a.urgent ? '<span class="badge badge-red">Urgent</span>' : '') + '</div><h3>' + esc(a.title) + '</h3>' + (a.body ? '<p>' + esc(a.body) + '</p>' : '') + (link ? '<button type="button" class="btn btn-blue btn-sm" data-alopen="' + esc(a.subjectId) + '">Open the survey</button>' : '') + '</div></div></div>';
}
function openAlertsList() { showScreen('scrInbox'); paintAlerts(); }
function paintAlerts() {
  var st = notifState(), seen = alSeen();
  $('alertNotifTip').innerHTML = st === 'default' ? '<div class="info-box" style="display:flex;gap:10px;align-items:center;justify-content:space-between"><span>Get these as phone notifications too</span><button type="button" class="btn btn-sm btn-blue" id="btnAlNotifOn">Turn on</button></div>' : st === 'denied' ? '<div class="small text2">Notifications are blocked. Allow them in your phone settings to get alerts outside the app.</div>' : '';
  on('btnAlNotifOn', 'click', function () { askNotif(paintAlerts); });
  var F = { all: _alRows, unread: _alRows.filter(function (a) { return !seen[a.id]; }), urgent: _alRows.filter(function (a) { return a.urgent; }), survey: _alRows.filter(function (a) { return a.subjectId; }) };
  $('alertFilter').innerHTML = [['all', 'All'], ['unread', 'Unread'], ['urgent', 'Urgent'], ['survey', 'Surveys']].map(function (x) { return '<button type="button" class="chip' + (_alF === x[0] ? ' on' : '') + '" data-alf="' + x[0] + '">' + x[1] + ' ' + F[x[0]].length + '</button>'; }).join('');
  $('alertList').innerHTML = F[_alF].length ? F[_alF].map(function (a) { return alertCardHtml(a, !seen[a.id]); }).join('') : '<div class="empty"><div class="empty-t">' + (_alF === 'all' ? 'No alerts in the last 3 days' : 'Nothing here') + '</div></div>';
  paintRefImgs($('alertList'));
  F[_alF].forEach(function (a) { if (!a.urgent) setTimeout(function () { if (_scr === 'scrInbox') alRead(a); }, 1500); });   // seen on screen = read; urgent needs its own slide
}
function fmtWhen(iso) { try { var d = new Date(iso), t = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), n = new Date(); if (isNaN(d)) return iso || ''; if (d.toDateString() === n.toDateString()) return 'today ' + t; n.setDate(n.getDate() - 1); if (d.toDateString() === n.toDateString()) return 'yesterday ' + t; return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ', ' + t; } catch (e) { return iso || ''; } }
function uniq(a) { var o = {}, r = []; (a || []).forEach(function (x) { if (x && !o[x]) { o[x] = 1; r.push(x); } }); return r; }
function wireAlerts() {
  on('alertBell', 'click', function () { goTab('scrInbox'); });
  document.addEventListener('click', function (e) {
    var b, t = e.target; if (!t.closest) return;
    if ((b = t.closest('[data-alf]'))) { _alF = b.getAttribute('data-alf'); paintAlerts(); return; }
    if ((b = t.closest('.alc[data-alid]')) && _alWho) { var a = _alRows.filter(function (x) { return x.id === b.getAttribute('data-alid'); })[0]; if (a) { alRead(a); b.classList.remove('new'); } }
    if ((b = t.closest('[data-alopen]'))) alOpenSubject(b.getAttribute('data-alopen'));
  });
  wireBroadcast();
}
