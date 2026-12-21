/* Execution Check v1.0 — core */
'use strict';
/* === 3. UTILITIES === */
function $(id) { return document.getElementById(id); }
function on(id, evt, fn) { var el = $(id); if (el) el.addEventListener(evt, fn); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
// v42: only real picture data / web links may go into src/href (blocks script injection from saved records)
function numOr(v, d) { v = Number(v); return (v === v && isFinite(v)) ? v : d; } // keeps a real 0
function cfgThr() { return numOr(S.config && S.config.matchThreshold, 60); }
function safeSrc(u) { u = String(u == null ? '' : u); return /^(data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=\s]*$|https?:\/\/|blob:)/i.test(u) ? esc(u) : ''; }
var db = null, auth = null, camStream = null;
var S = { role: null, empcode: null, empName: null, designation: null, dept: null, storeCode: null, storeName: null, selfie: null, gps: null, coords: null, config: null, subjects: [], currentSubject: null, capturedPics: [], stores: {} };
function testMode() { return !!(S.config && S.config.testMode); }
function inScope(o) { return o.scope !== 'select' || (Array.isArray(o.storeList) && o.storeList.indexOf(S.storeCode) > -1); }
var SCREENS = ['scrLoading', 'scrSetup', 'scrLogin', 'scrStore', 'scrPicSubject', 'scrPicCap', 'scrDataSubject', 'scrDataForm', 'scrStoreLog', 'scrDone', 'scrReviewer', 'scrAdmin', 'scrAM', 'scrAMSubject', 'scrAMStores', 'scrAMReview', 'scrAMMsg', 'scrHO', 'scrInbox', 'scrMe'];
function showScreen(id) {
  stopCam();
  SCREENS.forEach(function (s) { var el = $(s); if (el) el.style.display = 'none'; });
  var t = $(id); if (t) t.style.display = (id === 'scrAdmin') ? 'flex' : (id === 'scrLogin' || id === 'scrSetup' || id === 'scrDone' || id === 'scrReviewer') ? 'flex' : 'flex';
  uiScreen(id);
  if (S.role && S.role !== 'admin' && id !== 'scrLogin' && id !== 'scrLoading') { try { startAlerts(); } catch (e) { } }   /* v42 */
  else if (_alWho) { try { stopAlerts(); } catch (e) { } }
}
var _tt = null;
function toast(msg, ms) { var t = $('toast'); t.textContent = msg; t.style.display = 'block'; if (_tt) clearTimeout(_tt); _tt = setTimeout(function () { t.style.display = 'none'; }, ms || 3400); }
function loader(onF, msg) { var l = $('loader'); if ($('ld-msg')) $('ld-msg').textContent = msg || 'Working…'; l.style.display = onF ? 'flex' : 'none'; }
function nowISO() { return new Date().toISOString(); }
function toDateStr(d) { var m = (d.getMonth() + 1), day = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day; }
var SESSION_KEY = DEMO ? 'demo_ec_sess' : 'ec_sess_v1';   /* own key: v42 and the demo share this web address */
function saveSession() {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify({ role: S.role, empcode: S.empcode, empName: S.empName, designation: S.designation, dept: S.dept, storeCode: S.storeCode, storeName: S.storeName, selfie: S.selfie, gps: S.gps, ts: Date.now() })); } catch (e) { }
}
function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) { } }
function dataURLbytes(d) { var i = d.indexOf(','); if (i < 0) return 0; return Math.round((d.length - i - 1) * 3 / 4); }
function paintLogos() { var l = document.querySelectorAll('.vmm-logo'); for (var i = 0; i < l.length; i++) l[i].src = 'icons/vmm-logo.png'; }

function isMobile() {
  var touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  var narrow = Math.min(screen.width, screen.height) < 820;
  var ua = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(navigator.userAgent);
  return (touch && narrow) || (ua && touch);
}
function haversine(la1, lo1, la2, lo2) { var R = 6371000, t = Math.PI / 180, dla = (la2 - la1) * t, dlo = (lo2 - lo1) * t, a = Math.sin(dla / 2) * Math.sin(dla / 2) + Math.cos(la1 * t) * Math.cos(la2 * t) * Math.sin(dlo / 2) * Math.sin(dlo / 2); return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))); }
function getGPS(cb) {
  if (!navigator.geolocation) { cb(null, 'GPS not available'); return; }
  navigator.geolocation.getCurrentPosition(
    function (p) { cb(p.coords.latitude.toFixed(6) + ',' + p.coords.longitude.toFixed(6), null, p.coords); },
    function (e) { cb(null, e.code === 1 ? 'Location permission denied — allow Location' : 'Unable to get GPS'); },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
}

/* === CAMERA (live only — no gallery upload) === */
function startCam(videoId, facing, onReady) {
  stopCam();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { onReady(false, 'Camera not available on this device'); return; }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
    .then(function (st) { camStream = st; var v = $(videoId); if (v) { v.srcObject = st; if (v.play) v.play(); } onReady(true); })
    .catch(function (e) { onReady(false, e && e.name === 'NotAllowedError' ? 'Camera permission denied — allow camera access' : 'Camera error'); });
}
function stopCam() { if (camStream) { try { camStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { } camStream = null; } }
function grabFrame(videoId, maxPx, targetKB, stamp) {
  var v = $(videoId), vw = v.videoWidth || 640, vh = v.videoHeight || 480;
  var scale = Math.min(1, maxPx / Math.max(vw, vh)), cw = Math.round(vw * scale), ch = Math.round(vh * scale);
  var c = document.createElement('canvas'); c.width = cw; c.height = ch;
  var x = c.getContext('2d'); x.drawImage(v, 0, 0, cw, ch);
  if (stamp) {
    var lines = [];
    if (S.gps) lines.push('GPS ' + S.gps);
    lines.push((S.empName || '') + (S.storeCode ? ' · ' + S.storeCode : ''));
    lines.push(new Date().toLocaleString());
    var fs = Math.max(11, Math.round(cw / 34));
    x.font = fs + 'px Roboto, Arial, sans-serif';
    var bh = (fs + 4) * lines.length + 8;
    x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, ch - bh, cw, bh);
    x.fillStyle = '#fff'; x.textBaseline = 'top';
    for (var i = 0; i < lines.length; i++) x.fillText(lines[i], 8, ch - bh + 4 + i * (fs + 4));
  }
  var q = 0.85, u = c.toDataURL('image/jpeg', q);
  while (dataURLbytes(u) / 1024 > targetKB && q > 0.2) { q -= 0.08; u = c.toDataURL('image/jpeg', q); }
  return u;
}
function blobToImg(blob, cb) { var u = URL.createObjectURL(blob); var im = new Image(); im.onload = function () { cb(im, u); }; im.onerror = function () { cb(null); }; im.src = u; }
function imgToDataURL(img, maxPx, targetKB) {
  var scale = Math.min(1, maxPx / Math.max(img.width, img.height)), cw = Math.round(img.width * scale), ch = Math.round(img.height * scale);
  var c = document.createElement('canvas'); c.width = cw; c.height = ch; c.getContext('2d').drawImage(img, 0, 0, cw, ch);
  var q = 0.85, u = c.toDataURL('image/jpeg', q);
  while (dataURLbytes(u) / 1024 > targetKB && q > 0.2) { q -= 0.08; u = c.toDataURL('image/jpeg', q); }
  return u;
}
