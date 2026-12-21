/* Execution Check v1.0 — hosupport */
'use strict';
/* === 8. REVIEWER === */
function enterReviewer() { try { linkConsentIdentity('reviewer', S.empcode, S.empName, ''); } catch (e) { } saveSession(); $('revWho').textContent = S.empName + ' · ' + S.empcode; showScreen('scrReviewer'); loadReviewQueue(); }


/* === v27 — HO SUPPORT (fast, store-centric) + dept master + mailer + AI key === */
var _hoIssues = [];
var _hoSolMap = {};
var _hoSubjCache = null;       // subject doc once loaded
var _hoStoreCache = null;      // code -> store master row
var _hoStoreCacheAt = 0;
var _admHoIssues = [];
var _admHoStoreMeta = {};      // storeCode -> {amName,zfmName,amCode,zfmCode}
var NEG_EXACT = { 'n':1,'no':1,'no.':1,'nil':1,'none':1,'false':1,'fail':1,'failed':1,'not working':1,'notworking':1,'not ok':1,'not okay':1,'nw':1,'negative':1,'absent':1,'missing':1,'broken':1,'inactive':1,'down':1,'unavailable':1,'closed':1,'does not work':1,"doesn't work":1,'dont work':1,"don't work":1 };
/* Choice NA / Not available / Not Applicable are NOT negative (not issues) */
var NEG_EXCLUDE = { 'n/a':1,'na':1,'n.a':1,'n.a.':1,'not available':1,'notavailable':1,'not applicable':1,'notapplicable':1,'n a':1 };
/* Text answers that mean “nothing wrong” (not an HO issue when Flag to HO is on a text Q) */
var HO_TEXT_EMPTY = { 'n':1,'no':1,'no.':1,'nil':1,'none':1,'n/a':1,'na':1,'n.a':1,'n.a.':1,'n a':1,'not available':1,'notavailable':1,'not applicable':1,'notapplicable':1,'ok':1,'okay':1,'nil issues':1,'no issues':1,'no issue':1 };

