/* Execution Check v1.0 — rings this phone even when the app is closed.
   The phone's push address (token) is saved once; a Cloud Function sends to it when an alert is created. */
'use strict';
var _pushTok = null;
function registerPush() {
  if (DEMO || !VAPID_KEY || !S.role || S.role === 'admin' || notifState() !== 'granted' || !firebase.messaging || !('serviceWorker' in navigator)) return;
  if (lsGet('ec_notif_off') === '1' || lsGet('ec_notif_consent') == null) return;   /* no agreement recorded, or turned off */
  var w = alWho(); if (!w) return;
  Promise.resolve(firebase.messaging.isSupported()).then(function (ok) {
    if (!ok) return; return navigator.serviceWorker.ready.then(function (reg) { return firebase.messaging().getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: reg }); }).then(function (t) {
      if (!t) return; _pushTok = t; return db.collection('pushtokens').doc(auth.currentUser.uid + '__' + deviceId()).set({ token: t, uid: auth.currentUser.uid, role: S.role, store: S.role === 'store' ? S.storeCode : '', am: w.am || '', who: w.id, at: nowISO(), platform: platformOf() });
    });
  }).catch(function (e) { console.warn('[push]', e && e.message); });
}
function dropPushToken() { if (!_pushTok || !auth.currentUser) return null; _pushTok = null; return db.collection('pushtokens').doc(auth.currentUser.uid + '__' + deviceId()).delete().catch(function () { }); }
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.open && S.role) openFromLink(e.data.open); });
