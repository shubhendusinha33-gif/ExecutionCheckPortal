/* Execution Check v1.0 — secure sign-in
   Staff (Admin, AM, Reviewer, HO Support): emp code + password, Firebase Auth. The role and department
   come from the signed account token (custom claims), never from the browser.
   Store: store code + store PIN + live selfie + GPS. The server checks PIN and distance, then signs the phone in.
   Before sign-in the browser holds an anonymous session that can only read config/public and write a consent record. */
'use strict';
var fns = null, gRole = 'STORE', _booted = false, _signing = false;
function call(name, data) { return fns.httpsCallable(name)(data || {}).then(function (r) { return r.data; }); }
function errText(e) {
  var c = (e && e.code) || '', m = (e && e.message) || 'Something went wrong';
  if (/wrong-password|user-not-found|invalid-credential|invalid-login|invalid-email/.test(c)) return 'Emp code or password is not correct.';
  if (/too-many-requests/.test(c)) return 'Too many tries. Wait a few minutes, then try again.';
  if (/user-disabled/.test(c)) return 'This account is switched off. Contact Central Ops.';
  if (/network|unavailable/.test(c)) return 'No internet connection. Check the network and try again.';
  if (/functions\/(internal|not-found)/.test(c)) return 'The sign-in service is not answering. Try again in a minute.';
  return m.replace(/^Firebase:\s*/, '');
}
function setupFail(t) { $('setupMsg').textContent = t; showScreen('scrSetup'); }
function initFirebase() {
  showScreen('scrLoading'); paintLogos();
  if (typeof firebase === 'undefined') { setupFail('Could not load Firebase. Check internet and reload.'); return; }
  try {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore(); auth = firebase.auth(); fns = firebase.app().functions(FN_REGION);
    try { if (/[?&]longpoll=1/.test(location.search) || localStorage.getItem('vmm_force_longpoll') === '1') db.settings({ experimentalForceLongPolling: true, useFetchStreams: false }); } catch (e) { }
  } catch (e) { setupFail('Firebase failed: ' + e.message); return; }
  var to = setTimeout(function () { if (!_booted) setupFail('Still loading… check your network and tap Reload.'); }, 12000);
  auth.onAuthStateChanged(function (u) {
    if (_signing) return;
    if (!u) { auth.signInAnonymously().catch(function (e) { clearTimeout(to); setupFail('Could not start: ' + errText(e)); }); return; }
    clearTimeout(to); _booted = true;
    var gate = function () { loadPublicConfig(function () { buildLogin(); showScreen('scrLogin'); }); };
    u.getIdTokenResult().then(function (t) {
      if (t.claims.role === 'store' && Number(t.claims.until || 0) < Date.now()) { signOutNow(); return; }
      if (u.isAnonymous && !t.claims.role) gate(); else enterWithClaims(t.claims, true);
    }).catch(function () { if (u.isAnonymous) gate(); else auth.signOut(); });
  });
}
function cfgDefaults(c) {
  c = c || {}; if (!c.reviewers) c.reviewers = {}; if (!Array.isArray(c.departments)) c.departments = [];
  if (!c.hoDeptMails) c.hoDeptMails = {}; if (c.matchThreshold == null) c.matchThreshold = 60;
  if (c.geoRadius) GEO_RADIUS_M = c.geoRadius; return c;
}
function loadPublicConfig(done) { db.collection('config').doc('public').get().then(function (d) { S.config = cfgDefaults(d.exists ? d.data() : {}); done(); }).catch(function () { S.config = cfgDefaults({}); done(); }); }
function loadConfig(done) { if (S.role === 'store') { loadPublicConfig(done); return; } db.collection('config').doc('app').get().then(function (d) { S.config = cfgDefaults(d.exists ? d.data() : {}); done(); }).catch(function (e) { S.config = cfgDefaults(S.config); toast('Settings could not load: ' + e.message); done(); }); }
function saveConfig(done) {
  var c = S.config, pub = { testMode: !!c.testMode, geoRadius: c.geoRadius || GEO_RADIUS_M, matchThreshold: cfgThr(), pinOff: !!c.pinOff, defaultTheme: c.defaultTheme || DEFAULT_THEME };
  var bt = db.batch(); bt.set(db.collection('config').doc('app'), c, { merge: true }); bt.set(db.collection('config').doc('public'), pub, { merge: true });
  bt.commit().then(function () { if (done) done(); }).catch(function (e) { toast('Save failed: ' + e.message); });
}
/* The signed token decides the role. localStorage only remembers the shift's selfie and designation. */
function enterWithClaims(c, restored) {
  var roles = { admin: 1, am: 1, reviewer: 1, hosupport: 1, store: 1 };
  if (!roles[c.role]) { toast('This account has no role yet. Contact Central Ops.'); signOutNow(); return; }
  var m = {}; try { m = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}') || {}; } catch (e) { }
  S.role = c.role; S.empcode = c.code || ''; S.empName = c.name || ''; S.dept = c.dept || null; S.storeCode = c.store || null;
  if (restored && m.role === c.role && m.empcode === S.empcode) { S.selfie = m.selfie || null; S.gps = m.gps || null; S.designation = m.designation || null; }
  if (c.desig) S.designation = c.desig;
  if (c.role === 'store' && restored && (!m.ts || Date.now() - m.ts > 14 * 3600000 || m.storeCode !== S.storeCode)) { signOutNow(); return; }
  if (c.mustChange) { askNewPassword(); return; }   /* the server gives no data until the temporary password is replaced */
  loadConfig(function () {
    applyTheme();
    if (c.role === 'admin') { enterAdmin(); return; }
    if (c.role === 'reviewer') { enterReviewer(); return; }
    if (c.role === 'hosupport') { enterHOSupport(); return; }
    if (c.role === 'am') { if (restored || testMode()) { if (!S.selfie) S.selfie = STORE_PERSON_ICON; enterAM(); } else amConsentGate(function () { openSelfie(); }); return; }
    db.collection('stores').doc(S.storeCode).get().then(function (d) {
      var st = d.data() || {}; if (!d.exists || st.active === false) { alert('Store ' + S.storeCode + ' is not active in the Store Master. Contact Central Ops.'); signOutNow(); return; }
      S.stores[S.storeCode] = st; S.storeName = st.name || S.storeCode; finishStoreLogin();
    }).catch(function (e) { toast(errText(e)); signOutNow(); });
  });
}
function signOutNow() { clearSession(); _signing = false; return auth.signOut(); }
function buildLogin() {
  $('loginCode').value = ''; $('loginName').value = ''; $('loginPass').value = ''; $('loginStore').value = ''; $('loginPin').value = '';
  $('loginDesig').innerHTML = DESIGNATIONS.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('');
  $('testBanner').style.display = testMode() ? 'flex' : 'none'; $('loginPinWrap').style.display = S.config && S.config.pinOff ? 'none' : '';
  pickRole(lsGet('ec_last_role') || 'STORE'); if (typeof fitLogin === 'function') fitLogin();
}
function pickRole(r) {
  var changed = gRole !== r; gRole = r; var st = r === 'STORE';
  document.querySelectorAll('.role[data-role]').forEach(function (b) { var o = b.getAttribute('data-role') === r; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
  $('storeFieldsWrap').style.display = st ? '' : 'none'; $('loginNameWrap').style.display = st ? '' : 'none'; $('loginPassWrap').style.display = st ? 'none' : '';
  $('loginCodeLbl').textContent = r === 'ADMIN' ? 'Admin E-code' : r === 'AM' ? 'AM emp code' : 'Emp code';
  $('loginErr').style.display = 'none';
  if (changed) { var f = $('lgForm'); f.classList.remove('swap'); void f.offsetWidth; f.classList.add('swap'); }
}
function lerr(m, id) { var e = $('loginErr'); e.textContent = m; e.style.display = 'block'; if (id && $(id)) $(id).focus(); }
function doContinue() {
  if (_signing) return;
  $('loginErr').style.display = 'none';
  var code = $('loginCode').value.trim();
  if (gRole === 'STORE') {
    var sc = $('loginStore').value.trim().toUpperCase(), pin = $('loginPin').value.trim(), nm = $('loginName').value.trim();
    if (!STORE_CODE_RX.test(sc)) return lerr('Store code is 2 letters and 2 digits, for example HH02.', 'loginStore');
    if (!(S.config && S.config.pinOff) && !/^\d{6}$/.test(pin)) return lerr('Enter the 6-digit store PIN.', 'loginPin');
    if (!/^\d{5,}$/.test(code)) return lerr('Emp code needs at least 5 digits.', 'loginCode');
    if (!/^[A-Za-z][A-Za-z .'-]{1,}$/.test(nm)) return lerr('Enter your name (letters only).', 'loginName');
    if (!isMobile() && !testMode() && !DEMO) return lerr('Store sign-in works on a phone only. Open this page on your phone.');
    busy(true);
    call('storeCheck', { store: sc, pin: pin }).then(function (r) {
      busy(false); S.role = 'store'; S.empcode = code; S.empName = nm; S.designation = $('loginDesig').value; S.storeCode = sc; S.storeName = r.name; S._pin = pin;
      if (r.testMode) { S.selfie = STORE_PERSON_ICON; S.gps = 'TEST-MODE'; storeSignIn(null); } else openSelfie();
    }).catch(function (e) { busy(false); lerr(errText(e)); });
    return;
  }
  if (!/^\d{4,}$/.test(code)) return lerr('Enter your emp code (numbers only).', 'loginCode');
  var pw = $('loginPass').value; if (!pw) return lerr('Enter your password.', 'loginPass');
  var want = { ADMIN: 'admin', AM: 'am', REVIEWER: 'reviewer', HOSUPPORT: 'hosupport' }[gRole];
  busy(true); _signing = true;
  auth.signInWithEmailAndPassword(code + STAFF_DOMAIN, pw).then(function (u) { return u.user.getIdTokenResult(true); }).then(function (t) {
    busy(false); _signing = false; lsSet('ec_last_role', gRole);
    if (t.claims.role !== want) { var is = { admin: 'Admin', am: 'Area Manager', reviewer: 'Reviewer', hosupport: 'HO Support' }[t.claims.role]; signOutNow(); lerr(is ? 'This emp code is set up as ' + is + '. Choose ' + is + ' above.' : 'This account has no role yet. Contact Central Ops.'); return; }
    enterWithClaims(t.claims, false);
  }).catch(function (e) { busy(false); _signing = false; lerr(errText(e), 'loginPass'); });
}
function busy(on) { var b = $('btnContinue'); b.disabled = on; b.classList.toggle('busy', on); }
function openSelfie() {
  $('ovSelfie').classList.add('show'); S.gps = null; S.coords = null;
  $('selfieWho').textContent = S.role === 'am' ? S.empName : (S.storeCode + ' · ' + (S.storeName || ''));
  if (S.role === 'am') { $('selfieGeo').textContent = 'No location is captured for Area Managers'; S.gps = ''; }
  else { $('selfieGeo').textContent = 'Getting your location…'; getGPS(function (g, err, co) { if (g) { S.gps = g; S.coords = co; $('selfieGeo').textContent = 'Location ready · ' + g; } else $('selfieGeo').textContent = err || 'No location'; }); }
  startCam('selfieVid', 'user', function (ok, msg) { if (!ok) toast(msg || 'Camera error'); });
}
function captureSelfie() {
  if (!camStream) { toast('Camera not ready'); return; }
  if (S.role !== 'am' && !S.coords) { toast('Waiting for location. Keep Location ON.'); return; }
  S.selfie = grabFrame('selfieVid', 480, 64, true); stopCam(); $('ovSelfie').classList.remove('show');
  if (S.role === 'am') { enterAM(); return; }
  storeSignIn(S.coords);
}
function cancelSelfie() { stopCam(); $('ovSelfie').classList.remove('show'); if (S.role === 'am') signOutNow(); }
function storeSignIn(co) {
  loader(true, 'Checking you are at the store…'); _signing = true;
  call('storeLogin', { store: S.storeCode, pin: S._pin, code: S.empcode, name: S.empName, designation: S.designation, lat: co && co.latitude, lng: co && co.longitude }).then(function () { return auth.currentUser.getIdTokenResult(true); }).then(function (t) {
      delete S._pin; loader(false); _signing = false; lsSet('ec_last_role', 'STORE'); saveSession(); enterWithClaims(t.claims, true);
    }).catch(function (e) { delete S._pin; loader(false); _signing = false; showScreen('scrLogin'); lerr(errText(e)); });
}
function finishStoreLogin() { try { linkConsentIdentity('store', S.empcode, S.empName, S.storeCode); } catch (e) { } saveSession(); showScreen('scrStore'); renderStoreHome(); openFromLink(); }
/* a tapped notification opens the app with ?open=<survey id> */
function openFromLink(id) {
  if (!id) { id = new URLSearchParams(location.search).get('open'); if (!id) return; try { var u = new URL(location.href); u.searchParams.delete('open'); history.replaceState(null, '', u.pathname + u.search); } catch (e) { } }
  if (S.role === 'store' || S.role === 'am') alOpenSubject(id);
}
function askNewPassword() {
  $('ovNewPass').classList.add('show'); $('npErr').textContent = ''; $('np1').value = ''; $('np2').value = '';
  $('btnNewPass').onclick = function () {
    var a = $('np1').value, b = $('np2').value;
    if (a.length < 8 || !/\d/.test(a) || !/[A-Za-z]/.test(a)) { $('npErr').textContent = 'Use at least 8 characters with letters and numbers.'; return; }
    if (a !== b) { $('npErr').textContent = 'The two passwords do not match.'; return; }
    loader(true, 'Saving your password…');
    call('changeOwnPassword', { password: a }).then(function () { return auth.signInWithEmailAndPassword(S.empcode + STAFF_DOMAIN, a); }).then(function (u) { return u.user.getIdTokenResult(true); })
      .then(function (t) { loader(false); $('ovNewPass').classList.remove('show'); toast('Password changed'); enterWithClaims(t.claims, false); }).catch(function (e) { loader(false); $('npErr').textContent = errText(e); });
  };
}
function logout() {
  stopCam(); var bye; try { stopAlerts(); } catch (e) { } try { bye = dropPushToken(); } catch (e) { }
  var cfg = S.config; S = { role: null, empcode: null, empName: null, designation: null, dept: null, storeCode: null, storeName: null, selfie: null, gps: null, coords: null, config: cfg, currentSubject: null, stores: {} };
  try { invalidateSubjectCaches(); } catch (e) { }
  showScreen('scrLoading');
  /* the phone's push address is removed while still signed in; never wait more than 2.5 s */
  Promise.race([Promise.resolve(bye), new Promise(function (r) { setTimeout(r, 2500); })]).then(signOutNow);
}