function normDept(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function isNegativeAnswer(val) {
  var s = String(val == null ? '' : val).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return false;
  if (NEG_EXCLUDE[s]) return false;
  if (/^not\s+available\b/.test(s)) return false;
  if (/^not\s+applicable\b/.test(s)) return false;
  if (NEG_EXACT[s]) return true;
  if (/^no[\s,.\-\/]/.test(s)) return true;
  if (/^not[\s\-]/.test(s)) return true;
  if (/not\s+working/.test(s)) return true;
  return false;
}
/* Flag to HO:
   - Explicit q.flagHo / a.flagHo wins
   - Smart legacy default (no flagHo field yet):
       choice/dropdown/multi + Department → ON (No = issue)
       text/para/number/… + Department → OFF (follow-up detail only, not a 2nd issue)
*/
function qIsTextish(ty) {
  return ty === 'text' || ty === 'para' || ty === 'number' || ty === 'email' || ty === 'phone' || ty === 'date' || ty === 'time';
}
function qFlagHoDefault(q) {
  if (!q || !q.deptOn) return false;
  if (qIsTextish(q.type)) return false;
  return true;
}
function qFlagHo(q, a) {
  if (a && a.flagHo != null) return !!a.flagHo;
  if (q && Object.prototype.hasOwnProperty.call(q, 'flagHo')) return !!q.flagHo;
  if (qFlagHoDefault(q)) return true;
  if (a && (a.deptOn || (q && q.deptOn))) {
    var ty = (q && q.type) || a.type || '';
    if (qIsTextish(ty)) return false;
    return !!(a.deptOn || (q && q.deptOn));
  }
  return false;
}
function ensureQuestionFlagDefaults(qs) {
  return (qs || []).map(function (q) {
    var n = Object.assign({}, q);
    if (!Object.prototype.hasOwnProperty.call(n, 'flagHo')) n.flagHo = qFlagHoDefault(n);
    return n;
  });
}
function isHoTextIssue(val) {
  var s = String(val == null ? '' : val).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return false;
  if (HO_TEXT_EMPTY[s]) return false;
  if (/^not\s+available\b/.test(s) || /^not\s+applicable\b/.test(s)) return false;
  return true;
}
/* Number HO smart filter by question wording:
   - “how many NOT working / NW / broken…” → issue only if answer > 0 (0 = OK)
   - “how many working / OK…” → issue only if answer is 0
   - default for Flagged number Qs → same as problem-count (0 / blank = not an issue)
*/
function hoLabelText(q) { return String((q && q.label) || '').toLowerCase().replace(/\s+/g, ' '); }
function isHoWorkingCountLabel(label) {
  var s = String(label || '').toLowerCase();
  if (/not\s*working|\bnw\b|broken|missing|down|inactive|faulty|defective|open\s+issue/.test(s)) return false;
  if (/how\s+many.{0,40}\b(working|functional|active|available|ok)\b/.test(s)) return true;
  if (/\b(are|is)\s+working\b/.test(s) && /how\s+many/.test(s)) return true;
  return false;
}
function isHoNumberIssue(q, val) {
  var s = String(val == null ? '' : val).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return false;
  if (HO_TEXT_EMPTY[s] || NEG_EXCLUDE[s]) return false;
  if (/^not\s+available\b/.test(s) || /^not\s+applicable\b/.test(s)) return false;
  var n = Number(String(val).trim());
  if (isNaN(n)) return isHoTextIssue(val);
  var label = hoLabelText(q);
  if (isHoWorkingCountLabel(label)) return n <= 0;
  /* problem-count labels + default for any Flagged number Q */
  return n > 0;
}
function isHoIssueAnswer(q, val) {
  if (q && q.hoWhen && q.hoWhen.length) return hoTriggered(q, val);   /* v42 — admin chose the trigger answers */
  var ty = (q && q.type) || '';
  if (ty === 'dispcheck') return false;
  if (ty === 'number') return isHoNumberIssue(q, val);
  if (ty === 'pendlines') return String(val == null ? '' : val).trim().toLowerCase() === 'yes';   /* v40 — pending gifts */
  if (ty === 'artlines') return (Number(val) || 0) > 0;   /* v36 — any alternate article qty */
  if (ty === 'fileproof') return !String(val == null ? '' : val).trim();   /* missing proof */
  if (ty === 'text' || ty === 'para' || ty === 'email' || ty === 'phone') {
    /* If a text answer is purely numeric (e.g. “0” on Mosambee NW), apply number smart filter */
    var raw = String(val == null ? '' : val).trim();
    if (raw !== '' && !isNaN(Number(raw)) && /^-?\d+(\.\d+)?$/.test(raw)) return isHoNumberIssue(q, val);
    return isHoTextIssue(val);
  }
  return isNegativeAnswer(val);
}
function ansMapFromSub(o) {
  var map = {};
  (o.answers || []).forEach(function (a, ai) {
    var qi = (a.qIdx != null ? a.qIdx : ai);
    map[qi] = a;
  });
  return map;
}
function visiblePathForSub(qs, ansMap) {
  return computeVisiblePath(qs, function (i) {
    var a = ansMap[i];
    return a ? (a.value != null ? a.value : '') : '';
  });
}
function collectHoFollowUps(qs, ansMap, path, flagIdx, mergeSkip) {
  var details = [], pos = path.indexOf(flagIdx);
  if (pos < 0) return details;
  for (var i = pos + 1; i < path.length; i++) {
    var qi = path[i], q = qs[qi] || {}, a = ansMap[qi];
    /* v30: a question claimed by someone's manual Merge-with list is already
       captured there — skip past it here (don't stop, don't duplicate it),
       so genuine narrative sitting after it still gets picked up. Any OTHER
       flagged question still ends the run, same as always. */
    if (mergeSkip && mergeSkip[qi]) continue;
    if (qFlagHo(q, a)) break;
    if (!a || q.type === 'dispcheck') continue;
    var v = String(a.value == null ? '' : a.value).trim();
    var r = String(a.remark || '').trim();
    if (!v && !r) continue;
    details.push({ qIdx: qi, qLabel: a.label || q.label || ('Q' + (qi + 1)), answer: a.value || '', remark: a.remark || '' });
  }
  return details;
}
function formatHoFollowUps(details) {
  if (!details || !details.length) return '';
  return details.map(function (d) {
    return d.qLabel + ': ' + (d.answer || '—') + (d.remark ? ' (' + d.remark + ')' : '');
  }).join(' · ');
}
/* Store master DDR has “ZFM Code” (often the ZFM name/id). Prefer that over submission snapshot. */
function storeFromCache(stores, code) {
  if (!stores) return {};
  if (stores[code]) return stores[code];
  var c = String(code == null ? '' : code).trim();
  if (!c) return {};
  if (stores[c]) return stores[c];
  var low = c.toLowerCase(), k;
  for (k in stores) {
    if (Object.prototype.hasOwnProperty.call(stores, k) && String(k).trim().toLowerCase() === low) return stores[k];
  }
  return {};
}
function storeZfmCode(st) {
  return String((st && (st.zfmCode || st.zfmName)) || '').trim();
}
function storeZfmDisplay(st, fallback) {
  var name = String((st && st.zfmName) || '').trim();
  var code = String((st && st.zfmCode) || '').trim();
  if (name) return name;
  if (code) return code;
  return String(fallback == null ? '' : fallback).trim();
}
function hoZfmMatches(x, selected) {
  if (!selected) return true;
  var sel = String(selected).trim().toLowerCase();
  if (!sel) return true;
  var name = String((x && x.zfmName) || '').trim().toLowerCase();
  var code = String((x && x.zfmCode) || '').trim().toLowerCase();
  return (name && name === sel) || (code && code === sel);
}
function buildHoIssueFromAnswer(subj, o, stores, solMap, qIdx, q, a, details, subDocId) {
  var sid = subj.id || o.subjectId;
  var dept = a.dept || q.dept || '';
  var id = hoSolId(sid, o.storeCode, qIdx);
  var sol = (solMap && solMap[id]) || null;
  var origDept = dept;
  if (sol && sol.deptOverride) dept = sol.deptOverride;   /* v33 — transferred issue */
  var status = !sol ? 'not_initiated' : (sol.status === 'done' ? 'done' : (sol.status === 'not_initiated' ? 'not_initiated' : 'wip'));
  var st = storeFromCache(stores, o.storeCode);
  var zCode = storeZfmCode(st);
  var zDisp = storeZfmDisplay(st, o.zfmName || '');
  return {
    id: id, subId: subDocId || o.id || '',
    subjectId: sid, subjectName: o.subjectName || subj.name || '',
    storeCode: o.storeCode, storeName: o.storeName || st.name || '',
    amName: st.amName || o.amName || '', amCode: st.amCode || o.amCode || '',
    zfmName: zDisp, zfmCode: zCode || zDisp,
    qIdx: qIdx, qLabel: a.label || q.label || ('Q' + (qIdx + 1)),
    answer: a.value, remark: a.remark || '', dept: dept, status: status, sol: sol,
    origDept: origDept, moved: normDept(dept) !== normDept(origDept),
    followUps: details || [], detailText: formatHoFollowUps(details || []),
    subTs: o.ts || ''
  };
}
  function extractHOIssuesFromSub(subj, o, stores, solMap, deptFilter, subDocId) {
  var qs = subj.questions || [], issues = [];
  var ansMap = ansMapFromSub(o);
  var path = visiblePathForSub(qs, ansMap);
  /* v30: manual Merge-with picker replaces the v29 auto type-based merge.
     A question named in ANY question's mergeWith list is "consumed" — it can
     never start its own issue row; its answer only ever shows as a column
     under the question that claimed it. */
  var consumed = {};
  qs.forEach(function (qq) { (qq.mergeWith || []).forEach(function (mi) { consumed[mi] = true; }); });
  var i = 0;
  while (i < path.length) {
    var qIdx = path[i], q = qs[qIdx] || {}, a = ansMap[qIdx];
    if (consumed[qIdx]) { i++; continue; }
    if (!a || !qFlagHo(q, a)) { i++; continue; }
    var deptOn = !!(a.deptOn || q.deptOn);
    var dept = a.dept || q.dept || '';
    if (!deptOn || !dept) { i++; continue; }
    if (isHoIssueAnswer(q, a.value)) {
      var mergeCols = (q.mergeWith || []).map(function (mi) {
        var mq = qs[mi] || {}, ma = ansMap[mi] || {};
        return { qIdx: mi, qLabel: ma.label || mq.label || ('Q' + (mi + 1)), answer: ma.value || '', remark: ma.remark || '' };
      });
      var residual = collectHoFollowUps(qs, ansMap, path, qIdx, consumed);
      var details = mergeCols.concat(residual);
      var own = [];   /* what the store typed for this very answer: always shown to HO */
      if (a.hoDetail) own.push({ qIdx: qIdx, qLabel: 'Details', answer: a.hoDetail, remark: '' });
      if (q.type === 'pendlines' && a.lines && a.lines.length) own.push({ qIdx: qIdx, qLabel: 'Pending bills (' + a.lines.length + ')', answer: pendSummary(a.lines), remark: '' });
      details = own.concat(details);
      var iss = buildHoIssueFromAnswer(subj, o, stores, solMap, qIdx, q, a, details, subDocId);
      iss.mergeCols = mergeCols;
      iss.residualFollowUps = residual;
      iss.own = own;
      iss.residualText = formatHoFollowUps(own.concat(residual));
      if (!deptFilter || normDept(iss.dept) === normDept(deptFilter)) issues.push(iss);
    }
    i++;
  }
  /* v36 — tracker quantity mismatch → one HO issue per group (dept = group's dept) */
  if (o.grpChk) {
    var tcfg = trkCfg(subj);
    tcfg.order.forEach(function (gk, gi) {
      var gc = o.grpChk[gk], gq = tcfg.groups[gk]; if (!gc || !gc.diff || !gq.dept) return;
      var lbl = (gc.name || gq.name) + ' — total vs eligible';
      var gIss = buildHoIssueFromAnswer(subj, o, stores, solMap, 1000 + gi, { label: lbl, dept: gq.dept, deptOn: true }, { label: lbl, value: gc.qty + ' / ' + gc.elig + ' (' + (gc.diff < 0 ? 'short ' + (-gc.diff) : 'excess ' + gc.diff) + ')', remark: gc.reason || '', dept: gq.dept }, [], subDocId);
      gIss.mergeCols = []; gIss.residualFollowUps = []; gIss.residualText = '';
      if (!deptFilter || normDept(gIss.dept) === normDept(deptFilter)) issues.push(gIss);
    });
  }
  return issues;
}
function hoSolId(subjectId, storeCode, qIdx) { return String(subjectId || '') + '__' + String(storeCode || '') + '__q' + String(qIdx); }
function deptList() {
  var d = (S.config && S.config.departments) || [];
  if (!Array.isArray(d)) d = [];
  return d.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
}
function fillDeptSelect(sel, selected, withAll) {
  if (!sel) return;
  var cur = selected != null ? selected : sel.value;
  var opts = withAll ? '<option value="">' + (withAll === true ? 'All departments' : withAll) + '</option>' : '<option value="">— Select department —</option>';
  deptList().forEach(function (n) {
    opts += '<option value="' + esc(n) + '"' + (normDept(n) === normDept(cur) ? ' selected' : '') + '>' + esc(n) + '</option>';
  });
  sel.innerHTML = opts;
  if (cur && !withAll) sel.value = cur;
}
function fillAllDeptSelects() {
  fillDeptSelect($('loginDept'), ($('loginDept') && $('loginDept').value) || '', false);
  fillDeptSelect($('qDept'), ($('qDept') && $('qDept').value) || '', false);
  fillDeptSelect($('picDept'), ($('picDept') && $('picDept').value) || '', false);
  fillDeptSelect($('admHoDept'), ($('admHoDept') && $('admHoDept').value) || '', true);
}
function ensureConfigExtras() {
  if (!S.config) S.config = {};
  if (!Array.isArray(S.config.departments)) S.config.departments = [];
  if (!S.config.hoDeptMails || typeof S.config.hoDeptMails !== 'object') S.config.hoDeptMails = {};
  if (S.config.aiApiKey == null) S.config.aiApiKey = '';
  if (!S.config.aiProvider) S.config.aiProvider = 'openai';
}

/* --- Admin Departments page --- */
function renderDepartments() {
  ensureConfigExtras();
  var box = $('deptListAdmin'); if (!box) return;
  var list = deptList();
  if (!list.length) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No departments yet — add one above</div></div>'; return; }
  box.innerHTML = '';
  list.forEach(function (n) {
    var row = document.createElement('div'); row.className = 'lrow';
    row.innerHTML = '<div class="linfo"><div class="lname">' + esc(n) + '</div></div><div class="lactions"><button class="btn btn-xs btn-red" data-d="' + esc(n) + '">Remove</button></div>';
    box.appendChild(row);
  });
  box.querySelectorAll('button[data-d]').forEach(function (b) {
    b.addEventListener('click', function () {
      var name = this.getAttribute('data-d');
      S.config.departments = deptList().filter(function (x) { return normDept(x) !== normDept(name); });
      saveConfig(function () { renderDepartments(); fillAllDeptSelects(); paintHoDeptMailList(); toast('Removed'); });
    });
  });
}
function addDepartment() {
  ensureConfigExtras();
  var n = ($('newDeptName') && $('newDeptName').value || '').trim();
  if (!n) { toast('Enter department name'); return; }
  if (deptList().some(function (x) { return normDept(x) === normDept(n); })) { toast('Already in list'); return; }
  S.config.departments = deptList().concat([n]);
  saveConfig(function () { if ($('newDeptName')) $('newDeptName').value = ''; renderDepartments(); fillAllDeptSelects(); paintHoDeptMailList(); toast('Department added'); });
}

/* --- Store master cache (speeds HO + admin filters) --- */
var _subjActiveCache = null, _subjActiveCacheAt = 0;
var _dashSubsLight = null, _dashSubsLightAt = 0;
var _subsLightBySubj = {};
var SUB_LIGHT_FIELDS = ['storeCode', 'storeName', 'type', 'reviewStatus', 'reviewRemark', 'subjectId', 'subjectName', 'ts', 'amStatus', 'amAction', 'amRemark', 'amValidatedBy', 'amName', 'amEmail', 'amCode', 'zfmName', 'zfmCode', 'zfmEmail', 'empName', 'empcode', 'designation', 'flagged', 'match', 'dataMode', 'mailedAt'];
function loadActiveSubjectMap(cb, force) {
  if (!force && _subjActiveCache && (Date.now() - _subjActiveCacheAt) < 10 * 60 * 1000) { cb(_subjActiveCache); return; }
  db.collection('subjects').where('active', '==', true).get().then(function (qs) {
    var map = {}; qs.forEach(function (d) { var o = d.data(); o.id = d.id; map[d.id] = o; });
    _subjActiveCache = map; _subjActiveCacheAt = Date.now();
    cb(map);
  }).catch(function () { cb(_subjActiveCache || {}); });
}
function invalidateSubjectCaches() {
  _subjActiveCache = null; _subjActiveCacheAt = 0; _adminSubjects = [];
  _subsLightBySubj = {}; _dashSubsLight = null; _dashSubsLightAt = 0;
}
/** Latest active subject by createdAt (fallback: name). Prefer data questionnaires. */
function latestActiveSubject(subjMap, preferData) {
  var arr = Object.keys(subjMap || {}).map(function (id) { return subjMap[id]; })
    .filter(function (s) { return s && s.active !== false; });
  if (preferData) {
    var dataOnly = arr.filter(function (s) { return s.type === 'data' && s.dataMode !== 'sysphy'; });
    if (dataOnly.length) arr = dataOnly;
  }
  arr.sort(function (a, b) {
    return String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.name || '').localeCompare(String(a.name || ''));
  });
  return arr[0] || null;
}
function loadStoreCache(cb) {
  if (_hoStoreCache && (Date.now() - _hoStoreCacheAt) < 15 * 60 * 1000) { cb(_hoStoreCache); return; }
  db.collection('stores').get().then(function (qs) {
    var map = {};
    qs.forEach(function (d) { var o = d.data(); o.code = o.code || d.id; map[o.code] = o; });
    _hoStoreCache = map; _hoStoreCacheAt = Date.now();
    cb(map);
  }).catch(function () { cb(_hoStoreCache || {}); });
}
function loadSubsLight(cb, force, subjectId) {
  if (!force && subjectId && _subsLightBySubj[subjectId] && (Date.now() - _subsLightBySubj[subjectId].at) < 3 * 60 * 1000) {
    cb(_subsLightBySubj[subjectId].arr); return;
  }
  if (!force && !subjectId && _dashSubsLight && (Date.now() - _dashSubsLightAt) < 3 * 60 * 1000) { cb(_dashSubsLight); return; }
  var base = db.collection('submissions');
  if (subjectId) base = base.where('subjectId', '==', subjectId);
  var t0 = Date.now();
  /* v39 — server-side field projection via REST (Web SDK has no select()); photos are never downloaded */
  fsRunQuery(subjectId ? 'subjectId' : null, subjectId || null, SUB_LIGHT_FIELDS).catch(function (e) {
    console.warn('[SubsLight] REST projection failed, SDK fallback:', e && e.message);
    return base.get().then(function (qs) { var a = []; qs.forEach(function (d) { var o = d.data(); o._id = d.id; a.push(o); }); return a; });
  }).then(function (arr) {
    console.log('[SubsLight]', arr.length, 'docs in', Date.now() - t0, 'ms', subjectId ? ('subj ' + subjectId) : 'all');
    if (subjectId) _subsLightBySubj[subjectId] = { arr: arr, at: Date.now() };
    else { _dashSubsLight = arr; _dashSubsLightAt = Date.now(); }
    cb(arr);
  }).catch(function (e) {
    console.warn('[SubsLight] select/query failed, scoped fallback', e && e.message);
    /* Never pull the entire unfiltered collection (photos make it hang). Prefer subject scope. */
    var fb = subjectId
      ? db.collection('submissions').where('subjectId', '==', subjectId)
      : null;
    if (!fb) {
      /* Keep previous cache visible rather than wiping the UI */
      if (_dashSubsLight && _dashSubsLight.length) { cb(_dashSubsLight); return; }
      cb([]);
      return;
    }
    fb.get().then(function (qs) {
      var arr = []; qs.forEach(function (d) { var o = d.data(); o._id = d.id; arr.push(o); });
      _subsLightBySubj[subjectId] = { arr: arr, at: Date.now() };
      cb(arr);
    }).catch(function (e2) {
      var cached = subjectId && _subsLightBySubj[subjectId] ? _subsLightBySubj[subjectId].arr : (_dashSubsLight || []);
      if (cached.length) { cb(cached); return; }
      toast(e2.message || e.message); cb([]);
    });
  });
}
function toggleCollSection(togId, bodyId, chevId, hintId) {
  var body = $(bodyId), chev = $(chevId), tog = $(togId), hint = $(hintId);
  if (!body) return;
  var open = body.classList.toggle('open');
  if (chev) chev.textContent = open ? '▾' : '▸';
  if (hint) hint.textContent = open ? 'click to hide' : 'click to expand';
  if (tog) tog.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function wireCollToggle(togId, bodyId, chevId, hintId) {
  var handler = function (e) {
    if (e && e.target && e.target.closest && e.target.closest('button,a,input,select,textarea,.card-actions')) return;
    toggleCollSection(togId, bodyId, chevId, hintId);
  };
  on(togId, 'click', handler);
  on(togId, 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler(e); } });
}

