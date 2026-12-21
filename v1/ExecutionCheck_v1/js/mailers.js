/* Execution Check v1.0 — mailers */
'use strict';
/* ===== v39 — projected submission reads for the mail generator ===== */
var EMAIL_SUB_FIELDS = ['reviewStatus', 'mailedAt', 'subjectId', 'storeCode', 'storeName', 'subjectName', 'type', 'dataMode', 'reviewRemark', 'amEmail', 'amName', 'zfmEmail'];
function fsDecode(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsDecode);
  if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = fsDecode(f[k]); }); return o; }
  return null;
}
/* Firestore REST runQuery with a field projection — the browser SDK has no select(), REST does. */
function fsRunQuery(field, value, fields) {
  var u = firebase.auth().currentUser; if (!u) return Promise.reject(new Error('not signed in'));
  var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null, to = ctl ? setTimeout(function () { ctl.abort(); }, 40000) : null;
  return u.getIdToken().then(function (tok) {
    return fetch('https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(firebaseConfig.projectId) + '/databases/(default)/documents:runQuery', {
      method: 'POST', headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined,
      body: JSON.stringify({ structuredQuery: (function () { var sq = { from: [{ collectionId: 'submissions' }], select: { fields: fields.map(function (f) { return { fieldPath: f }; }) } }; if (field) sq.where = { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } }; return sq; })() })
    });
  }).then(function (r) {
    if (to) clearTimeout(to);
    if (!r.ok) return r.text().then(function (t) { throw new Error('REST ' + r.status + ' ' + String(t).slice(0, 140)); });
    return r.json();
  }).then(function (arr) {
    return (arr || []).filter(function (x) { return x.document; }).map(function (x) { var d = x.document, o = {}, f = d.fields || {}; Object.keys(f).forEach(function (k) { o[k] = fsDecode(f[k]); }); o._id = String(d.name || '').split('/').pop(); return o; });
  }).catch(function (e) { if (to) clearTimeout(to); throw e; });
}
function subsProjected(field, value) {
  return fsRunQuery(field, value, EMAIL_SUB_FIELDS).catch(function (e) {
    console.warn('[v39] projected read failed, scoped SDK fallback:', e && e.message);
    return db.collection('submissions').where(field, '==', value).get().then(function (qs) { var a = []; qs.forEach(function (d) { var o = d.data(); o._id = d.id; a.push(o); }); return a; });
  });
}
function fetchEmailSubs(ids, withRejected) {
  var jobs = ids.map(function (id) { return ['subjectId', id]; }); if (withRejected) jobs.push(['reviewStatus', 'rejected']);
  return new Promise(function (resolve, reject) {
    var out = {}, done = 0, i = 0, total = jobs.length, failed = false;
    if (!total) { resolve([]); return; }
    function next() {
      if (failed) return;
      if (i >= total) { if (done >= total) resolve(Object.keys(out).map(function (k) { return out[k]; })); return; }
      var j = jobs[i++];
      subsProjected(j[0], j[1]).then(function (arr) { arr.forEach(function (o) { out[o._id] = o; }); done++; loader(true, 'Reading submissions… ' + done + '/' + total); next(); })
        .catch(function (e) { failed = true; reject(e); });
    }
    for (var w = 0; w < Math.min(4, total); w++) next();
  });
}
function sendRejectMails() {
  var emailSubjId = ($('emailSubjectFilter') && $('emailSubjectFilter').value) || '';
  var emailSubjName = emailSubjId && $('emailSubjectFilter') ? ($('emailSubjectFilter').options[$('emailSubjectFilter').selectedIndex] || {}).text || '' : '';
  loader(true, 'Gathering rejected + pending…');
  var t0 = Date.now();
  Promise.all([
    emailSubjId
      ? db.collection('subjects').where(firebase.firestore.FieldPath.documentId(), '==', emailSubjId).get()
      : db.collection('subjects').where('active', '==', true).get(),
    db.collection('stores').get()
  ]).then(function (res0) {
    /* v39 — never download the whole submissions collection (photos inside every doc made this hang).
       Read only the fields the mail needs, per subject, plus all still-unmailed rejected ones. */
    var aS = [], stS = [];
    res0[0].forEach(function (d) { var o = d.data(); o.id = d.id; aS.push(o); });
    res0[1].forEach(function (d) { stS.push(d.data()); });
    return fetchEmailSubs(aS.map(function (x) { return x.id; }), !emailSubjId).then(function (arr) { return { subs: arr, activeSubs: aS, stores: stS }; });
  }).then(function (res) {
    console.log('[EmailMails] ' + res.subs.length + ' submission rows, ' + res.stores.length + ' stores in ' + (Date.now() - t0) + ' ms');
    var subs = res.subs, activeSubs = res.activeSubs, stores = res.stores;
    // if a subject filter is set, only keep submissions for that subject
    if (emailSubjId) subs = subs.filter(function (o) { return o.subjectId === emailSubjId; });
    var stMap = {}; stores.forEach(function (s) { if (s.code) stMap[s.code] = s; });
    var submitted = {}; subs.forEach(function (o) { if (o.reviewStatus !== 'rejected') submitted[o.subjectId + '__' + o.storeCode] = 1; });
    var byAM = {};
    function rec(am, amName, zfm) { if (!byAM[am]) byAM[am] = { amName: amName || localPart(am), zfm: zfm || '', rejected: [], pending: [], smSet: {} }; return byAM[am]; }
    var rejIds = [];
    subs.forEach(function (o) {
      if (o.reviewStatus !== 'rejected' || o.mailedAt) return;
      var st = stMap[o.storeCode] || {}, am = o.amEmail || st.amEmail || 'UNKNOWN';
      var r = rec(am, o.amName || st.amName, o.zfmEmail || st.zfmEmail); r.rejected.push(o);
      if (st.smEmail) r.smSet[st.smEmail] = 1; rejIds.push(o._id);
    });
    stores.forEach(function (s) {
      if (!s.code || !isStoreCode(s.code)) return;
      activeSubs.forEach(function (subj) {
        if (!subjInScope(subj, s.code)) return;
        if (submitted[subj.id + '__' + s.code]) return;
        var am = s.amEmail || 'UNKNOWN', r = rec(am, s.amName, s.zfmEmail);
        r.pending.push({ storeCode: s.code, storeName: s.name || '', subjectName: subj.name, type: subj.type, dataMode: subj.dataMode });
        if (s.smEmail) r.smSet[s.smEmail] = 1;
      });
    });
    loader(false);
    var ams = Object.keys(byAM).filter(function (a) { return byAM[a].rejected.length || byAM[a].pending.length; });
    if (!ams.length) { toast('Nothing to mail — no rejected or pending stores' + (emailSubjId ? ' for "' + emailSubjName + '"' : '')); return; }
    var now = new Date(), whenTxt = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    var mails = [], usedNames = {};
    ams.forEach(function (am) {
      var r = byAM[am];
      var subjNames = {}; r.rejected.concat(r.pending).forEach(function (o) { subjNames[o.subjectName] = 1; });
      var subjList = Object.keys(subjNames); var subjTxt = emailSubjName || (subjList.length <= 2 ? subjList.join(', ') : (subjList.slice(0, 2).join(', ') + ' +' + (subjList.length - 2) + ' more'));
      var to = Object.keys(r.smSet).join(',');
      var ccSet = {}; if (am && am !== 'UNKNOWN') ccSet[am] = 1;
      var inclZfm = !($('chkZfmCc') && !$('chkZfmCc').checked);
      if (inclZfm && r.zfm) ccSet[r.zfm] = 1;
      var cc = Object.keys(ccSet).join(',');
      var totalCount = r.rejected.length + r.pending.length;
      var amFirst = (r.amName || '').split(/\s+/)[0] || r.amName || 'AM';
      var subject = totalCount + ' Stores ' + (r.rejected.length && r.pending.length ? 'Pending/Rejected' : (r.rejected.length ? 'Rejected' : 'Pending')) + ' || ' + (emailSubjName || subjTxt) + ' - ' + amFirst;
      var base = 'ExecAction_' + (r.amName || 'AM').replace(/[^A-Za-z0-9]/g, '_'), fname = base + '.eml', k = 2;
      while (usedNames[fname.toLowerCase()]) { fname = base + '_' + k + '.eml'; k++; } usedNames[fname.toLowerCase()] = 1;
      mails.push({ fname: fname, content: buildEml(to, cc, subject, rejectHtml(r.amName, r.rejected, r.pending, whenTxt, emailSubjName)) });
    });
    var finishMark = function () { if (rejIds.length) { var batch = db.batch(); rejIds.forEach(function (id) { batch.update(db.collection('submissions').doc(id), { mailedAt: nowISO() }); }); batch.commit(); } };
    if (typeof JSZip !== 'undefined' && mails.length > 1) {
      loader(true, 'Zipping ' + mails.length + ' mail draft(s)…');
      var zip = new JSZip(); mails.forEach(function (m) { zip.file(m.fname, m.content); });
      zip.generateAsync({ type: 'blob' }).then(function (blob) {
        loader(false);
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ExecActionMails_' + (now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2)) + '.zip'; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
        finishMark(); toast('Zipped ' + mails.length + ' .eml draft(s) — extract & open each in Outlook');
      }).catch(function (e) { loader(false); toast('Zip failed: ' + e.message); });
    } else {
      mails.forEach(function (m, idx) { setTimeout(function () { var blob = new Blob([m.content], { type: 'message/rfc822' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = m.fname; document.body.appendChild(a); a.click(); document.body.removeChild(a); }, idx * 500); });
      finishMark(); toast('Downloaded ' + mails.length + ' mail draft(s) — open each .eml in Outlook');
    }
  }).catch(function (e) { loader(false); toast(e.message); });
}
var _storeMaster = [];
