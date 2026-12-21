/* Execution Check v1.0 — sample data for ?demo=1. Nothing here talks to the internet or to the live portal:
   an in-memory copy of the database calls the app uses, invented stores and people, a drawn "camera". Reload = start again. */
'use strict';
(function () {
  var D = {}, subs = [], T0 = Date.now(), DEL = { __del: 1 }, N = 0;
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function col(n) { return D[n] = D[n] || {}; }
  function later(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 60 + Math.random() * 90); }); }
  function snapDoc(n, id) { var v = col(n)[id]; return { id: id, exists: v !== undefined, data: function () { return clone(v); }, ref: docRef(n, id) }; }
  function merge(a, b) { Object.keys(b).forEach(function (k) { var v = b[k]; if (v && v.__del) delete a[k]; else a[k] = clone(v); }); }
  function put(n, id, v, opt) {
    if (JSON.stringify(v).length > 1040000) throw new Error('Document is larger than 1 MB: ' + n);
    (function chk(o, p) { Object.keys(o).forEach(function (k) { if (o[k] === undefined) throw new Error('Unsupported field value: undefined (' + n + ' ' + p + k + ')'); if (o[k] && typeof o[k] === 'object') chk(o[k], p + k + '.'); }); })(v, '');
    if (opt && opt.merge && col(n)[id]) merge(col(n)[id], v); else { col(n)[id] = {}; merge(col(n)[id], v); }
    setTimeout(fire, 0);
  }
  function docRef(n, id) {
    return {
      id: id, _n: n, get: function () { return later().then(function () { return snapDoc(n, id); }); }, set: function (v, o) { return later().then(function () { put(n, id, v, o); }); },
      update: function (v) { return later().then(function () { if (!col(n)[id]) throw new Error('No document to update'); put(n, id, v, { merge: true }); }); }, delete: function () { return later().then(function () { delete col(n)[id]; setTimeout(fire, 0); }); }
    };
  }
  function query(n, f, lim, ord) {
    var run = function () {
      var ids = Object.keys(col(n)).filter(function (id) { return f.every(function (w) { var v = w[0] === '__id' ? id : col(n)[id][w[0]]; return w[1] === '==' ? v === w[2] : w[1] === '>=' ? v >= w[2] : false; }); });
      if (ord) ids.sort(function (a, b) { return String(col(n)[a][ord[0]]).localeCompare(String(col(n)[b][ord[0]])) * (ord[1] === 'desc' ? -1 : 1); });
      var docs = ids.slice(0, lim || 1e9).map(function (id) { return snapDoc(n, id); }); return { docs: docs, size: docs.length, empty: !docs.length, forEach: function (cb) { docs.forEach(cb); }, docChanges: function () { return docs.map(function (d) { return { type: 'added', doc: d }; }); } };
    };
    return {
      where: function (a, b, c) { return query(n, f.concat([[a, b, c]]), lim, ord); }, limit: function (k) { return query(n, f, k, ord); }, orderBy: function (a, b) { return query(n, f, lim, [a, b]); }, get: function () { return later().then(run); },
      onSnapshot: function (cb) { var s = { run: run, cb: cb }; subs.push(s); setTimeout(function () { cb(run()); }, 80); return function () { subs = subs.filter(function (x) { return x !== s; }); }; },
      doc: function (id) { return docRef(n, id || 'd' + (++N) + '_' + Date.now()); }, add: function (v) { var r = docRef(n, 'd' + (++N) + '_' + Date.now()); return r.set(v).then(function () { return r; }); }
    };
  }
  function fire() { subs.forEach(function (s) { s.cb(s.run()); }); }
  var dbo = { collection: function (n) { return query(n, []); }, settings: function () { }, batch: function () { var q = []; return { set: function (r, v, o) { q.push(function () { put(r._n, r.id, v, o); }); }, update: function (r, v) { q.push(function () { put(r._n, r.id, v, { merge: true }); }); }, delete: function (r) { q.push(function () { delete col(r._n)[r.id]; }); }, commit: function () { return later().then(function () { q.forEach(function (f) { f(); }); }); } }; } };

  /* ---------- sign-in and the server functions ---------- */
  var cb = null, cur = null, STAFF = { '100001': ['admin', 'Meera Joshi'], '200101': ['am', 'Arjun Rathi'], '200102': ['am', 'Sunita Pal'], '200103': ['am', 'Imran Sheikh'], '200104': ['am', 'Deepa Nair'], '300001': ['reviewer', 'Kavya Rao'], '400001': ['hosupport', 'Nitin Bose', 'Maintenance'] }, extra = {};
  function mk(claims) { return { uid: claims ? 'u' + claims.code : 'anon', isAnonymous: !claims, getIdToken: function () { return Promise.reject(new Error('demo')); }, getIdTokenResult: function () { return Promise.resolve({ claims: claims || {} }); } }; }
  function be(u) { cur = u; ao.currentUser = u; if (cb) cb(u); return { user: u }; }
  function err(c, m) { var e = new Error(m); e.code = c; return e; }
  var ao = {
    currentUser: null, onAuthStateChanged: function (f) { cb = f; setTimeout(function () { f(cur); }, 50); }, signInAnonymously: function () { return later().then(function () { return be(mk(null)); }); }, signOut: function () { return later().then(function () { be(null); }); },
    signInWithEmailAndPassword: function (e, p) { return later().then(function () { var c = e.split('@')[0], s = STAFF[c]; if (!s || p !== 'demo1234' && p !== extra[c]) throw err('auth/wrong-password', 'x'); return be(mk({ role: s[0], code: c, name: s[1], dept: s[2] || '' })); }); },
    signInWithCustomToken: function (t) { return later().then(function () { return be(mk(t)); }); }
  };
  function pin(c) { var n = 0; for (var i = 0; i < c.length; i++) n = n * 31 + c.charCodeAt(i); return String(100000 + n % 899999); }
  var F = {
    storeCheck: function (d) { var s = col('stores')[d.store]; if (!s) throw err('functions/not-found-store', 'Store code or PIN is not correct.'); if (!D.config.public.pinOff && d.pin !== '123456') throw err('functions/permission-denied', 'Store code or PIN is not correct.'); return { name: s.name, testMode: !!D.config.public.testMode }; },
    storeLogin: function (d) { cur = ao.currentUser = mk({ role: 'store', code: d.code, name: d.name, store: d.store, until: Date.now() + 14 * 3600000 }); return { ok: true }; }, changeOwnPassword: function (d) { extra[cur.uid.slice(1)] = d.password; return {}; },
    listStaff: function () { return { staff: Object.keys(STAFF).map(function (c, i) { return { code: c, role: STAFF[c][0], name: STAFF[c][1], dept: STAFF[c][2] || '', last: i % 5 ? new Date(T0 - i * 5e6).toISOString() : '', mustChange: i === 3, disabled: false }; }), pinCount: 40 }; },
    saveStaff: function (d) { var out = []; d.people.forEach(function (p) { if (!STAFF[p.code]) out.push({ code: p.code, name: p.name, password: 'Demo-' + pin(p.code) }); STAFF[p.code] = [p.role, p.name, p.dept]; }); return { created: out }; },
    resetStaffPassword: function (d) { return { password: 'Demo-' + pin(d.code) }; }, setStorePins: function (d) { return { pins: (d.stores || []).map(function (c) { return { store: c, name: (col('stores')[c] || {}).name, pin: pin(c) }; }) }; }
  };
  window.firebase = { initializeApp: function () { }, firestore: function () { return dbo; }, auth: function () { return ao; }, app: function () { return { functions: function () { return { httpsCallable: function (n) { return function (d) { return later().then(function () { if (!F[n]) throw err('functions/not-found', n); return { data: F[n](d) }; }); }; } }; } }; } };
  window.firebase.firestore.FieldValue = { delete: function () { return DEL; } }; window.firebase.firestore.FieldPath = { documentId: function () { return '__id'; } };

  /* ---------- pictures: a drawn shelf, also used as the camera ---------- */
  function shelf(w, h, kind, jx) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h, kind, jx || 0); return c;
  }
  function draw(g, w, h, kind, jx) {
    var pal = kind === 1 ? ['#2B4C9B', '#3F6FD1', '#7FA3EA', '#16264F'] : kind === 2 ? ['#C8102E', '#F2B632', '#1F8A5B', '#F4F1E8'] : ['#B5563C', '#E0A458', '#406E8E', '#F4EDE0'];
    g.fillStyle = kind === 1 ? '#EDE7DB' : '#E9EDF2'; g.fillRect(0, 0, w, h); g.fillStyle = '#C9B79C'; g.fillRect(0, h * .9, w, h * .1);
    for (var r = 0; r < 3; r++) { var y = h * (.2 + r * .25); g.fillStyle = '#8A6B47'; g.fillRect(w * .05 + jx, y + h * .15, w * .9, h * .022); for (var i = 0; i < 6; i++) { g.fillStyle = pal[(i + r) % 4]; g.fillRect(w * (.08 + i * .143) + jx, y, w * .115, h * .15); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(w * (.1 + i * .143) + jx, y + h * .04, w * .05, h * .025); } }
    g.fillStyle = pal[0]; g.fillRect(w * .05 + jx, h * .05, w * .9, h * .09); g.fillStyle = '#fff'; g.font = '700 ' + Math.round(h * .05) + 'px Arial'; g.textAlign = 'center'; g.fillText(['', 'JEANS 799', 'DIWALI OFFER', 'KIDS WEAR'][kind] || 'DISPLAY', w / 2 + jx, h * .11);
  }
  var img = function (k) { return shelf(480, 360, k).toDataURL('image/jpeg', .72); }, IM = [0, img(1), img(2), img(3)];
  var face = (function () { var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 160; g.fillStyle = '#E3E8F2'; g.fillRect(0, 0, 160, 160); g.fillStyle = '#6B7690'; g.beginPath(); g.arc(80, 62, 30, 0, 7); g.fill(); g.beginPath(); g.ellipse(80, 150, 52, 50, 0, 0, 7); g.fill(); return c.toDataURL('image/jpeg', .8); })();
  function fakeCam() { var c = shelf(960, 720, 1), g = c.getContext('2d'), t = 0; setInterval(function () { t++; draw(g, 960, 720, window.demoCam || 1, Math.sin(t / 9) * 5); }, 120); return c.captureStream(8); }
  try { Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: function () { return Promise.resolve(fakeCam()); } } }); } catch (e) { }
  try { Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: function (ok) { setTimeout(function () { ok({ coords: { latitude: 28.6139, longitude: 77.209, accuracy: 9 } }); }, 500); } } }); } catch (e) { }

  /* ---------- sample data ---------- */
  var ago = function (h) { return new Date(T0 - h * 3600000).toISOString(); }, AMS = [['200101', 'Arjun Rathi'], ['200102', 'Sunita Pal'], ['200103', 'Imran Sheikh'], ['200104', 'Deepa Nair']], ZM = [['Z1', 'Rohit Malhotra'], ['Z2', 'Farah Khan']], CT = ['Kanpur', 'Lucknow', 'Patna', 'Gaya', 'Ranchi', 'Bhopal', 'Indore', 'Jaipur', 'Kota', 'Agra'];
  for (var i = 1; i <= 40; i++) { var c = 'HH' + (i < 10 ? '0' : '') + i, a = AMS[Math.floor((i - 1) / 10)], z = ZM[i <= 20 ? 0 : 1]; col('stores')[c] = { code: c, name: CT[(i - 1) % 10] + ' ' + ['Main Road', 'City Mall', 'Station Road', 'Civil Lines'][Math.floor((i - 1) / 10)], city: CT[(i - 1) % 10], active: true, amCode: a[0], amName: a[1], amEmail: 'am' + a[0] + '@example.com', zfmCode: z[0], zfmName: z[1], zfmEmail: z[0].toLowerCase() + '@example.com', smEmail: c.toLowerCase() + '@example.com', lat: 28.6139, lng: 77.209 }; }
  D.config = { app: { departments: ['Maintenance', 'IT', 'Visual Merchandising', 'Marketing'], reviewers: { '300001': 'Kavya Rao' }, matchThreshold: 60, geoRadius: 300, testMode: false, hoDeptMails: {} }, public: { testMode: false, geoRadius: 300, matchThreshold: 60, pinOff: false, defaultTheme: 'mct' } };
  var due = new Date(); due.setHours(due.getHours() >= 19 ? 23 : 20, due.getHours() >= 19 ? 59 : 0, 0, 0);
  var Q = [
    { label: 'Is the cash counter clean and ready?', type: 'choice', options: ['Yes', 'No'], required: true, flagHo: false },
    { label: 'Is the billing machine working?', type: 'choice', options: ['Yes', 'No'], required: true, flagHo: true, hoWhen: ['No'], deptOn: true, dept: 'IT', hoDetail: true, mergeWith: [] },
    { label: 'Is this product on the counter shelf?', type: 'choice', options: ['Available', 'Not available', 'Coming today'], required: true, flagHo: false, refImg: 'ref1' },
    { label: 'Are all lights and ACs working?', type: 'choice', options: ['Yes', 'No'], required: true, flagHo: true, hoWhen: ['No'], deptOn: true, dept: 'Maintenance', hoDetail: true, mergeWith: [] },
    { label: 'Which offers are displayed today?', type: 'multi', options: ['Jeans 799', 'Kids combo', 'Festive wear', 'None'], required: false, flagHo: false, remarks: true },
    { label: 'How many staff are on the floor now?', type: 'number', options: [], min: 1, max: 60, required: true, flagHo: false },
    { label: 'Show the jeans display', type: 'dispcheck', options: [], required: true, flagHo: false, multi: false, shots: [], match: true, refImg: 'ref1', aiItems: [{ t: 'Price board visible', must: true }, { t: 'All shelves filled', must: false }, { t: 'Aisle clear', must: false }], aiPass: 75 }
  ];
  D.qrefimgs = { ref1: { data: IM[1], label: 'Jeans display' }, pic2: { data: IM[2], label: 'Broadcast' } };
  D.subjects = {
    s1: { name: 'Cash counter and jeans display check', type: 'data', dataMode: 'open', active: true, createdAt: ago(5), startAt: '', dueAt: due.toISOString(), scope: 'all', amValidation: true, refData: null, questions: Q },
    s2: { name: 'Diwali table execution', type: 'pic', active: true, createdAt: ago(28), startAt: '', dueAt: '', scope: 'all', amValidation: true, picCount: 2, guidelines: ['Lighting must be bright', 'No customers in the frame'], samples: [IM[2], IM[3]], views: [{ label: 'Front view', sample: IM[2], note: 'Offer board on top\nAll shelves filled' }, { label: 'Kids table', sample: IM[3], note: 'Price tags facing front' }], deptOn: false, dept: '' },
    s3: { name: 'Backpack stock count', type: 'data', dataMode: 'sysphy', active: true, createdAt: ago(50), startAt: '', dueAt: '', scope: 'select', storeList: Object.keys(D.stores).slice(0, 20), amValidation: false, descLabels: ['Article', 'Description'], hoData: {} }
  };
  Object.keys(D.stores).slice(0, 20).forEach(function (c, k) { D.subjects.s3.hoData[c] = [{ descs: ['9102001060', 'Black 48 cm backpack'], sys: 12 + k % 5 }, { descs: ['1250009985', '52 cm teal duffle bag'], sys: 8 }, { descs: ['1250009991', 'Kids school bag, red'], sys: 20 }]; });
  D.appusers = {}; Object.keys(D.stores).forEach(function (c, k) { for (var j = 0; j < k % 4; j++) { var dv = { al: (k + j) % 3 > 0, pf: ['Android', 'iPhone'][(k + j) % 5 ? 0 : 1], at: ago(k + j) }; if ((k + j) % 3 !== 2) dv.app = ago(k + 1); D.appusers[c + '_' + (510000 + k * 10 + j)] = { role: 'store', code: String(510000 + k * 10 + j), name: ['Ravi Kumar', 'Pooja Singh', 'Aman Verma', 'Neha Gupta', 'Salim Ansari'][(k + j) % 5], designation: ['SM', 'ASM', 'DM Apps'][j], dept: '', store: c, seen: ago(k * 2 + j), dev: { d1: dv } }; } });
  D.appusers.AM_200101 = { role: 'am', code: '200101', name: 'Arjun Rathi', store: '', seen: ago(2), dev: { d1: { al: true, app: ago(30), pf: 'Android', at: ago(2) } } }; D.appusers.AM_200102 = { role: 'am', code: '200102', name: 'Sunita Pal', store: '', seen: ago(9), dev: { d1: { al: false, pf: 'Android', at: ago(9) } } }; D.appusers.HO_400001 = { role: 'hosupport', code: '400001', name: 'Nitin Bose', dept: 'Maintenance', store: '', seen: ago(5), dev: { d1: { al: true, pf: 'Windows', at: ago(5) } } };
  D.submissions = {}; D.subfiles = {}; D.hosolutions = {};
  var NM = ['Ravi Kumar', 'Pooja Singh', 'Aman Verma', 'Neha Gupta', 'Salim Ansari', 'Kiran Das'];
  Object.keys(D.stores).forEach(function (c, k) {
    var s = D.stores[c], base = { storeCode: c, storeName: s.name, smEmail: s.smEmail, amEmail: s.amEmail, zfmEmail: s.zfmEmail, amName: s.amName, zfmName: s.zfmName, zfmCode: s.zfmCode, designation: ['SM', 'ASM'][k % 2], empcode: String(510000 + k), empName: NM[k % 6], selfie: face, gps: '28.61390,77.20900' };
    if (c !== 'HH02' && k % 4 !== 3) {
      var bill = k % 7 === 2 ? 'No' : 'Yes', ac = k % 5 === 1 ? 'No' : 'Yes', sc = 66 + k * 7 % 30, id = 's1__' + c;
      D.submissions[id] = Object.assign({}, base, { type: 'data', dataMode: 'open', subjectId: 's1', subjectName: Q ? D.subjects.s1.name : '', ts: ago(.3 + k * .11), answers: [
        { qIdx: 0, label: Q[0].label, type: 'choice', required: true, flagHo: false, value: k % 9 === 4 ? 'No' : 'Yes' }, Object.assign({ qIdx: 1, label: Q[1].label, type: 'choice', required: true, flagHo: true, deptOn: true, dept: 'IT', value: bill }, bill === 'No' ? { hoDetail: 'Machine 2 does not switch on' } : {}),
        { qIdx: 2, label: Q[2].label, type: 'choice', required: true, flagHo: false, value: ['Available', 'Available', 'Not available', 'Coming today'][k % 4] }, Object.assign({ qIdx: 3, label: Q[3].label, type: 'choice', required: true, flagHo: true, deptOn: true, dept: 'Maintenance', value: ac }, ac === 'No' ? { hoDetail: 'AC near trial room not cooling' } : {}),
        { qIdx: 4, label: Q[4].label, type: 'multi', required: false, flagHo: false, values: ['Jeans 799'], value: 'Jeans 799', remark: '' }, { qIdx: 5, label: Q[5].label, type: 'number', required: true, flagHo: false, value: String(6 + k % 9) }, { qIdx: 6, label: Q[6].label, type: 'dispcheck', required: true, flagHo: false, photos: 1, match: [{ score: sc, pass: true }], shotLabels: [''], value: '1 photo(s)' }] });
      D.subfiles[id] = { subjectId: 's1', storeCode: c, ts: ago(1), files: { q6: [IM[1]] } };
      if (k % 3 === 0) Object.assign(D.submissions[id], { amStatus: 'validated', amAction: 'ok', amValidatedBy: s.amCode, amValidatedAt: ago(.1) }); if (k === 12) Object.assign(D.submissions[id], { amStatus: 'redo', amAction: 'redo', amRemark: 'Photo is dark, please take it again' });
    }
    if (k % 3 !== 2) { var rs = c === 'HH02' ? 'rejected' : ['pending', 'approved', 'pending', 'approved'][k % 4]; D.submissions['s2__' + c] = Object.assign({}, base, { type: 'pic', subjectId: 's2', subjectName: D.subjects.s2.name, ts: ago(20 + k * .2), pic: IM[2], pics: [IM[2], IM[3]], viewMeta: [{ label: 'Front view', score: 81, flagged: false }, { label: 'Kids table', score: 74, flagged: false }], match: { score: 81, pass: true }, matches: [{ score: 81, pass: true }, { score: 74, pass: true }], flagged: false, flags: [false, false], reviewStatus: rs, reviewRemark: rs === 'rejected' ? 'Offer board is missing in the first photo' : '', reviewedBy: rs === 'pending' ? '' : '300001', reviewedAt: rs === 'pending' ? '' : ago(3), mailedAt: '' }); }
    if (k < 20 && k % 5 === 0) D.submissions['s3__' + c] = Object.assign({}, base, { type: 'data', dataMode: 'sysphy', subjectId: 's3', subjectName: D.subjects.s3.name, ts: ago(30), descLabels: ['Article', 'Description'], rows: D.subjects.s3.hoData[c].map(function (r, x) { var d = x === 1 ? 1 : 0, p = Number((d / r.sys * 100).toFixed(2)); return { desc: r.descs.join(' · '), descs: r.descs, sys: r.sys, phy: r.sys - d, diff: d, diffPct: p, shrinkPct: p }; }) });
  });
  D.alerts = {
    a1: { title: 'Diwali display goes live tomorrow', body: 'Please finish the table by 7 PM today. The picture shows the final look.', at: ago(2), expiresAt: ago(-60), by: 'Central Ops', byName: 'Meera Joshi', byCode: '100001', urgent: false, kind: 'message', img: 'pic2', subjectId: '', target: { mode: 'all', roles: ['store', 'am'], label: 'Everyone' } },
    a2: { title: 'New survey: Cash counter and jeans display check', body: 'Open the app and complete it today.', at: ago(5), expiresAt: ago(-50), by: 'Central Ops', byName: 'Meera Joshi', byCode: '100001', urgent: false, kind: 'survey', subjectId: 's1', target: { mode: 'all', roles: ['store'], label: 'All stores' } }
  };
  D.alertreads = {}; Object.keys(D.stores).forEach(function (c, k) { if (k % 3) D.alertreads['a1__' + c] = { alertId: 'a1', who: c, role: 'store', storeCode: c, name: NM[k % 6], at: ago(1) }; if (k % 2) D.alertreads['a2__' + c] = { alertId: 'a2', who: c, role: 'store', storeCode: c, name: NM[k % 6], at: ago(2) }; });
  D.consents = {}; for (i = 0; i < 8; i++) D.consents['c' + i] = { acceptedAt: ago(i * 7), role: 'store', empCode: String(510000 + i), empName: NM[i % 6], storeCode: 'HH0' + (i + 1), platform: 'Android', version: '1.0' };
  window.DEMO_DB = D;

  /* ---------- one-tap sign-in bar ---------- */
  document.addEventListener('DOMContentLoaded', bar); if (document.readyState !== 'loading') setTimeout(bar, 0);
  function bar() {
    if (document.getElementById('demoBar')) return; var b = document.createElement('div'); b.id = 'demoBar'; b.setAttribute('role', 'note');
    b.innerHTML = '<b>Demo</b>' + [['STORE', 'Store'], ['AM', 'AM'], ['HOSUPPORT', 'HO'], ['REVIEWER', 'Reviewer'], ['ADMIN', 'Admin']].map(function (r) { return '<button type="button" data-demo="' + r[0] + '">' + r[1] + '</button>'; }).join(''); document.body.insertBefore(b, document.body.firstChild);
    b.addEventListener('click', function (e) { var r = e.target.getAttribute && e.target.getAttribute('data-demo'); if (r) window.demoLogin(r); });
  }
  window.demoLogin = function (r) {
    var go = function () { pickRole(r); $('loginCode').value = { STORE: '512345', AM: '200101', HOSUPPORT: '400001', REVIEWER: '300001', ADMIN: '100001' }[r]; if (r === 'STORE') { $('loginStore').value = 'HH02'; $('loginPin').value = '123456'; $('loginName').value = 'Ravi Kumar'; } else $('loginPass').value = 'demo1234'; doContinue(); };
    if (S.role) { logout(); setTimeout(go, 900); } else go();
  };
})();