function enterHOSupport() {
  try { linkConsentIdentity('hosupport', S.empcode, S.empName, ''); } catch (e) { }
  saveSession();
  if ($('hoWho')) $('hoWho').textContent = (S.empName || '') + ' · ' + (S.empcode || '') + ' · ' + (S.dept || '');
  showScreen('scrHO');
  populateHOSubjects();
}
function populateHOSubjects() {
  var sel = $('hoSubject'); if (!sel) return;
  var keep = sel.value;
  sel.innerHTML = '<option value="">— Select survey —</option>';
  // Fast path: only active data subjects (no full collection scan of inactive)
  db.collection('subjects').where('active', '==', true).get().then(function (qs) {
    var arr = [];
    qs.forEach(function (d) {
      var o = d.data(); o.id = d.id;
      if (o.type !== 'data' || o.dataMode === 'sysphy') return;
      var has = (o.questions || []).some(function (q) {
        return q && q.deptOn && q.dept && qFlagHo(q);
      });
      if (has) arr.push(o);
    });
    arr.sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    arr.forEach(function (o) {
      var opt = document.createElement('option'); opt.value = o.id; opt.textContent = o.name || o.id;
      sel.appendChild(opt);
    });
    if (keep) sel.value = keep;
    if (!sel.value && arr[0]) sel.value = arr[0].id;   /* newest survey opens by itself */
    if (sel.value) loadHOIssues();
    if (!arr.length) toast('No active questionnaires tagged to dept “' + S.dept + '”');
  }).catch(function (e) { toast(e.message); });
}

