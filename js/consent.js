/* Execution Check v1.0 — consent */
'use strict';
/* ==========================================================================
   v22 — CONSENT + PRIVACY POLICY GATE  (DDR pattern)
   Asked ONCE per device/browser, then cached in localStorage forever.
   Audit row written to Firestore 'consents':
     Device ID | Identity (who logged in on this device) | Accepted At |
     App Version | Platform (iOS/Android/Windows/Mac) | Browser
   Identity is unknown at consent time by design, so it is back-filled on the
   first login from this device (e.g. HH01_SUMIT_6115513).
   ========================================================================== */
var CONSENT_KEY = 'vmm_exec_consent_v22';
var POLICY_KEY = 'vmm_exec_policy_v22';
var DEVICE_KEY = 'vmm_exec_device_id';
var CDOC_KEY = 'vmm_exec_consent_doc';
var AM_CONSENT_KEY = 'vmm_exec_amconsent_v25';   // v25 — AM camera-only consent (per device)
var _consentPendingLink = null;

/* the demo keeps its own copies, so it can never sign in or give consent for the live app */
function lsKey(k) { return DEMO && k !== 'ec_theme' ? 'demo_' + k : k; }
function lsGet(k) { try { return localStorage.getItem(lsKey(k)); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(lsKey(k), v); } catch (e) { } }

function deviceId() {
  var d = lsGet(DEVICE_KEY);
  if (!d) { d = 'DEV-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase(); lsSet(DEVICE_KEY, d); }
  return d;
}
/* iOS / Android / Windows / macOS — iPadOS 13+ reports as Mac, so check touch points too */
function platformOf() {
  var ua = navigator.userAgent || '', p = navigator.platform || '';
  var maxTouch = navigator.maxTouchPoints || 0;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Mac/i.test(p) && maxTouch > 1) return 'iOS';            // iPadOS desktop-mode
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows|Win32|Win64/i.test(ua + p)) return 'Windows';
  if (/Mac/i.test(ua + p)) return 'macOS';
  if (/Linux/i.test(ua + p)) return 'Linux';
  return 'Other';
}
function browserOf() {
  var ua = navigator.userAgent || '', m;
  if ((m = ua.match(/Edg\/([\d.]+)/))) return 'Edge ' + m[1].split('.')[0];
  if ((m = ua.match(/OPR\/([\d.]+)/))) return 'Opera ' + m[1].split('.')[0];
  if ((m = ua.match(/SamsungBrowser\/([\d.]+)/))) return 'Samsung ' + m[1].split('.')[0];
  if ((m = ua.match(/CriOS\/([\d.]+)/))) return 'Chrome iOS ' + m[1].split('.')[0];
  if ((m = ua.match(/FxiOS\/([\d.]+)/))) return 'Firefox iOS ' + m[1].split('.')[0];
  if ((m = ua.match(/Firefox\/([\d.]+)/))) return 'Firefox ' + m[1].split('.')[0];
  if ((m = ua.match(/Chrome\/([\d.]+)/))) return 'Chrome ' + m[1].split('.')[0];
  if ((m = ua.match(/Version\/([\d.]+).*Safari/))) return 'Safari ' + m[1].split('.')[0];
  if (/Safari/i.test(ua)) return 'Safari';
  return 'Other';
}

function hasConsent() { return !!lsGet(CONSENT_KEY); }
function hasPolicy() { return !!lsGet(POLICY_KEY); }
function showOv(id) { var e = $(id); if (e) e.classList.add('show'); }
function closeOv(id) { var e = $(id); if (e) e.classList.remove('show'); }

/* Read-only re-open (from the "Read the full Privacy Policy" link) */
function openPolicy() {
  if ($('btnPolicyAccept')) $('btnPolicyAccept').style.display = hasPolicy() ? 'none' : 'inline-flex';
  if ($('btnPolicyOk')) $('btnPolicyOk').style.display = hasPolicy() ? 'inline-flex' : 'none';
  if ($('btnPolicyClose')) $('btnPolicyClose').style.display = hasPolicy() ? 'block' : 'none';
  showOv('ovPolicy');
}
/* Step 1 — camera, location, privacy policy and phone alerts in one tap.
   Called straight from the button, so Chrome's notification popup is allowed to open. */
