/* Execution Check v1.0 — sign-in, same as v42: no PIN and no staff password.
   Store: store code + emp code + name on a phone, then live selfie and location near the store.
   AM: emp code mapped in the Store Master + selfie. Reviewer: emp code on the reviewer list. HO Support: department.
   Admin: E-code + password. */
'use strict';
var gRole = 'STORE';
/* AM and ZFM check store submissions the same way; only their store list differs (amCode vs zfmCode) */
function isMgr() { return S.role === 'am' || S.role === 'zfm'; }
function errText(e) {
  var c = (e && e.code) || '', m = (e && e.message) || 'Something went wrong';
  if (/network|unavailable/.test(c)) return 'No internet connection. Check the network and try again.';
  if (/permission-denied/.test(c)) return 'The database did not allow this. Contact Central Ops.';
  return m.replace(/^Firebase:\s*/, '');
}
function setupFail(t) { $('setupMsg').textContent = t; showScreen('scrSetup'); }
function initFirebase() {
  showScreen('scrLoading'); paintLogos();
  if (typeof firebase === 'undefined') { setupFail('Could not load Firebase. Check internet and reload.'); return; }
  try {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore(); auth = firebase.auth();
    try { if (/[?&]longpoll=1/.test(location.search) || localStorage.getItem('vmm_force_longpoll') === '1') db.settings({ experimentalForceLongPolling: true, useFetchStreams: false }); } catch (e) { }
  } catch (e) { setupFail('Firebase failed: ' + e.message); return; }
  var to = setTimeout(function () { setupFail('Still loading… check your network and tap Reload.'); }, 12000);
  auth.signInAnonymously().then(function () {
    clearTimeout(to);
    loadConfig(function () { applyTheme(); restoreSession(function (ok) { if (!ok) { S.role = null; buildLogin(); showScreen('scrLogin'); } }); });
  }).catch(function (e) { clearTimeout(to); setupFail('Could not start: ' + errText(e)); });
}
function cfgDefaults(c) {
  c = c || {}; if (!c.reviewers) c.reviewers = {}; if (!Array.isArray(c.departments)) c.departments = [];
  if (!c.hoDeptMails) c.hoDeptMails = {}; if (c.matchThreshold == null) c.matchThreshold = 60;
  if (c.geoRadius) GEO_RADIUS_M = c.geoRadius; return c;
}
var _cfgOk = false;
function loadConfig(done) { db.collection('config').doc('app').get().then(function (d) { _cfgOk = true; S.config = cfgDefaults(d.exists ? d.data() : {}); done(); }).catch(function (e) { _cfgOk = false; S.config = cfgDefaults(S.config); toast('Settings could not load: ' + errText(e)); done(); }); }
/* mergeFields replaces each setting whole; a plain merge would bring a removed reviewer back */
function saveConfig(done) {
  if (!_cfgOk) { toast('Settings did not load, so nothing was saved. Reload the page and try again.'); return; }
  db.collection('config').doc('app').set(S.config, { mergeFields: Object.keys(S.config) }).then(function () { if (done) done(); }).catch(function (e) { toast('Save failed: ' + errText(e)); });
}
function restoreSession(cb) {
  var s = null; try { s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { }
  if (!s || !s.role || !s.ts || Date.now() - s.ts > 14 * 3600000) { clearSession(); cb(false); return; }
  ['role', 'empcode', 'empName', 'designation', 'dept', 'storeCode', 'storeName', 'selfie', 'gps'].forEach(function (k) { S[k] = s[k] || null; });
  if (s.role === 'admin' && isAdminCode(S.empcode)) { enterAdmin(); cb(true); return; }
  if (s.role === 'reviewer' && isReviewer(S.empcode)) { enterReviewer(); cb(true); return; }
  if (s.role === 'am' || s.role === 'zfm') { enterAM(); cb(true); return; }
  if (s.role === 'hosupport' && S.dept) { enterHOSupport(); cb(true); return; }
  if (s.role !== 'store' || !S.storeCode) { clearSession(); cb(false); return; }
  db.collection('stores').doc(S.storeCode).get().then(function (d) {
    var bad = storeProblem(S.storeCode, d, true); if (bad) { clearSession(); cb(false); lerr(bad); return; }
    S.stores[S.storeCode] = d.data(); S.storeName = S.storeName || d.data().name || S.storeCode; finishStoreLogin(); cb(true);
  }).catch(function (e) { cb(false); lerr(errText(e)); });
}
function isAdminCode(c) { return Object.prototype.hasOwnProperty.call(ADMINS, String(c)); }
function isReviewer(c) { return !!((S.config && S.config.reviewers) || {})[c] || isAdminCode(c); }
function buildLogin() {
  ['loginCode', 'loginName', 'loginPass', 'loginStore'].forEach(function (i) { $(i).value = ''; });
  $('loginDesig').innerHTML = DESIGNATIONS.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('');
  fillAllDeptSelects(); $('loginDept').value = '';
  $('testBanner').style.display = testMode() ? 'flex' : 'none';
  pickRole(lsGet('ec_last_role') || 'STORE'); if (typeof fitLogin === 'function') fitLogin();
}
function pickRole(r) {
  var changed = gRole !== r; gRole = r;
  document.querySelectorAll('.role[data-role]').forEach(function (b) { var o = b.getAttribute('data-role') === r; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
  $('storeFieldsWrap').style.display = r === 'STORE' ? '' : 'none'; $('loginDeptWrap').style.display = r === 'HOSUPPORT' ? '' : 'none';
  $('loginNameWrap').style.display = r === 'ADMIN' ? 'none' : ''; $('loginPassWrap').style.display = r === 'ADMIN' ? '' : 'none';
  $('loginCodeLbl').textContent = r === 'ADMIN' ? 'Admin E-code' : r === 'AM' ? 'AM emp code' : r === 'ZFM' ? 'ZFM emp code' : 'Emp code';
  $('loginErr').style.display = 'none';
  if (changed) { var f = $('lgForm'); f.classList.remove('swap'); void f.offsetWidth; f.classList.add('swap'); }
}
function lerr(m, id) { var e = $('loginErr'); e.textContent = m; e.style.display = 'block'; if (id && $(id)) $(id).focus(); }
function busy(on) { var b = $('btnContinue'); b.disabled = on; b.classList.toggle('busy', on); }
function hexBytes(h) { return new Uint8Array(h.match(/../g).map(function (x) { return parseInt(x, 16); })); }
function checkAdmin(code, pw) {
  if (DEMO) return Promise.resolve(pw === 'demo1234');
  var a = ADMINS[code];
  return crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']).then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hexBytes(a[1]), iterations: 300000 }, k, 256); })
    .then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('') === a[2]; });
}
/* why a store cannot sign in, or '' */
function storeProblem(sc, d, skipGps) {
  if (!d.exists) return 'Store ' + sc + ' is not in the Store Master. Contact Central Ops.';
  var st = d.data() || {}, no = function (v) { return v == null || v === ''; };
  if (st.active === false) return 'Store ' + sc + ' is inactive in the Store Master. Contact Central Ops.';
  if (!skipGps && !testMode() && (no(st.lat) || no(st.lng))) return 'Store ' + sc + ' has no location in the Store Master. Contact Central Ops.';
  return '';
}
function signedIn(role, code, name) { S.role = role; S.empcode = code; S.empName = name; lsSet('ec_last_role', gRole); }
function doContinue() {
  if ($('btnContinue').disabled) return;
  $('loginErr').style.display = 'none';
  var code = $('loginCode').value.trim(), nm = $('loginName').value.trim();
  if (gRole === 'STORE' && !STORE_CODE_RX.test($('loginStore').value.trim())) return lerr('Store code is 2 letters and 2 digits, for example HH02.', 'loginStore');
  if (!/^\d{5,}$/.test(code)) return lerr('Emp code needs at least 5 digits.', 'loginCode');
  if (gRole === 'ADMIN') {
    if (!isAdminCode(code)) return lerr('This is not an admin E-code.', 'loginCode');
    if (!$('loginPass').value) return lerr('Enter your password.', 'loginPass');
    busy(true);
    checkAdmin(code, $('loginPass').value).then(function (ok) { busy(false); if (!ok) return lerr('The password is not correct.', 'loginPass'); $('loginPass').value = ''; signedIn('admin', code, ADMINS[code][0]); enterAdmin(); })
      .catch(function (e) { busy(false); lerr(errText(e)); });
    return;
  }
  if (!/^[A-Za-z][A-Za-z .'-]{1,}$/.test(nm)) return lerr('Enter your name (letters only).', 'loginName');
  if (gRole === 'REVIEWER') { if (!isReviewer(code)) return lerr('This emp code is not on the reviewer list. Contact Central Ops.', 'loginCode'); signedIn('reviewer', code, nm); enterReviewer(); return; }
  if (gRole === 'HOSUPPORT') { var dp = $('loginDept').value; if (!dp) return lerr('Choose your department.', 'loginDept'); signedIn('hosupport', code, nm); S.dept = dp; enterHOSupport(); return; }
  if (gRole === 'AM' || gRole === 'ZFM') {
    var zf = gRole === 'ZFM';
    busy(true);
    db.collection('stores').where(zf ? 'zfmCode' : 'amCode', '==', String(code)).get().then(function (qs) {
      busy(false); if (qs.empty) return lerr('No stores are mapped to ' + (zf ? 'ZFM' : 'AM') + ' code ' + code + ' in the Store Master.', 'loginCode');
      var a = []; qs.forEach(function (d) { var o = d.data(); o.code = o.code || d.id; a.push(o); }); a.sort(function (x, y) { return x.code.localeCompare(y.code); });
      signedIn(zf ? 'zfm' : 'am', code, nm); S.amStores = a;
      if (testMode()) { S.selfie = STORE_PERSON_ICON; S.gps = ''; enterAM(); } else amConsentGate(openSelfie);
    }).catch(function (e) { busy(false); lerr(errText(e)); });
    return;
  }
  var sc = $('loginStore').value.trim().toUpperCase();
  if (!isMobile() && !testMode() && !DEMO) return lerr('Store sign-in works on a phone only. Open this page on your phone.');
  busy(true);
  db.collection('stores').doc(sc).get().then(function (d) {
    busy(false); var bad = storeProblem(sc, d); if (bad) return lerr(bad, 'loginStore');
    signedIn('store', code, nm); S.designation = $('loginDesig').value; S.storeCode = sc; S.stores[sc] = d.data(); S.storeName = d.data().name || sc;
    if (testMode()) { S.selfie = STORE_PERSON_ICON; S.gps = 'TEST-MODE'; finishStoreLogin(); } else openSelfie();
  }).catch(function (e) { busy(false); lerr(errText(e)); });
}
function openSelfie() {
  $('ovSelfie').classList.add('show'); S.gps = null; S.coords = null;
  $('selfieWho').textContent = isMgr() ? S.empName : (S.storeCode + ' · ' + (S.storeName || ''));
  if (isMgr()) { $('selfieGeo').textContent = 'No location is captured for Area Managers'; S.gps = ''; }
  else { $('selfieGeo').textContent = 'Getting your location…'; getGPS(function (g, err, co) { if (g) { S.gps = g; S.coords = co; $('selfieGeo').textContent = 'Location ready · ' + g; } else $('selfieGeo').textContent = err || 'No location'; }); }
  startCam('selfieVid', 'user', function (ok, msg) { if (!ok) toast(msg || 'Camera error'); });
}
function captureSelfie() {
  if (!camStream) { toast('Camera not ready'); return; }
  if (!isMgr() && !S.coords) { toast('Waiting for location. Keep Location ON.'); return; }
  if (!isMgr()) {
    var st = S.stores[S.storeCode], m = haversine(S.coords.latitude, S.coords.longitude, Number(st.lat), Number(st.lng));
    if (!(m <= GEO_RADIUS_M)) { cancelSelfie(); lerr('You are ' + m + ' m from the store. Move within ' + GEO_RADIUS_M + ' m and try again.'); return; }
  }
  S.selfie = grabFrame('selfieVid', 480, 64, true); stopCam(); $('ovSelfie').classList.remove('show');
  if (isMgr()) enterAM(); else finishStoreLogin();
}
function cancelSelfie() { stopCam(); $('ovSelfie').classList.remove('show'); S.role = null; }
function finishStoreLogin() { try { linkConsentIdentity('store', S.empcode, S.empName, S.storeCode); } catch (e) { } saveSession(); showScreen('scrStore'); renderStoreHome(); openFromLink(); }
/* a tapped notification opens the app with ?open=<survey id> */
function openFromLink(id) {
  if (!id) { id = new URLSearchParams(location.search).get('open'); if (!id) return; try { var u = new URL(location.href); u.searchParams.delete('open'); history.replaceState(null, '', u.pathname + u.search); } catch (e) { } }
  if (S.role === 'store' || S.role === 'am') alOpenSubject(id);
}
function logout() {
  stopCam(); try { stopAlerts(); } catch (e) { } try { dropPushToken(); } catch (e) { }
  clearSession(); var cfg = S.config;
  S = { role: null, empcode: null, empName: null, designation: null, dept: null, storeCode: null, storeName: null, selfie: null, gps: null, coords: null, config: cfg, currentSubject: null, stores: {}, amStores: [] };
  _amTask = null; _amRec = null; _amEditMode = false; _hoIssues = []; try { invalidateSubjectCaches(); } catch (e) { }
  buildLogin(); showScreen('scrLogin');
}