function loadHOIssues() {
  _hoQFilter = '';
  var sid = $('hoSubject') ? $('hoSubject').value : '';
  if (!sid) {
    _hoIssues = []; _hoSubjCache = null;
    paintHOKpis({ total: 0, done: 0, wip: 0, ni: 0 });
    if ($('hoIssueList')) $('hoIssueList').innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Select a questionnaire to load issues</div></div>';
    return;
  }
  loader(true, 'Loading…');
  var t0 = Date.now();
  // Parallel: subject + submissions for subject + solutions for subject + store cache
  var pSubj = db.collection('subjects').doc(sid).get();
  var pSubs = db.collection('submissions').where('subjectId', '==', sid).get();
  var pSol = db.collection('hosolutions').where('subjectId', '==', sid).get().catch(function () { return null; });
  var pStores = new Promise(function (res) { loadStoreCache(res); });
  Promise.all([pSubj, pSubs, pSol, pStores]).then(function (res) {
    loader(false);
    if (!res[0].exists) { toast('Survey not found'); return; }
    var subj = res[0].data(); subj.id = sid; _hoSubjCache = subj;
    _hoSolMap = {};
    if (res[2] && res[2].forEach) {
      res[2].forEach(function (d) { _hoSolMap[d.id] = d.data(); });
    } else {
      // fallback: no index — skip full scan for speed; solutions stay empty until indexed
    }
    buildHOIssuesFromSnap(subj, res[1]);
    console.log('[HO] loaded in', Date.now() - t0, 'ms · issues', _hoIssues.length);
  }).catch(function (e) { loader(false); toast(e.message); });
}
function buildHOIssuesFromSnap(subj, qsSnap) {
  var issues = [], sid = subj.id;
  var stores = _hoStoreCache || {};
  qsSnap.forEach(function (d) {
    var o = d.data(); if (o.reviewStatus === 'rejected') return;
    o.id = d.id;
    extractHOIssuesFromSub(subj, o, stores, _hoSolMap, S.dept, d.id).forEach(function (iss) { issues.push(iss); });
  });
  issues.sort(function (a, b) { return (a.storeCode || '').localeCompare(b.storeCode || '') || (a.qIdx - b.qIdx); });
  _hoIssues = issues;
  fillHoAmFilter();
  paintHOIssueList();
}
function paintHOKpis(c) {
  if ($('hoKpiTotal')) $('hoKpiTotal').textContent = c.total;
  if ($('hoKpiDone')) $('hoKpiDone').textContent = c.done;
  if ($('hoKpiWip')) $('hoKpiWip').textContent = c.wip;
  if ($('hoKpiNI')) $('hoKpiNI').textContent = c.ni;
}
function fillHoAmFilter() {
  var sel = $('hoAmFilter'); if (!sel) return;
  var cur = sel.value;
  var aset = {};
  _hoIssues.forEach(function (x) { if (x.amName) aset[x.amName] = 1; });
  sel.innerHTML = '<option value="">All AM</option>';
  Object.keys(aset).sort().forEach(function (n) {
    var o = document.createElement('option'); o.value = n; o.textContent = n;
    if (n === cur) o.selected = true;
    sel.appendChild(o);
  });
}
function hoFilteredIssues() {
  var stf = ($('hoStatusFilter') && $('hoStatusFilter').value) || 'all';
  var am = (($('hoAmFilter') && $('hoAmFilter').value) || '');
  var q = (($('hoStoreSearch') && $('hoStoreSearch').value) || '').toLowerCase().trim();
  return _hoIssues.filter(function (x) {
    if (stf !== 'all' && x.status !== stf) return false;
    if (_hoQFilter && String(x.qIdx) !== _hoQFilter) return false;
    if (am && (x.amName || '') !== am) return false;
    if (q && ((x.storeCode || '') + ' ' + (x.storeName || '')).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}
/* ===== v33 — HO summary panel, short labels, dept options ===== */
var _hoQFilter = '';
function hoShortLabel(s) {
  var t = String(s || '')
    .replace(/^\s*how\s+many\s+/i, '')
    .replace(/\b(machines?|devices?|units?)\s+(are|is)\s+/i, '')
    .replace(/\bnot\s+working\b/i, 'NW')
    .replace(/\bat\s+(your|the)\s+store\b/i, '')
    .replace(/[?.:]+\s*$/, '').replace(/\s+/g, ' ').trim();
  return t.length > 34 ? t.slice(0, 33) + '…' : t;
}
function hoQFilterLabel() {
  for (var i = 0; i < _hoIssues.length; i++) if (String(_hoIssues[i].qIdx) === _hoQFilter) return hoShortLabel(_hoIssues[i].qLabel);
  return 'Q' + (Number(_hoQFilter) + 1);
}
function hoDeptOpts(cur) {
  var list = deptList();
  if (cur && !list.some(function (d) { return normDept(d) === normDept(cur); })) list = [cur].concat(list);
  return list.map(function (d) { return '<option value="' + esc(d) + '"' + (normDept(d) === normDept(cur) ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('');
}
function hoSummaryBase() {
  var am = (($('hoAmFilter') && $('hoAmFilter').value) || '');
  var q = (($('hoStoreSearch') && $('hoStoreSearch').value) || '').toLowerCase().trim();
  return _hoIssues.filter(function (x) {
    if (am && (x.amName || '') !== am) return false;
    if (q && ((x.storeCode || '') + ' ' + (x.storeName || '')).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}
function hoSumNums(st, d, w, n, stLbl) {
  return '<div class="ho-sg-n"><div><b>' + st + '</b><span>' + (stLbl || 'Stores') + '</span></div><div><b style="color:var(--green)">' + d + '</b><span>Done</span></div><div><b style="color:var(--amber)">' + w + '</b><span>WIP</span></div><div><b>' + n + '</b><span>Not init</span></div></div>';
}
function paintHOSummary() {
  var box = $('hoSumPanel'); if (!box) return;
  if (!_hoIssues.length) { box.innerHTML = '<div class="ho-sum-t">Issue summary</div><div class="small text3">' + ($('hoSubject') && $('hoSubject').value ? 'No issues for your department' : 'Select a questionnaire') + '</div>'; return; }
  var g = {}, order = [], tS = {}, tD = 0, tW = 0, tN = 0;
  hoSummaryBase().forEach(function (x) {
    var k = String(x.qIdx);
    if (!g[k]) { g[k] = { k: k, qIdx: x.qIdx, label: hoShortLabel(x.qLabel), full: x.qLabel, stores: {}, d: 0, w: 0, n: 0 }; order.push(k); }
    g[k].stores[x.storeCode] = 1; tS[x.storeCode] = 1;
    if (x.status === 'done') { g[k].d++; tD++; } else if (x.status === 'wip') { g[k].w++; tW++; } else { g[k].n++; tN++; }
  });
  order.sort(function (a, b) { return g[a].qIdx - g[b].qIdx; });
  var h = '<div class="ho-sum-t">Issue summary</div>';
  order.forEach(function (k) {
    var r = g[k];
    h += '<div class="ho-sg' + (_hoQFilter === k ? ' on' : '') + '" data-qk="' + esc(k) + '" title="' + esc(r.full) + ' — click to filter, click again to clear"><div class="ho-sg-t">' + esc(r.label) + '</div>' + hoSumNums(Object.keys(r.stores).length, r.d, r.w, r.n) + '</div>';
  });
  if (!order.length) h += '<div class="small text3" style="margin-bottom:6px">No issues for this AM / store filter</div>';
  h += '<div class="ho-sum-tot">' + hoSumNums(Object.keys(tS).length, tD, tW, tN, 'Total St') + '</div>';
  box.innerHTML = h;
  box.querySelectorAll('.ho-sg[data-qk]').forEach(function (el) {
    el.addEventListener('click', function () {
      var k = this.getAttribute('data-qk');
      _hoQFilter = (_hoQFilter === k) ? '' : k;
      paintHOIssueList();
    });
  });
}
function paintHOIssueList() {
  paintHOSummary();
  var ft = $('hoQFilterTag');
  if (ft) { ft.style.display = _hoQFilter ? 'inline' : 'none'; ft.textContent = _hoQFilter ? ('Filtered: ' + hoQFilterLabel() + ' · click card again to clear') : ''; }
  var list = hoFilteredIssues();
  var c = { total: _hoIssues.length, done: 0, wip: 0, ni: 0 };
  _hoIssues.forEach(function (x) { if (x.status === 'done') c.done++; else if (x.status === 'wip') c.wip++; else c.ni++; });
  paintHOKpis(c);
  if ($('hoIssueCount')) $('hoIssueCount').textContent = list.length;
  var box = $('hoIssueList'); if (!box) return;
  if (!list.length) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No issues for this filter</div></div>'; return; }
  // Group by store A-Z
  var byStore = {}, order = [];
  list.forEach(function (iss) {
    var k = iss.storeCode || '?';
    if (!byStore[k]) { byStore[k] = []; order.push(k); }
    byStore[k].push(iss);
  });
  order.sort();
  box.innerHTML = '';
  order.forEach(function (sc) {
    var items = byStore[sc];
    var blk = document.createElement('div'); blk.className = 'ho-store-block';
    var sn = items[0].storeName || '';
    blk.innerHTML = '<div class="ho-store-head"><span class="mono">' + esc(sc) + '</span><span style="font-weight:600;color:var(--text2)">' + esc(sn) + '</span><span class="badge badge-blue">' + items.length + '</span>' +
      (items[0].amName ? '<span class="small text3">AM: ' + esc(items[0].amName) + '</span>' : '') + '</div>';
    var body = document.createElement('div');
    items.forEach(function (iss) { body.appendChild(renderHOIssueCard(iss)); });
    blk.appendChild(body);
    box.appendChild(blk);
  });
}
function renderHOIssueCard(iss) {
  var card = document.createElement('div'); card.className = 'ho-issue-row';
  var badge = iss.status === 'done' ? '<span class="badge badge-green">Done</span>' : (iss.status === 'wip' ? '<span class="badge badge-amber">WIP</span>' : '<span class="badge badge-gray">Not Initiated</span>');
  var lines = (iss.sol && iss.sol.lines) ? iss.sol.lines : [];
  var recent = lines.length ? lines[lines.length - 1] : null;
  var histOlder = lines.length > 1 ? lines.slice(0, -1) : [];
  var remInline = iss.remark ? '<span class="ho-rem-inline" title="' + esc(iss.remark) + '">' + esc(iss.remark) + '</span>' : '';
  /* v30: fuInline/fuBlock now show only the RESIDUAL (unclaimed) narrative —
     merged questions (iss.mergeCols) get their own column table below instead. */
  var fuInline = '';   /* v33 — follow-up questions hidden on HO Support */
  var latestInline = recent
    ? '<span class="ho-latest-inline' + (recent.extended ? ' ho-ext' : '') + '" title="' + esc((recent.solution || '') + ' · ' + (recent.byName || '') + ' (' + (recent.byEmp || '') + ')') + '">' + esc(recent.solution || '') + ' · ' + esc(recent.byDate || '') + ' · ' + esc(recent.byName || '') + '</span>'
    : '';
  var histBtn = histOlder.length
    ? '<button type="button" class="ho-hist-tog" data-hid="' + esc(iss.id) + '" title="History">▸' + histOlder.length + '</button>'
    : '';
  var histBox = '';
  if (histOlder.length) {
    histBox = '<div class="ho-hist-box" id="hist_' + esc(iss.id) + '">';
    histOlder.slice().reverse().forEach(function (ln) {
      histBox += '<div class="ho-line' + (ln.extended ? ' ext' : '') + '"><div' + (ln.extended ? ' class="ho-ext"' : '') + '><b>By ' + esc(ln.byDate || '—') + '</b> — ' + esc(ln.solution || '') + '</div><div class="small text3">' + esc(ln.byName || '') + ' · ' + esc(ln.byEmp || '') + '</div></div>';
    });
    histBox += '</div>';
  }
  var actHtml = '';
  if (iss.status !== 'done') {
    actHtml = '<div class="ho-act-row">' +
      '<input class="form-control ho-sol" data-id="' + esc(iss.id) + '" placeholder="Solution">' +
      '<input class="form-control ho-date" type="date" data-id="' + esc(iss.id) + '" title="By date">' +
      '<select class="form-control ho-dept" data-id="' + esc(iss.id) + '" title="Department — change and Submit to transfer">' + hoDeptOpts(iss.dept) + '</select>' +
      '<button class="btn btn-sm btn-blue ho-add" data-id="' + esc(iss.id) + '">' + (lines.length ? 'Update' : 'Submit') + '</button>' +
      '<button class="btn btn-sm btn-green ho-done" data-id="' + esc(iss.id) + '">Done</button>' +
      histBtn +
      '</div>' + histBox;
  } else {
    actHtml = '<div class="ho-act-row"><span class="small text3">Closed · ' + esc(recent ? ((recent.byName || '') + ' · ' + (recent.byEmp || '')) : '') + '</span>' + histBtn + '</div>' + histBox;
  }
  var fuBlock = '';   /* v33 — follow-up questions hidden on HO Support */
  /* v30: manually-merged questions render as their own column table (auto-fit),
     separate from the residual free-text follow-ups above. */
  var mergeBlock = (iss.own || []).concat(iss.mergeCols || []).map(function (m) {
    return '<div class="ho-sub"><div class="ho-sub-l">' + esc(m.qLabel) + '</div><div class="ho-sub-v">' + esc(m.answer || '—') + (m.remark ? ' <span class="small text3">(' + esc(m.remark) + ')</span>' : '') + '</div></div>';
  }).join('');
  card.innerHTML =
    '<div class="ho-line1">' +
      '<span class="ho-q">Q' + (iss.qIdx + 1) + '. ' + esc(iss.qLabel) + '</span>' +
      '<span class="ho-ans">Ans: <span class="ho-ans-big">' + esc(iss.answer) + '</span></span>' +
      remInline + fuInline + latestInline +
      (iss.moved ? '<span class="ho-move-tag" title="Transferred from ' + esc(iss.origDept) + '">↪ from ' + esc(iss.origDept) + '</span>' : '') +
      badge +
    '</div>' + mergeBlock + fuBlock + actHtml;
  var tog = card.querySelector('.ho-hist-tog');
  if (tog) tog.addEventListener('click', function () {
    var el = $('hist_' + this.getAttribute('data-hid'));
    if (!el) return;
    var open = el.classList.toggle('open');
    this.textContent = (open ? '▾' : '▸') + histOlder.length;
  });
  var addBtn = card.querySelector('.ho-add'); if (addBtn) addBtn.addEventListener('click', function () { hoAddLine(this.getAttribute('data-id'), false); });
  var doneBtn = card.querySelector('.ho-done'); if (doneBtn) doneBtn.addEventListener('click', function () { hoMarkDone(this.getAttribute('data-id')); });
  return card;
}
function hoFindIssue(id) { for (var i = 0; i < _hoIssues.length; i++) if (_hoIssues[i].id === id) return _hoIssues[i]; return null; }
function hoAddLine(id, forceDone) {
  var iss = hoFindIssue(id); if (!iss) return;
  var dateEl = document.querySelector('.ho-date[data-id="' + id + '"]');
  var solEl = document.querySelector('.ho-sol[data-id="' + id + '"]');
  var deptEl = document.querySelector('.ho-dept[data-id="' + id + '"]');
  var byDate = dateEl ? dateEl.value : '';
  var solution = solEl ? (solEl.value || '').trim() : '';
  var newDept = deptEl ? (deptEl.value || '').trim() : iss.dept;
  var moving = !forceDone && !!newDept && normDept(newDept) !== normDept(iss.dept);
  if (moving) {
    if (!confirm('Transfer ' + iss.storeCode + ' · Q' + (iss.qIdx + 1) + ' from ' + iss.dept + ' to ' + newDept + '?\n\nIt leaves your queue and opens as Not Initiated for ' + newDept + '.')) return;
  } else {
    if (!solution) { toast('Enter solution details first'); return; }
    if (!byDate) { toast('Pick solution-by date'); return; }
  }
  var lines = (iss.sol && iss.sol.lines) ? iss.sol.lines.slice() : [];
  var extended = !moving && lines.some(function (l) { return !l.moveTo; });
  if (moving) lines.push({ byDate: byDate || '', solution: solution || ('Transferred to ' + newDept), byEmp: S.empcode, byName: S.empName, ts: nowISO(), extended: false, moveFrom: iss.dept, moveTo: newDept });
  else lines.push({ byDate: byDate, solution: solution, byEmp: S.empcode, byName: S.empName, ts: nowISO(), extended: extended });
  var doc = {
    subjectId: iss.subjectId, subjectName: iss.subjectName, storeCode: iss.storeCode, storeName: iss.storeName,
    qIdx: iss.qIdx, qLabel: iss.qLabel, dept: moving ? newDept : iss.dept, origDept: iss.origDept || iss.dept,
    deptOverride: moving ? newDept : ((iss.sol && iss.sol.deptOverride) || ''),
    answerValue: iss.answer, storeRemark: iss.remark || '',
    followUps: iss.followUps || [], detailText: iss.detailText || '',
    status: forceDone ? 'done' : (moving ? 'not_initiated' : 'wip'), lines: lines, updatedAt: nowISO(),
    updatedBy: S.empcode, updatedByName: S.empName || '', updatedByDept: S.dept || ''
  };
  if (moving) { doc.movedAt = nowISO(); doc.movedBy = S.empcode; doc.movedByName = S.empName || ''; doc.movedFrom = iss.dept; }
  loader(true, moving ? 'Transferring…' : 'Saving…');
  db.collection('hosolutions').doc(id).set(doc, { merge: true }).then(function () {
    loader(false);
    _hoSolMap[id] = doc;
    if (moving) {
      toast('↪ Transferred to ' + newDept);
      _hoIssues = _hoIssues.filter(function (x) { return x.id !== id; });   /* leaves this dept's queue */
      paintHOIssueList(); return;
    }
    toast(forceDone ? 'Marked done' : (extended ? 'Update added (extension in red)' : 'Solution submitted'));
    iss.sol = doc; iss.status = doc.status;
    paintHOIssueList();
  }).catch(function (e) { loader(false); toast(e.message); });
}
function hoMarkDone(id) {
  var iss = hoFindIssue(id); if (!iss) return;
  var dateEl = document.querySelector('.ho-date[data-id="' + id + '"]');
  var solEl = document.querySelector('.ho-sol[data-id="' + id + '"]');
  var byDate = dateEl ? dateEl.value : '';
  var solution = solEl ? (solEl.value || '').trim() : '';
  if (byDate && solution) { hoAddLine(id, true); return; }
  if (!(iss.sol && iss.sol.lines && iss.sol.lines.some(function (l) { return !l.moveTo; }))) { toast('Add a solution before marking done'); return; }
  loader(true, 'Saving…');
  db.collection('hosolutions').doc(id).set({ status: 'done', updatedAt: nowISO(), updatedBy: S.empcode, updatedByName: S.empName || '', updatedByDept: S.dept || '' }, { merge: true }).then(function () {
    loader(false); toast('Marked done');
    if (_hoSolMap[id]) _hoSolMap[id].status = 'done';
    iss.status = 'done'; if (iss.sol) iss.sol.status = 'done';
    paintHOIssueList();
  }).catch(function (e) { loader(false); toast(e.message); });
}

/* --- Admin HO Issues (with ZFM/AM filters, faster) --- */
function renderAdminHOIssues() {
  ensureConfigExtras();
  paintHoDeptMailList();
  var sidFilter = ($('admHoSubject') && $('admHoSubject').value) || '';
  /* Fast path: no subject selected — only fill subject list, do NOT download all submissions */
  if (!sidFilter) {
    _admHoIssues = [];
    loadActiveSubjectMap(function (subjMap) {
      var subSel = $('admHoSubject');
      var cur = subSel ? subSel.value : '';
      if (subSel) {
        var arr = Object.keys(subjMap).map(function (id) { return subjMap[id]; })
          .filter(function (o) { return o.type === 'data' && o.dataMode !== 'sysphy'; })
          .sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); });
        subSel.innerHTML = '<option value="">— Select survey (required) —</option>';
        arr.forEach(function (o) {
          var opt = document.createElement('option'); opt.value = o.id; opt.textContent = o.name || o.id;
          if (o.id === cur) opt.selected = true;
          subSel.appendChild(opt);
        });
      }
      fillDeptSelect($('admHoDept'), ($('admHoDept') && $('admHoDept').value) || '', true);
      if ($('admHoZfm')) $('admHoZfm').innerHTML = '<option value="">All ZFM</option>';
      if ($('admHoAm')) $('admHoAm').innerHTML = '<option value="">All AM</option>';
      paintAdminHO();
      if ($('admHoSummary')) $('admHoSummary').innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Select a survey to load HO issues</div><div class="small text3" style="margin-top:6px">Keeps the page fast — only that subject’s data is downloaded</div></div>';
      if ($('admHoMeta')) $('admHoMeta').textContent = 'Select a subject';
    });
    return;
  }
  loader(true, 'Loading HO issues…');
  var t0 = Date.now();
  loadStoreCache(function (stores) {
    _admHoStoreMeta = stores;
    var pSubs = db.collection('submissions').where('subjectId', '==', sidFilter).get();
    var pSol = db.collection('hosolutions').where('subjectId', '==', sidFilter).get().catch(function () { return { forEach: function () { } }; });
    Promise.all([
      new Promise(function (res) { loadActiveSubjectMap(function (m) { res(m); }); }),
      pSubs,
      pSol
    ]).then(function (res) {
      loader(false);
      var subjMap = res[0] || {};
      /* ensure selected subject present even if inactive */
      var need = sidFilter && !subjMap[sidFilter];
      var cont = function () {
        var solMap = {}; res[2].forEach(function (d) { solMap[d.id] = d.data(); });
        var issues = [];
        res[1].forEach(function (d) {
          var o = d.data(); if (o.type && o.type !== 'data') return; if (o.reviewStatus === 'rejected') return;
          var subj = subjMap[o.subjectId];
          if (!subj) return;
          o.id = d.id;
          extractHOIssuesFromSub(subj, o, stores, solMap, null, d.id).forEach(function (iss) { issues.push(iss); });
        });
        _admHoIssues = issues;
        populateAdmHoFilterDropdowns();
        paintAdminHO();
        console.log('[AdminHO] loaded in', Date.now() - t0, 'ms ·', issues.length);
      };
      if (need) {
        db.collection('subjects').doc(sidFilter).get().then(function (d) {
          if (d.exists) { var o = d.data(); o.id = d.id; subjMap[d.id] = o; }
          cont();
        }).catch(function () { cont(); });
      } else cont();
    }).catch(function (e) { loader(false); toast(e.message); });
  });
}
function populateAdmHoFilterDropdowns() {
  var subSel = $('admHoSubject'), deptSel = $('admHoDept'), zfmSel = $('admHoZfm'), amSel = $('admHoAm');
  var curS = subSel ? subSel.value : '', curD = deptSel ? deptSel.value : '', curZ = zfmSel ? zfmSel.value : '', curA = amSel ? amSel.value : '';
  if (subSel) {
    /* Keep subject list from active subjects cache when possible */
    var seen = {};
    var keepOpts = '<option value="">— Select survey (required) —</option>';
    if (_subjActiveCache) {
      Object.keys(_subjActiveCache).map(function (id) { return _subjActiveCache[id]; })
        .filter(function (o) { return o.type === 'data' && o.dataMode !== 'sysphy'; })
        .sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); })
        .forEach(function (o) {
          seen[o.id] = 1;
          keepOpts += '<option value="' + esc(o.id) + '"' + (o.id === curS ? ' selected' : '') + '>' + esc(o.name || o.id) + '</option>';
        });
    }
    _admHoIssues.forEach(function (x) {
      if (seen[x.subjectId]) return; seen[x.subjectId] = 1;
      keepOpts += '<option value="' + esc(x.subjectId) + '"' + (x.subjectId === curS ? ' selected' : '') + '>' + esc(x.subjectName || x.subjectId) + '</option>';
    });
    subSel.innerHTML = keepOpts;
    if (curS) subSel.value = curS;
  }
  fillDeptSelect(deptSel, curD, true);
  if (zfmSel) {
    /* Build from store-master ZFM Code/Name resolved onto each issue */
    var zset = {};
    _admHoIssues.forEach(function (x) {
      var lab = (x.zfmName || x.zfmCode || '').trim();
      if (lab) zset[lab] = 1;
    });
    zfmSel.innerHTML = '<option value="">All ZFM</option>';
    Object.keys(zset).sort().forEach(function (n) {
      var o = document.createElement('option'); o.value = n; o.textContent = n;
      if (n === curZ) o.selected = true;
      zfmSel.appendChild(o);
    });
  }
  if (amSel) {
    var aset = {}; _admHoIssues.forEach(function (x) { if (x.amName) aset[x.amName] = 1; });
    amSel.innerHTML = '<option value="">All AM</option>';
    Object.keys(aset).sort().forEach(function (n) { var o = document.createElement('option'); o.value = n; o.textContent = n; if (n === curA) o.selected = true; amSel.appendChild(o); });
  }
}
function admHoFiltered() {
  var sid = ($('admHoSubject') && $('admHoSubject').value) || '';
  var dept = normDept(($('admHoDept') && $('admHoDept').value) || '');
  var zfm = (($('admHoZfm') && $('admHoZfm').value) || '');
  var am = (($('admHoAm') && $('admHoAm').value) || '');
  var st = ($('admHoStatus') && $('admHoStatus').value) || 'all';
  return _admHoIssues.filter(function (x) {
    if (sid && x.subjectId !== sid) return false;
    if (dept && normDept(x.dept) !== dept) return false;
    if (zfm && !hoZfmMatches(x, zfm)) return false;
    if (am && (x.amName || '') !== am) return false;
    if (st !== 'all' && x.status !== st) return false;
    return true;
  });
}
function paintAdminHO() {
  var list = admHoFiltered();
  var c = { total: list.length, done: 0, wip: 0, ni: 0 };
  list.forEach(function (x) { if (x.status === 'done') c.done++; else if (x.status === 'wip') c.wip++; else c.ni++; });
  if ($('admHoTotal')) $('admHoTotal').textContent = c.total;
  if ($('admHoDone')) $('admHoDone').textContent = c.done;
  if ($('admHoWip')) $('admHoWip').textContent = c.wip;
  if ($('admHoNI')) $('admHoNI').textContent = c.ni;
  if ($('admHoIssueCount')) $('admHoIssueCount').textContent = list.length;
  if ($('admHoMeta')) $('admHoMeta').textContent = list.length + ' issue(s) · click a number to see stores · number “0” / blank excluded (e.g. Mosambee NW = 0 is OK)';
  var map = {};
  list.forEach(function (x) {
    var key = (x.subjectId || '') + '||' + (x.qLabel || '') + '||' + (x.dept || '') + '||' + String(x.qIdx);
    if (!map[key]) map[key] = { key: key, subject: x.subjectName, subjectId: x.subjectId, q: x.qLabel, qIdx: x.qIdx, dept: x.dept, items: [], done: 0, wip: 0, ni: 0 };
    map[key].items.push(x);
    if (x.status === 'done') map[key].done++; else if (x.status === 'wip') map[key].wip++; else map[key].ni++;
  });
  _admHoSumGroups = map;
  var rows = Object.keys(map).map(function (k) { return map[k]; });
  rows.sort(function (a, b) { return (a.dept || '').localeCompare(b.dept || '') || (a.q || '').localeCompare(b.q || ''); });
  var sum = $('admHoSummary');
  if (sum) {
    if (!rows.length) sum.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No Flag-to-HO issues yet</div></div>';
    else {
      var h = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Dept</th><th>Issue (question)</th><th>Stores</th><th>Done</th><th>WIP</th><th>Not Initiated</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        var nStores = {}; r.items.forEach(function (x) { nStores[x.storeCode] = 1; });
        var sk = esc(r.key);
        function numBtn(n, st, color) {
          if (!n) return '<span style="color:' + (color || 'var(--text3)') + ';font-weight:700">0</span>';
          return '<button type="button" class="ho-num-link" data-gkey="' + sk + '" data-st="' + st + '" style="color:' + (color || 'var(--blue)') + '">' + n + '</button>';
        }
        h += '<tr><td><b>' + esc(r.dept) + '</b></td><td>' + esc(r.q) + '</td><td>' + numBtn(Object.keys(nStores).length, 'all') + '</td><td>' + numBtn(r.done, 'done', '#2E7D32') + '</td><td>' + numBtn(r.wip, 'wip', 'var(--amber)') + '</td><td>' + numBtn(r.ni, 'not_initiated') + '</td></tr>';
      });
      h += '</tbody></table></div>';
      sum.innerHTML = h;
      sum.querySelectorAll('.ho-num-link').forEach(function (btn) {
        btn.addEventListener('click', function () { openHoIssueDrill(this.getAttribute('data-gkey'), this.getAttribute('data-st')); });
      });
    }
  }
  var box = $('admHoIssueList'); if (!box) return;
  if (!list.length) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No matching issues</div></div>'; return; }
  var h2 = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Store</th><th>AM</th><th>ZFM</th><th>Dept</th><th>Question</th><th>Answer</th><th>Follow-up detail</th><th>Store remark</th><th>Status</th><th>Latest solution</th><th>By date</th><th>HO By</th></tr></thead><tbody>';
  list.slice(0, 500).forEach(function (x) {
    var last = (x.sol && x.sol.lines && x.sol.lines.length) ? x.sol.lines[x.sol.lines.length - 1] : null;
    var stBadge = x.status === 'done' ? '<span class="badge badge-green">Done</span>' : (x.status === 'wip' ? '<span class="badge badge-amber">WIP</span>' : '<span class="badge badge-gray">Not Initiated</span>');
    var solTxt = last ? esc(last.solution || '') : '—';
    var dateTxt = last ? ('<span' + (last.extended ? ' class="ho-ext"' : '') + '>' + esc(last.byDate || '') + (last.extended ? ' (ext)' : '') + '</span>') : '—';
    var hoBy = last ? (esc(last.byName || '') + (last.byEmp ? ' · ' + esc(last.byEmp) : '')) : (x.sol && x.sol.updatedByName ? esc(x.sol.updatedByName) + (x.sol.updatedBy ? ' · ' + esc(x.sol.updatedBy) : '') : '—');
    h2 += '<tr><td class="mono">' + esc(x.storeCode) + '</td><td>' + esc(x.amName || '—') + '</td><td>' + esc(x.zfmName || '—') + '</td><td>' + esc(x.dept) + (x.moved ? ' <span class="ho-move-tag">from ' + esc(x.origDept) + '</span>' : '') + '</td><td>' + esc(x.qLabel) + '</td><td style="color:var(--red)">' + esc(x.answer) + '</td><td class="small">' + esc(x.detailText || '—') + '</td><td>' + esc(x.remark || '—') + '</td><td>' + stBadge + '</td><td>' + solTxt + '</td><td>' + dateTxt + '</td><td>' + hoBy + '</td></tr>';
  });
  h2 += '</tbody></table></div>';
  box.innerHTML = h2;
}
var _admHoSumGroups = {};
function openHoIssueDrill(gkey, statusFilter) {
  var g = _admHoSumGroups[gkey]; if (!g) { toast('Group not found — refresh HO Issues'); return; }
  var items = (g.items || []).filter(function (x) {
    if (!statusFilter || statusFilter === 'all') return true;
    return x.status === statusFilter;
  });
  var stLabel = statusFilter === 'done' ? 'Done' : (statusFilter === 'wip' ? 'WIP' : (statusFilter === 'not_initiated' ? 'Not Initiated' : 'All'));
  if ($('ovHoDrillTitle')) $('ovHoDrillTitle').textContent = (g.dept || '') + ' · ' + (g.q || '') + ' · ' + stLabel + ' (' + items.length + ')';
  var body = $('ovHoDrillBody'); if (!body) return;
  if (!items.length) { body.innerHTML = '<div class="empty"><div class="empty-t">No stores in this bucket</div></div>'; $('ovHoDrill').classList.add('show'); return; }
  var h = '<div class="info-box small" style="margin-bottom:10px">Stores that flagged this question. Use <b>Re-do</b> to send the store back with a remark (same as Submissions re-do).</div>';
  h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Store</th><th>Name</th><th>AM</th><th>Answer</th><th>Follow-up / open issue detail</th><th>Remark</th><th>Status</th><th>HO solution</th><th>Action</th></tr></thead><tbody>';
  items.sort(function (a, b) { return (a.storeCode || '').localeCompare(b.storeCode || ''); }).forEach(function (x) {
    var last = (x.sol && x.sol.lines && x.sol.lines.length) ? x.sol.lines[x.sol.lines.length - 1] : null;
    var stBadge = x.status === 'done' ? '<span class="badge badge-green">Done</span>' : (x.status === 'wip' ? '<span class="badge badge-amber">WIP</span>' : '<span class="badge badge-gray">Not Initiated</span>');
    var sol = last ? esc(last.solution || '') + ' <span class="small text3">· ' + esc(last.byDate || '') + '</span>' : '—';
    var redoBtn = x.subId
      ? '<button type="button" class="btn btn-xs btn-pink ho-drill-redo" data-sid="' + esc(x.subId) + '" data-store="' + esc(x.storeCode) + '">Re-do</button>'
      : '<span class="small text3">—</span>';
    h += '<tr><td class="mono"><b>' + esc(x.storeCode) + '</b></td><td>' + esc(x.storeName || '') + '</td><td>' + esc(x.amName || '—') + '</td><td style="color:var(--red);font-weight:700">' + esc(x.answer) + '</td><td class="small">' + esc(x.detailText || '—') + '</td><td class="small">' + esc(x.remark || '—') + '</td><td>' + stBadge + '</td><td class="small">' + sol + '</td><td>' + redoBtn + '</td></tr>';
  });
  h += '</tbody></table></div>';
  body.innerHTML = h;
  body.querySelectorAll('.ho-drill-redo').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var sid = this.getAttribute('data-sid');
      var store = this.getAttribute('data-store') || '';
      askText('Send back to ' + store, 'What must the store correct? They will see this reason.', 'Send back', function (remark) {
      loader(true, 'Sending re-do…');
      db.collection('submissions').doc(sid).update({
        reviewStatus: 'rejected', reviewRemark: remark,
        reviewedBy: (S.empName || '') + ' (' + (S.empcode || '') + ') · Admin HO',
        reviewedAt: nowISO(), mailedAt: ''
      }).then(function () {
        loader(false);
        toast('' + store + ' pushed for Re-do');
        /* Refresh whichever view is open — never rewrite store answers */
        try { renderAdminHOIssues(); } catch (e1) { }
        try { if (_dashSubject) loadDashQuestionSummary((_subjActiveCache && _subjActiveCache[_dashSubject]) || null, _dashStoreMap); } catch (e2) { }
      }).catch(function (e) { loader(false); toast(e.message); });
      });
    });
  });
  $('ovHoDrill').classList.add('show');
}
function closeHoDrill() { closeOv('ovHoDrill'); }
function exportAdmHoXls() {
  var list = admHoFiltered(); if (!list.length) { toast('Nothing to export'); return; }
  var aoa = [['Dept', 'Subject', 'Store', 'Store Name', 'AM', 'ZFM', 'Q#', 'Question', 'Answer', 'Follow-up detail', 'Store Remark', 'Status', 'Solution', 'By Date', 'Extended', 'HO By Name', 'HO Emp Code']];
  list.forEach(function (x) {
    var last = (x.sol && x.sol.lines && x.sol.lines.length) ? x.sol.lines[x.sol.lines.length - 1] : null;
    aoa.push([x.dept, x.subjectName, x.storeCode, x.storeName, x.amName || '', x.zfmName || '', x.qIdx + 1, x.qLabel, x.answer, x.detailText || '', x.remark || '', x.status, last ? last.solution : '', last ? last.byDate : '', last && last.extended ? 'Y' : '', last ? (last.byName || '') : ((x.sol && x.sol.updatedByName) || ''), last ? (last.byEmp || '') : ((x.sol && x.sol.updatedBy) || '')]);
  });
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'HO_Issues'); XLSX.writeFile(wb, 'HO_Issues_' + toDateStr(new Date()) + '.xlsx');
}
function exportAdmHoSumXls() {
  var list = admHoFiltered(); if (!list.length) { toast('Nothing to export'); return; }
  var map = {};
  list.forEach(function (x) {
    var key = (x.subjectName || '') + '||' + (x.qLabel || '') + '||' + (x.dept || '');
    if (!map[key]) map[key] = { subject: x.subjectName, q: x.qLabel, dept: x.dept, stores: {}, done: 0, wip: 0, ni: 0 };
    map[key].stores[x.storeCode] = 1;
    if (x.status === 'done') map[key].done++; else if (x.status === 'wip') map[key].wip++; else map[key].ni++;
  });
  var aoa = [['Dept', 'Issue (question)', 'Stores', 'Done', 'WIP', 'Not Initiated']];
  Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return (a.dept || '').localeCompare(b.dept || '') || (a.q || '').localeCompare(b.q || ''); })
    .forEach(function (r) { aoa.push([r.dept, r.q, Object.keys(r.stores).length, r.done, r.wip, r.ni]); });
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'HO_Summary'); XLSX.writeFile(wb, 'HO_Issue_Summary_' + toDateStr(new Date()) + '.xlsx');
}
function snapHOSummary() {
  var src = $('admHoSummary'); if (!src || !src.querySelector('table')) { toast('Load HO Issues summary first'); return; }
  if (typeof html2canvas !== 'function') { toast('Snapshot tool still loading…'); return; }
  loader(true, 'Capturing…');
  var meta = ($('admHoMeta') && $('admHoMeta').textContent) || '';
  var wrap = document.createElement('div');
  // Generous padding + larger fonts so text stays sharp (avoid over-compression)
  wrap.style.cssText = 'position:fixed;left:-99999px;top:0;background:#ffffff;padding:28px 32px;display:inline-block;font-family:Roboto,Arial,sans-serif;color:#222';
  wrap.innerHTML = '<div style="font-weight:800;font-size:20px;color:#1565C0;letter-spacing:.2px">VMM Exec Check — Issue × Dept × Store</div>' +
    '<div style="font-size:13px;color:#555;margin:6px 0 16px">' + esc(meta) + ' · ' + esc(new Date().toLocaleString('en-IN')) + '</div>' +
    '<div id="hoSnapHost"></div>';
  document.body.appendChild(wrap);
  var host = wrap.querySelector('#hoSnapHost'); host.innerHTML = src.innerHTML;
  host.querySelectorAll('button.ho-num-link').forEach(function (b) {
    var sp = document.createElement('span'); sp.textContent = b.textContent; sp.style.cssText = 'font-weight:800;color:#1565C0';
    b.parentNode.replaceChild(sp, b);
  });
  var tw = host.querySelector('.tbl-wrap'); if (tw) { tw.style.overflow = 'visible'; tw.style.maxWidth = 'none'; tw.style.width = 'auto'; }
  var tbl = host.querySelector('table');
  if (tbl) {
    tbl.style.fontSize = '14px'; tbl.style.borderCollapse = 'collapse';
    tbl.querySelectorAll('th,td').forEach(function (c) { c.style.padding = '10px 12px'; c.style.border = '1px solid #cfd8dc'; c.style.whiteSpace = 'nowrap'; });
    tbl.querySelectorAll('th').forEach(function (c) { c.style.background = '#1565C0'; c.style.color = '#fff'; c.style.fontWeight = '700'; });
  }
  var W = Math.max(wrap.scrollWidth, 900), H = wrap.scrollHeight, sc = 3;
  if (W * H * sc * sc > 40000000) sc = 2.5;
  html2canvas(wrap, { backgroundColor: '#ffffff', scale: sc, useCORS: true, allowTaint: true, logging: false, width: W, height: H, windowWidth: W, imageTimeout: 0 }).then(function (canvas) {
    document.body.removeChild(wrap); loader(false);
    canvas.toBlob(function (blob) {
      if (!blob) { toast('Snapshot failed'); return; }
      var fname = 'VMM_HO_Issue_Summary_' + toDateStr(new Date()) + '.png';
      try { if (navigator.clipboard && window.ClipboardItem) { navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { toast('Copied — paste into WhatsApp/Mail'); }).catch(function () { dlBlob(blob, fname); }); return; } } catch (e) { }
      dlBlob(blob, fname);
    }, 'image/png');
  }).catch(function (e) { try { document.body.removeChild(wrap); } catch (x) { } loader(false); toast('Capture failed: ' + e.message); });
}
function toggleHoMailRibbon(e) {
  if (e && e.target && e.target.closest && e.target.closest('button,a,input,select,textarea,.ho-dept-mail')) return;
  var body = $('hoMailBody'), chev = $('hoMailChev'), ribbon = $('hoMailRibbon'), hint = $('hoMailHint');
  if (!body) return;
  var open = body.classList.toggle('open');
  if (chev) chev.textContent = open ? '▾' : '▸';
  if (hint) hint.textContent = open ? 'click to hide' : 'click to expand';
  if (ribbon) ribbon.setAttribute('aria-expanded', open ? 'true' : 'false');
}