function acceptConsent() {
  var now = nowISO();
  lsSet(CONSENT_KEY, now);
  if (!hasPolicy()) lsSet(POLICY_KEY, now);
  closeOv('ovConsent');
  writeConsentRow();
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') askNotif();
  else if (Notification.permission === 'granted' && lsGet('ec_notif_consent') == null) recordNotifConsent();
}
/* Step 2 — privacy policy */
function acceptPolicy() {
  lsSet(POLICY_KEY, nowISO());
  closeOv('ovPolicy');
  writeConsentRow();
}
/* Best-effort audit write — never blocks the user, retries until Firestore is up */
function writeConsentRow(tries) {
  tries = tries || 0;
  if (lsGet(CDOC_KEY)) { flushIdentity(); return; }
  if (!db || !db.collection) { if (tries < 20) setTimeout(function () { writeConsentRow(tries + 1); }, 1500); return; }
  var row = {
    deviceId: deviceId(),
    identity: '',
    linkedRole: '', linkedCode: '', linkedName: '', linkedStore: '',
    acceptedAt: lsGet(CONSENT_KEY) || nowISO(),
    policyAcceptedAt: lsGet(POLICY_KEY) || '',
    appVersion: APP_VERSION,
    platform: platformOf(),
    browser: browserOf(),
    consentScope: 'camera+location',
    ua: (navigator.userAgent || '').slice(0, 220)
  };
  db.collection('consents').add(row).then(function (ref) { lsSet(CDOC_KEY, ref.id); flushIdentity(); }).catch(function () { });
}
/* v25 — AM consent: camera only, no location. Shown once per device, before the AM selfie. */
var _amConsentNext = null;
function hasAMConsent() { return !!lsGet(AM_CONSENT_KEY); }
function amConsentGate(next) {
  if (hasAMConsent()) { next(); return; }
  _amConsentNext = next;
  if ($('amConsentDevInfo')) $('amConsentDevInfo').innerHTML = '<b>' + esc(platformOf()) + '</b> · ' + esc(browserOf()) + '<br><span class="text2">Device ID:</span> <span class="mono">' + esc(deviceId()) + '</span> · <span class="text2">App</span> ' + APP_VERSION;
  showOv('ovAMConsent');
}
function acceptAMConsent() {
  lsSet(AM_CONSENT_KEY, nowISO());
  closeOv('ovAMConsent');
  writeAMConsentRow();
  var n = _amConsentNext; _amConsentNext = null; if (n) n();
}
function cancelAMConsent() { closeOv('ovAMConsent'); _amConsentNext = null; S.role = null; toast('Camera consent is required for AM validation'); }
/* Phone alerts: recorded only when the person allows notifications (or keeps them on after the one-time question) */
function recordNotifConsent() { lsSet('ec_notif_consent', nowISO()); lsSet('ec_notif_off', ''); writeNotifConsentRow(); }
function writeNotifConsentRow(tries) {
  tries = tries || 0;
  if (!db || !db.collection) { if (tries < 20) setTimeout(function () { writeNotifConsentRow(tries + 1); }, 1500); return; }
  db.collection('consents').add({
    deviceId: deviceId(),
    identity: identityTag(S.role, S.empcode, S.empName, S.storeCode || ''),
    linkedRole: S.role || '', linkedCode: String(S.empcode || ''), linkedName: S.empName || '', linkedStore: S.storeCode || '',
    acceptedAt: lsGet('ec_notif_consent') || nowISO(),
    policyAcceptedAt: lsGet(POLICY_KEY) || '',
    appVersion: APP_VERSION, platform: platformOf(), browser: browserOf(),
    consentScope: 'phone alerts (notifications)',
    ua: (navigator.userAgent || '').slice(0, 220)
  }).catch(function () { });
}
function writeAMConsentRow(tries) {
  tries = tries || 0;
  if (!db || !db.collection) { if (tries < 20) setTimeout(function () { writeAMConsentRow(tries + 1); }, 1500); return; }
  db.collection('consents').add({
    deviceId: deviceId(),
    identity: identityTag('am', S.empcode, S.empName, ''),
    linkedRole: 'am', linkedCode: String(S.empcode || ''), linkedName: S.empName || '', linkedStore: '',
    acceptedAt: lsGet(AM_CONSENT_KEY) || nowISO(),
    policyAcceptedAt: lsGet(POLICY_KEY) || '',
    appVersion: APP_VERSION, platform: platformOf(), browser: browserOf(),
    consentScope: 'camera (AM — no location)',
    ua: (navigator.userAgent || '').slice(0, 220)
  }).catch(function () { });
}
/* Identity tag: STORE -> HH01_SUMIT_6115513 · others -> ADMIN_SHUBHENDU_6020922 */
function identityTag(role, code, name, store) {
  var first = String(name || '').trim().split(/\s+/)[0] || '';
  var head = (role === 'store') ? (store || '') : String(role || '').toUpperCase();
  return [head, first.toUpperCase(), String(code || '')].filter(Boolean).join('_');
}
function linkConsentIdentity(role, code, name, store) {
  _consentPendingLink = { role: role || '', code: String(code || ''), name: name || '', store: store || '', tag: identityTag(role, code, name, store) };
  flushIdentity();
}
function flushIdentity(tries) {
  tries = tries || 0;
  var p = _consentPendingLink; if (!p) return;
  var docId = lsGet(CDOC_KEY);
  if (!docId || !db || !db.collection) { if (tries < 20) setTimeout(function () { flushIdentity(tries + 1); }, 1500); return; }
  db.collection('consents').doc(docId).update({
    identity: p.tag, linkedRole: p.role, linkedCode: p.code, linkedName: p.name, linkedStore: p.store,
    platform: platformOf(), browser: browserOf(), appVersion: APP_VERSION, linkedAt: nowISO()
  }).then(function () { _consentPendingLink = null; }).catch(function () { });
}
/* Shown once, before anything else is usable */
function consentGate() {
  if ($('consentDevInfo')) $('consentDevInfo').innerHTML = '<b>' + esc(platformOf()) + '</b> · ' + esc(browserOf()) + '<br><span class="text2">Device ID:</span> <span class="mono">' + esc(deviceId()) + '</span> · <span class="text2">App</span> ' + APP_VERSION;
  if (!hasConsent()) { showOv('ovConsent'); return; }
  if (!hasPolicy()) { openPolicy(); return; }
  if (!lsGet(CDOC_KEY)) writeConsentRow();   // consent cached but audit row never landed — retry silently
}