/* --- HO push mail (dept emails + .eml) --- */
function paintHoDeptMailList() {
  ensureConfigExtras();
  var box = $('hoDeptMailList'); if (!box) return;
  var list = deptList();
  if (!list.length) { box.innerHTML = '<div class="warn-box small">Add departments first (Manage → Departments).</div>'; return; }
  var h = '';
  list.forEach(function (n) {
    var mails = (S.config.hoDeptMails && S.config.hoDeptMails[n]) || '';
    h += '<div class="form-group"><label class="form-label">' + esc(n) + ' — mail IDs (comma separated)</label>' +
      '<input class="form-control ho-dept-mail" data-dept="' + esc(n) + '" value="' + esc(mails) + '" placeholder="name1@vishalretail.co.in, name2@…"></div>';
  });
  box.innerHTML = h;
}
function saveHoDeptMails() {
  ensureConfigExtras();
  var map = {};
  document.querySelectorAll('.ho-dept-mail').forEach(function (inp) {
    map[inp.getAttribute('data-dept')] = (inp.value || '').trim();
  });
  S.config.hoDeptMails = map;
  saveConfig(function () { toast('Dept mails saved'); });
}
function sendHOIssueMails() {
  ensureConfigExtras();
  if (!_admHoIssues.length) { toast('Open HO Issues / Refresh first so data is loaded'); return; }
  var pending = admHoFiltered().filter(function (x) { return x.status !== 'done'; });
  if (!pending.length) { toast('No pending/WIP issues to mail (check filters)'); return; }
  var portalUrl = 'https://shubhendusinha33-gif.github.io/ExecutionCheckPortal/';
  /* One .eml per Dept × Task Subject so mail subject line stays accurate */
  var byKey = {};
  pending.forEach(function (x) {
    var d = x.dept || 'Other';
    var subjName = x.subjectName || 'Task';
    var k = d + '||' + subjName;
    if (!byKey[k]) byKey[k] = { dept: d, subjectName: subjName, rows: [] };
    byKey[k].rows.push(x);
  });
  var n = 0;
  Object.keys(byKey).sort().forEach(function (k) {
    var g = byKey[k];
    var dept = g.dept, taskSubj = g.subjectName, rows = g.rows;
    var to = ((S.config.hoDeptMails && S.config.hoDeptMails[dept]) || '').trim();
    if (!to) return;
    var th = 'padding:4px 6px;border:1px solid #cfd8dc;background:#2c3e50;color:#fff;font-family:Calibri,Candara,Segoe UI,sans-serif;font-size:10pt;font-weight:700;text-align:left';
    var td = 'padding:3px 6px;border:1px solid #d0d7de;font-family:Calibri,Candara,Segoe UI,sans-serif;font-size:10pt;line-height:1.25;vertical-align:top';
    /* v30: one column per distinct manually-merged question used anywhere in
       this Dept×Subject group (union across rows), ordered by qIdx. Rows
       without a value for a given column just show a dash. */
    var mergeColDefs = [], seenMergeQ = {};
    rows.forEach(function (x) {
      (x.mergeCols || []).forEach(function (mc) {
        if (!seenMergeQ[mc.qIdx]) { seenMergeQ[mc.qIdx] = true; mergeColDefs.push(mc); }
      });
    });
    mergeColDefs.sort(function (a, b) { return a.qIdx - b.qIdx; });
    var mergeTh = mergeColDefs.map(function (m) { return '<th style="' + th + '">' + esc(m.qLabel) + '</th>'; }).join('');
    var bodyRows = rows.map(function (x, i) {
      var last = (x.sol && x.sol.lines && x.sol.lines.length) ? x.sol.lines[x.sol.lines.length - 1] : null;
      var bg = i % 2 ? '#f7f9fc' : '#fff';
      var mergeTds = mergeColDefs.map(function (m) {
        var found = null;
        (x.mergeCols || []).forEach(function (mc) { if (mc.qIdx === m.qIdx) found = mc; });
        var val = found ? (found.answer || '—') + (found.remark ? ' (' + found.remark + ')' : '') : '—';
        return '<td style="' + td + '">' + esc(val) + '</td>';
      }).join('');
      return '<tr style="background:' + bg + '">' +
        '<td style="' + td + '">' + (i + 1) + '</td>' +
        '<td style="' + td + ';font-weight:700">' + esc(x.storeCode) + '</td>' +
        '<td style="' + td + '">' + esc(x.storeName || '') + '</td>' +
        '<td style="' + td + '">' + esc(x.amName || '') + '</td>' +
        '<td style="' + td + '">' + esc(x.qLabel) + '</td>' +
        '<td style="' + td + ';color:#c0392b">' + esc(x.answer) + '</td>' +
        mergeTds +
        '<td style="' + td + '">' + esc(x.residualText || '—') + '</td>' +
        '<td style="' + td + '">' + esc(x.remark || '—') + '</td>' +
        '<td style="' + td + '">' + esc(x.status === 'wip' ? 'WIP' : 'Not initiated') + '</td>' +
        '<td style="' + td + '">' + esc(last ? last.solution : '—') + '</td>' +
        '<td style="' + td + '">' + esc(last ? last.byDate : '—') + '</td></tr>';
    }).join('');
    var html =
      '<div style="font-family:Calibri,Candara,Segoe UI,sans-serif;font-size:11pt;color:#222;line-height:1.45">' +
      '<p style="margin:0 0 10px;font-size:11pt">Dear Team</p>' +
      '<p style="margin:0 0 10px;font-size:11pt">Please check for below issue not initiated or in WIP status. Please expedite and get these solved asap. reply using below link only.</p>' +
      '<p style="margin:0 0 10px;font-size:11pt">Link: <a href="' + safeSrc(portalUrl) + '" style="color:#1565C0">' + portalUrl + '</a></p>' +
      '<p style="margin:0 0 4px;font-size:11pt"><b>How to open:</b></p>' +
      '<ul style="margin:0 0 14px;padding-left:18px;font-size:11pt">' +
      '<li>Select HO Support</li>' +
      '<li>Fill your name, emp code and choose department from drop down.</li>' +
      '<li>All store data will populate, provide the solution and Expected date to resolve.</li>' +
      '</ul>' +
      '<p style="margin:0 0 8px;font-size:11pt"><b>' + esc(dept) + '</b> · ' + esc(taskSubj) + ' · ' + rows.length + ' pending (WIP / Not initiated)</p>' +
      '<table style="border-collapse:collapse;width:100%;font-family:Calibri,Candara,Segoe UI,sans-serif;font-size:10pt">' +
      '<thead><tr>' +
      '<th style="' + th + '">#</th><th style="' + th + '">Store</th><th style="' + th + '">Name</th><th style="' + th + '">AM</th><th style="' + th + '">Question</th><th style="' + th + '">Answer</th>' + mergeTh + '<th style="' + th + '">Follow-up detail</th><th style="' + th + '">Store remark</th><th style="' + th + '">Status</th><th style="' + th + '">Solution</th><th style="' + th + '">By date</th>' +
      '</tr></thead><tbody>' + bodyRows + '</tbody></table>' +
      '</div>';
    var mailSubj = dept + ' Issue - ' + taskSubj + ' - ' + rows.length;
    var fname = 'HO_Issues_' + dept.replace(/[^\w]+/g, '_') + '_' + taskSubj.replace(/[^\w]+/g, '_').slice(0, 40) + '.eml';
    rejDlEml(to, '', mailSubj, html, fname);
    n++;
  });
  if (!n) toast('No mail IDs saved for departments that have pending issues — fill & Save dept mails first');
  else toast('Downloaded ' + n + ' .eml draft(s) — open in Outlook to send');
}
