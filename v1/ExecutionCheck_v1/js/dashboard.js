/* Execution Check v1.0 — dashboard */
'use strict';
function localPart(e) { if (!e) return '(unmapped)'; var i = e.indexOf('@'); return i > 0 ? e.slice(0, i) : e; }
function zfmKey(s) { return s.zfmEmail || s.zfmCode || s.zfmName || '(unmapped)'; }
function zfmLabel(s) { return s.zfmName || s.zfmCode || localPart(s.zfmEmail); }
function amLabel(s) { return s.amName || s.amCode || localPart(s.amEmail); }
function renderDashboard() {
  if (_dashDate === null) _dashDate = '';
  if ($('dashDate')) $('dashDate').value = _dashDate;
  var cached = !!_lastAM;
  if (cached) renderAMSummary(_lastAM);
  else if ($('amSummary') && !$('amSummary').querySelector('table')) $('amSummary').innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Loading dashboard…</div></div>';
  var t0 = Date.now();
  var reqGen = ++_dashLoadGen;
  /* Light fields only — never pull base64 photos/selfies for the dashboard KPIs */
  Promise.all([
    new Promise(function (res) { loadStoreCache(function (m) { res(m); }); }),
    new Promise(function (res) { loadActiveSubjectMap(function (m) { res(m); }); })
  ]).then(function (res0) {
    if (reqGen !== _dashLoadGen) return;
    var storeMap = res0[0] || {};
    var stores = Object.keys(storeMap).map(function (k) { return storeMap[k]; });
    var subjMap = res0[1] || {};
    var subjList = Object.keys(subjMap).map(function (id) { return subjMap[id]; });
    /* Default dashboard subject → latest active survey (once, until user clears/changes) */
    if (!_dashSubjectUserSet && !_dashSubject) {
      var latest = latestActiveSubject(subjMap, true);
      if (latest) _dashSubject = latest.id;
    }
    populateDashSubjects(subjList);
    var sid = _dashSubject || '';
    return new Promise(function (res) {
      loadSubsLight(function (a) { res({ storeMap: storeMap, stores: stores, subjMap: subjMap, subjList: subjList, allSubs: a || [] }); }, false, sid);
    });
  }).then(function (pack) {
    if (!pack || reqGen !== _dashLoadGen) return;
    console.log('[Dash] light load', Date.now() - t0, 'ms');
    var storeMap = pack.storeMap || {};
    var stores = pack.stores || [];
    var allSubs = pack.allSubs || [];
    var subjMap = pack.subjMap || {};
    var subjList = pack.subjList || [];
    var selSubj = _dashSubject ? subjList.filter(function (s) { return s.id === _dashSubject; })[0] : null;
    if (_dashSubject && !selSubj && subjMap[_dashSubject]) selSubj = subjMap[_dashSubject];
    var showAmVal = selSubj ? amValOn(selSubj) : subjList.some(function (sj) { return sj && sj.active !== false && amValOn(sj); });
    setDashAmValVisible(showAmVal);
    var subs = [];
    allSubs.forEach(function (o) {
      if (_dashDate && (!o.ts || toDateStr(new Date(o.ts)) !== _dashDate)) return;
      if (selSubj && o.subjectId !== selSubj.id) return;
      subs.push(o);
    });
    var applSet = null;
    if (selSubj) { applSet = {}; stores.forEach(function (s) { if (selSubj.scope !== 'select' || (Array.isArray(selSubj.storeList) && selSubj.storeList.indexOf(s.code) > -1)) applSet[s.code] = 1; }); }
    populateDashZfmAm(stores, applSet);
    var zfmF = _dashZfm || '', amF = _dashAm || '';
    function storePass(s) {
      if (!s) return false;
      if (zfmF && (s.zfmName || s.zfmCode || '') !== zfmF && zfmLabel(s) !== zfmF) return false;
      if (amF && (s.amName || '') !== amF && amLabel(s) !== amF) return false;
      return true;
    }
    var stMap = {}; stores.forEach(function (s) { stMap[s.code] = { am: s.amEmail || s.amCode || '(unmapped)', zfm: zfmKey(s), amName: amLabel(s), zfmName: zfmLabel(s), zfmLab: s.zfmName || s.zfmCode || '', amLab: s.amName || '' }; });
    var AM = {};
    function amrec(am, zfm, amName, zfmName) { if (!AM[am]) AM[am] = { am: am, zfm: zfm, amName: amName || localPart(am), zfmName: zfmName || localPart(zfm), total: 0, picRecd: {}, picPr: {}, dataRecd: {}, dataPr: {}, amVal: 0, amValPend: 0, amRedo: 0, amScope: 0 }; return AM[am]; }
    var subjById = {}; subjList.forEach(function (sj) { subjById[sj.id] = sj; });
    stores.forEach(function (s) {
      if (applSet && !applSet[s.code]) return;
      if (!storePass(s)) return;
      var a = amrec(s.amEmail || s.amCode || '(unmapped)', zfmKey(s), amLabel(s), zfmLabel(s)); a.total++;
    });
    var reasons = {}, anySubStores = {};
    subs.forEach(function (o) {
      var m = stMap[o.storeCode] || { am: o.amEmail || '(unmapped)', zfm: o.zfmEmail || '(unmapped)', amName: localPart(o.amEmail), zfmName: localPart(o.zfmEmail), zfmLab: o.zfmName || o.zfmCode || '', amLab: o.amName || '' };
      if (zfmF && m.zfmLab !== zfmF && m.zfmName !== zfmF) return;
      if (amF && m.amLab !== amF && m.amName !== amF) return;
      var a = amrec(m.am, m.zfm, m.amName, m.zfmName); anySubStores[o.storeCode] = 1;
      var st = o.reviewStatus ? o.reviewStatus : (o.type === 'pic' ? 'pending' : 'submitted');
      if (o.type === 'pic') { a.picRecd[o.storeCode] = 1; if (st === 'pending' || st === 'rejected') a.picPr[o.storeCode] = 1; if (st === 'rejected') { var rs = o.reviewRemark || 'No remark'; reasons[rs] = (reasons[rs] || 0) + 1; } }
      else { a.dataRecd[o.storeCode] = 1; if (st === 'rejected') { a.dataPr[o.storeCode] = 1; var rs2 = o.reviewRemark || 'No remark'; reasons[rs2] = (reasons[rs2] || 0) + 1; } }
      if (amValOn(subjById[o.subjectId])) {
        a.amScope++;
        if (o.amStatus === 'validated') a.amVal++;
        else if (o.amStatus === 'redo') a.amRedo++;
        else a.amValPend++;
      }
    });
    var scopedStores = stores.filter(function (s) { if (applSet && !applSet[s.code]) return false; return storePass(s); });
    var totalStores = scopedStores.length, picRecdTot = 0, picPrTot = 0, dataRecdTot = 0, dataPrTot = 0, picDoneTot = 0, dataDoneTot = 0, pendTot = 0, rejTot = 0;
    subs.forEach(function (o) {
      var m = stMap[o.storeCode]; if (m) { if (zfmF && m.zfmLab !== zfmF && m.zfmName !== zfmF) return; if (amF && m.amLab !== amF && m.amName !== amF) return; }
      var st = o.reviewStatus ? o.reviewStatus : (o.type === 'pic' ? 'pending' : 'submitted'); if (o.type === 'pic') { if (st === 'pending') pendTot++; else if (st === 'rejected') rejTot++; } else if (st === 'rejected') rejTot++;
    });
    Object.keys(AM).forEach(function (k) { var a = AM[k]; var pr = Object.keys(a.picRecd).length, ppr = Object.keys(a.picPr).length, dr = Object.keys(a.dataRecd).length, dpr = Object.keys(a.dataPr).length; picRecdTot += pr; picPrTot += ppr; dataRecdTot += dr; dataPrTot += dpr; picDoneTot += (pr - ppr); dataDoneTot += (dr - dpr); });
    var amTot = 0, amDone = 0, amRedo = 0;
    subs.forEach(function (o) {
      var m = stMap[o.storeCode]; if (m) { if (zfmF && m.zfmLab !== zfmF && m.zfmName !== zfmF) return; if (amF && m.amLab !== amF && m.amName !== amF) return; }
      var sj = subjById[o.subjectId];
      if (!amValOn(sj)) return;
      amTot++;
      if (o.amStatus === 'validated') amDone++; else if (o.amStatus === 'redo') amRedo++;
    });
    var amPend = Math.max(0, amTot - amDone - amRedo);
    if ($('kpiAmVal')) { $('kpiAmVal').textContent = amDone; if ($('kpiAmValPct')) $('kpiAmValPct').textContent = pct(amDone, amTot) + '% of AM-scope submissions'; }
    if ($('kpiAmPend')) { $('kpiAmPend').textContent = amPend; if ($('kpiAmPendPct')) $('kpiAmPendPct').textContent = amTot ? (amPend + ' of ' + amTot + ' · ' + amRedo + ' sent for re-do') : 'no AM-validation tasks'; }
    var recdStores = Object.keys(anySubStores).length;
    var pendingStores = Math.max(0, totalStores - recdStores);
    $('kpiStores').textContent = totalStores;
    $('kpiRecd').textContent = recdStores; if ($('kpiRecdPct')) $('kpiRecdPct').textContent = pct(recdStores, totalStores) + '% of stores';
    $('kpiPending').textContent = pendingStores; if ($('kpiPendPct')) $('kpiPendPct').textContent = pct(pendingStores, totalStores) + '% of stores';
    $('kpiRejected').textContent = rejTot; if ($('kpiRejPct')) $('kpiRejPct').textContent = pct(rejTot, totalStores) + '% of stores';
    if ($('dashStoreTotal')) $('dashStoreTotal').textContent = 'Total stores (master): ' + stores.length + (applSet ? ' · applicable to “' + (selSubj.name || '') + '”: ' + Object.keys(applSet).length : '') + (zfmF || amF ? ' · filtered' : '');
    $('amSumMeta').textContent = (selSubj ? (selSubj.name || selSubj.id) : 'All subjects') + ' · stores ' + totalStores + ' · ' + (_dashDate ? ('date ' + _dashDate) : 'all dates') + ' · ' + new Date().toLocaleTimeString();
    _dashDrill = buildDrill(scopedStores, subs, subjById, selSubj, _dashView.mode);   /* v42 */
    _lastAM = AM;
    _dashStoreMap = storeMap;
    renderAMSummary(AM); paintDashExtras(subs);
    renderPendExtract(stores, subs, subjList, selSubj);
    loadDashQuestionSummary(selSubj, storeMap);
    drawBar('chReason', 'Rejection / re-do reasons', Object.keys(reasons), Object.keys(reasons).map(function (k) { return reasons[k]; }), '#E91E8C');
  }).catch(function (e) {
    /* Keep previous summary visible on transient failures (live portal — avoid blank flash) */
    if ($('amSummary') && !$('amSummary').querySelector('table')) $('amSummary').innerHTML = '<div class="warn-box">Could not load dashboard: ' + esc(e.message) + '</div>';
    toast(e.message);
  });
}
var _lastAM = null, _dashView = { mode: 'data', pendingOnly: false }, _dashDate = null, _dashSubject = '', _dashShowAmVal = false;
var _dashSubjectUserSet = false, _dashZfm = '', _dashAm = '', _dashLoadGen = 0, _dashStoreMap = {};
var _dashQLoadGen = 0, _dashQRows = [], _dashQDrill = {}, _dashQDetails = [], _dashQChoiceCols = [];
function setDashAmValVisible(show) {
  _dashShowAmVal = !!show;
  ['kpiAmVal', 'kpiAmPend'].forEach(function (id) {
    var el = $(id); if (!el) return;
    var card = el.closest ? el.closest('.kpi-card') : (el.parentElement && el.parentElement.parentElement);
    if (card) card.style.display = show ? '' : 'none';
  });
}
function populateDashSubjects(subjList) {
  var sel = $('dashSubject'); if (!sel) return;
  var list = subjList.slice().sort(function (a, b) {
    return String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || (a.name || '').localeCompare(b.name || '');
  });
  var sig = list.map(function (s) { return s.id; }).join('|') + '::' + (_dashSubject || '');
  if (sel.getAttribute('data-sig') === sig) return;
  sel.setAttribute('data-sig', sig);
  sel.innerHTML = '<option value="">All surveys</option>' + list.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === _dashSubject ? ' selected' : '') + '>' + esc(s.name || s.id) + (s.active === false ? ' (off)' : '') + '</option>'; }).join('');
}
function populateDashZfmAm(stores, applSet) {
  var zSel = $('dashZfm'), aSel = $('dashAm');
  if (!zSel && !aSel) return;
  var zset = {}, aset = {};
  (stores || []).forEach(function (s) {
    if (applSet && !applSet[s.code]) return;
    var z = (s.zfmName || s.zfmCode || '').trim(); if (z) zset[z] = 1;
    var a = (s.amName || '').trim(); if (a) aset[a] = 1;
  });
  if (zSel) {
    var curZ = _dashZfm;
    zSel.innerHTML = '<option value="">All ZFM</option>' + Object.keys(zset).sort().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === curZ ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
    if (curZ && !zset[curZ]) { _dashZfm = ''; zSel.value = ''; }
  }
  if (aSel) {
    var curA = _dashAm;
    aSel.innerHTML = '<option value="">All AM</option>' + Object.keys(aset).sort().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === curA ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
    if (curA && !aset[curA]) { _dashAm = ''; aSel.value = ''; }
  }
}
/* v22 — Pending store extract shown only when a specific subject is selected */
var _pendRows = [];
function renderPendExtract(stores, subs, subjList, selSubj) {
  var hint = $('pendNoSubjHint'), wrap = $('pendExtractTableWrap');
  var nameEl = $('pendExtractSubjName'), cnt = $('pendExtractCount'), xlsBtn = $('btnPendExtractXls');
  // No survey selected — show hint, hide table
  if (!selSubj) {
    _pendRows = [];
    if (nameEl) { nameEl.textContent = 'select a subject'; nameEl.style.color = 'var(--amber)'; }
    if (hint) hint.style.display = 'block';
    if (wrap) wrap.style.display = 'none';
    if (cnt) cnt.style.display = 'none';
    if (xlsBtn) xlsBtn.style.display = 'none';
    return;
  }
  // build submitted set (non-rejected) for this subject
  var done = {};
  subs.forEach(function (o) {
    if (o.subjectId === selSubj.id && o.reviewStatus !== 'rejected') done[o.storeCode] = 1;
  });
  var zfmF = _dashZfm || '', amF = _dashAm || '';
  var rows = [];
  stores.forEach(function (s) {
    if (!s.code || !isStoreCode(s.code)) return;
    if (!subjInScope(selSubj, s.code)) return;
    if (done[s.code]) return;
    var zLab = (s.zfmName || s.zfmCode || '').trim();
    var aLab = (s.amName || '').trim();
    if (zfmF && zLab !== zfmF) return;
    if (amF && aLab !== amF) return;
    rows.push({ code: s.code, name: s.name || '', amName: s.amName || '', amEmail: s.amEmail || '', zfmName: zLab, city: s.city || '' });
  });
  rows.sort(function (a, b) { return (a.amName || '').localeCompare(b.amName || '') || (a.code || '').localeCompare(b.code || ''); });
  _pendRows = rows;
  if (nameEl) { nameEl.textContent = selSubj.name || selSubj.id; nameEl.style.color = rows.length ? 'var(--amber)' : 'var(--green)'; }
  if (cnt) { cnt.style.display = 'inline-flex'; cnt.textContent = rows.length ? (rows.length + ' pending') : 'All submitted'; cnt.className = 'badge ' + (rows.length ? 'badge-amber' : 'badge-green'); }
  if (xlsBtn) xlsBtn.style.display = rows.length ? 'inline-flex' : 'none';
  if (hint) hint.style.display = 'none';
  if (wrap) wrap.style.display = 'block';
  var body = $('pendExtractBody');
  if (!body) return;
  if (!rows.length) { body.innerHTML = '<tr><td colspan="7" class="text3" style="text-align:center;padding:18px">All in-scope stores have submitted this subject' + (zfmF || amF ? ' (for this filter)' : '') + '</td></tr>'; return; }
  body.innerHTML = rows.map(function (r, i) {
    return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(r.code) + '</b></td><td>' + esc(r.name) + '</td><td><b>' + esc(r.amName) + '</b></td><td class="small text2">' + esc(r.amEmail) + '</td><td>' + esc(r.zfmName) + '</td><td>' + esc(r.city) + '</td></tr>';
  }).join('');
}
function exportPendExtractXls() {
  if (typeof XLSX === 'undefined') { toast('Excel library not loaded'); return; }
  if (!_pendRows.length) { toast('No pending rows to export'); return; }
  var selSubj = _dashSubject ? (function () { var s = null; document.querySelectorAll('#dashSubject option').forEach(function (o) { if (o.value === _dashSubject) s = o.textContent; }); return s; })() : 'All';
  var aoa = [['#', 'Store Code', 'Store Name', 'AM Name', 'AM Email', 'ZFM', 'City', 'Subject', 'Status']];
  _pendRows.forEach(function (r, i) { aoa.push([i + 1, r.code, r.name, r.amName, r.amEmail, r.zfmName, r.city, selSubj || '', 'Pending']); });
  var wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 4 }, { wch: 10 }, { wch: 26 }, { wch: 22 }, { wch: 32 }, { wch: 20 }, { wch: 16 }, { wch: 28 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Pending Stores');
  XLSX.writeFile(wb, 'PendingStores_' + (selSubj || 'All').replace(/[^A-Za-z0-9_-]/g, '_') + '_' + toDateStr(new Date()) + '.xlsx');
  toast('Excel downloaded');
}

/* Dashboard question-wise summary — choice questions only (options as columns) */
function qInDashSummary(q) {
  return !!(q && q.type === 'choice');
}
function loadDashQuestionSummary(selSubj, storeMap) {
  var box = $('dashQSummary'), meta = $('dashQSumMeta');
  if (!box) return;
  if (!selSubj) {
    _dashQRows = []; _dashQDrill = {}; _dashQDetails = []; _dashQChoiceCols = [];
    box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Select a survey to load question summary</div><div class="small text3" style="margin-top:6px">Choice questions only — options as columns · Excel includes store details</div></div>';
    if (meta) meta.textContent = '';
    return;
  }
  if (selSubj.type !== 'data' || selSubj.dataMode === 'sysphy') {
    box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Question summary applies to data questionnaires</div></div>';
    if (meta) meta.textContent = selSubj.name || '';
    return;
  }
  var gen = ++_dashQLoadGen;
  if (!box.querySelector('table')) box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Loading question summary…</div></div>';
  var sid = selSubj.id;
  var needSubj = (selSubj.questions && selSubj.questions.length) ? Promise.resolve(selSubj) : db.collection('subjects').doc(sid).get().then(function (d) {
    if (!d.exists) return selSubj;
    var o = d.data(); o.id = d.id; return o;
  });
  Promise.all([
    needSubj,
    db.collection('submissions').where('subjectId', '==', sid).get()
  ]).then(function (res) {
    if (gen !== _dashQLoadGen) return;
    var subj = res[0] || selSubj;
    var stores = storeMap || _dashStoreMap || {};
    var zfmF = _dashZfm || '', amF = _dashAm || '';
    var subs = [];
    res[1].forEach(function (d) {
      var o = d.data(); if (o.type && o.type !== 'data') return; if (o.reviewStatus === 'rejected') return;
      o._id = d.id;
      var st = stores[o.storeCode] || {};
      var zLab = (st.zfmName || st.zfmCode || o.zfmName || o.zfmCode || '').trim();
      var aLab = (st.amName || o.amName || '').trim();
      if (zfmF && zLab !== zfmF) return;
      if (amF && aLab !== amF) return;
      o._zfm = zLab; o._am = aLab; o._storeName = st.name || o.storeName || '';
      o._inMaster = !!stores[o.storeCode];
      subs.push(o);
    });
    paintDashQuestionSummary(subj, subs);
  }).catch(function (e) {
    if (gen !== _dashQLoadGen) return;
    if (!box.querySelector('table')) box.innerHTML = '<div class="warn-box">Could not load question summary: ' + esc(e.message) + '</div>';
  });
}
function answerValuesForQ(a, q) {
  if (!a) return [];
  var v = a.value; if (v == null || v === '') return [];
  return [String(v).trim()];
}
function paintDashQuestionSummary(subj, subs) {
  var box = $('dashQSummary'), meta = $('dashQSumMeta');
  var qs = (subj.questions || []).map(function (q, qi) { return { q: q, qi: qi }; }).filter(function (x) { return qInDashSummary(x.q); });
  if (!qs.length) {
    box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No choice questions in this survey</div></div>';
    if (meta) meta.textContent = subj.name || '';
    _dashQRows = []; _dashQDrill = {}; _dashQDetails = []; _dashQChoiceCols = [];
    return;
  }
  var nStores = {};
  subs.forEach(function (o) { if (o.storeCode) nStores[o.storeCode] = 1; });
  var storeN = Object.keys(nStores).length;
  if (meta) meta.textContent = (subj.name || '') + ' · ' + storeN + ' store submission(s)' + (_dashZfm || _dashAm ? ' · filtered' : '');

  var optSet = {};
  qs.forEach(function (x) { (x.q.options || []).forEach(function (o) { optSet[String(o)] = 1; }); });
  var choiceCols = Object.keys(optSet).sort(function (a, b) { return a.localeCompare(b); });
  _dashQChoiceCols = choiceCols.slice();

  var drill = {}, details = [], choiceRows = [];

  qs.forEach(function (x) {
    var q = x.q, qi = x.qi;
    var counts = {}, storeByOpt = {};
    choiceCols.forEach(function (c) { counts[c] = 0; storeByOpt[c] = []; });
    counts['(blank)'] = 0; storeByOpt['(blank)'] = [];
    counts['(other)'] = 0; storeByOpt['(other)'] = [];
    subs.forEach(function (o) {
      var a = ansMapFromSub(o)[qi];
      var vals = answerValuesForQ(a, q);
      var ans = vals.length ? vals[0] : '';
      var key = !ans ? '(blank)' : (optSet[ans] ? ans : '(other)');
      counts[key] = (counts[key] || 0) + 1;
      storeByOpt[key].push({ storeCode: o.storeCode, storeName: o._storeName || o.storeName || '', amName: o._am || o.amName || '', zfmName: o._zfm || '', answer: ans || '(blank)', inMaster: !!o._inMaster });
      details.push({ storeCode: o.storeCode, storeName: o._storeName || o.storeName || '', amName: o._am || '', zfmName: o._zfm || '', qIdx: qi + 1, qLabel: q.label || ('Q' + (qi + 1)), qType: 'choice', answer: ans || '(blank)', inMaster: o._inMaster ? 'Y' : 'N' });
    });
    var row = { qIdx: qi, qLabel: q.label || ('Q' + (qi + 1)), qType: 'choice', counts: counts };
    choiceCols.concat(['(other)', '(blank)']).forEach(function (opt) {
      var gkey = qi + '||' + opt;
      drill[gkey] = { q: row.qLabel, qIdx: qi, option: opt, items: storeByOpt[opt] || [] };
    });
    choiceRows.push(row);
  });

  _dashQDrill = drill;
  _dashQDetails = details;
  _dashQRows = { choiceRows: choiceRows, choiceCols: choiceCols, storeN: storeN };

  function numBtn(n, gkey) {
    if (!n) return '<span style="color:var(--text3);font-weight:700">0</span>';
    return '<button type="button" class="ho-num-link dash-q-opt" data-gkey="' + esc(gkey) + '">' + n + '</button>';
  }

  var h = '';
  var showOther = choiceRows.some(function (r) { return (r.counts['(other)'] || 0) > 0; });
  h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Question</th>';
  choiceCols.forEach(function (c) { h += '<th>' + esc(c) + '</th>'; });
  if (showOther) h += '<th>(other)</th>';
  h += '<th>(blank)</th></tr></thead><tbody>';
  choiceRows.forEach(function (r) {
    h += '<tr><td>' + (r.qIdx + 1) + '</td><td>' + esc(r.qLabel) + '</td>';
    choiceCols.forEach(function (c) { h += '<td>' + numBtn(r.counts[c] || 0, r.qIdx + '||' + c) + '</td>'; });
    if (showOther) h += '<td>' + numBtn(r.counts['(other)'] || 0, r.qIdx + '||(other)') + '</td>';
    h += '<td>' + numBtn(r.counts['(blank)'] || 0, r.qIdx + '||(blank)') + '</td></tr>';
  });
  h += '</tbody></table></div>';
  if (!subs.length) {
    h = '<div class="empty" style="margin-bottom:10px"><div class="empty-i"></div><div class="empty-t">No submissions yet for this subject' + (_dashZfm || _dashAm ? ' (filter)' : '') + '</div></div>' + h;
  }
  box.innerHTML = h;
  box.querySelectorAll('.dash-q-opt').forEach(function (btn) {
    btn.addEventListener('click', function () { openDashQOptionDrill(this.getAttribute('data-gkey')); });
  });
}
function openDashQOptionDrill(gkey) {
  var g = _dashQDrill[gkey]; if (!g) { toast('Group not found — refresh Dashboard'); return; }
  var items = g.items || [];
  if ($('ovHoDrillTitle')) $('ovHoDrillTitle').textContent = (g.q || '') + ' · ' + (g.option || '') + ' (' + items.length + ')';
  var body = $('ovHoDrillBody'); if (!body) return;
  if (!items.length) { body.innerHTML = '<div class="empty"><div class="empty-t">No stores for this option</div></div>'; $('ovHoDrill').classList.add('show'); return; }
  var h = '<div class="info-box small" style="margin-bottom:10px">Stores for <b>' + esc(g.option) + '</b>. Red “not in master” means the store code was not in Store Master at load time.</div>';
  h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Store</th><th>Name</th><th>AM</th><th>ZFM</th><th>Answer</th><th>In Master</th></tr></thead><tbody>';
  items.slice().sort(function (a, b) { return (a.storeCode || '').localeCompare(b.storeCode || ''); }).forEach(function (x) {
    var master = x.inMaster !== false;
    h += '<tr><td class="mono"><b>' + esc(x.storeCode) + '</b></td><td>' + esc(x.storeName || '') + '</td><td>' + esc(x.amName || '—') + '</td><td>' + esc(x.zfmName || '—') + '</td><td>' + esc(x.answer || '') + '</td><td>' + (master ? '<span class="badge badge-green">Y</span>' : '<span class="badge badge-red">N</span>') + '</td></tr>';
  });
  h += '</tbody></table></div>';
  body.innerHTML = h;
  $('ovHoDrill').classList.add('show');
}
function exportDashQSumXls() {
  var pack = _dashQRows || {};
  var choiceRows = pack.choiceRows || [], cols = pack.choiceCols || [];
  var details = _dashQDetails || [];
  if (!choiceRows.length && !details.length) { toast('Nothing to export'); return; }
  var wb = XLSX.utils.book_new();
  if (choiceRows.length) {
    var showOther = choiceRows.some(function (r) { return (r.counts['(other)'] || 0) > 0; });
    var head = ['Q#', 'Question'].concat(cols);
    if (showOther) head.push('(other)');
    head.push('(blank)');
    var aoa = [head];
    choiceRows.forEach(function (r) {
      var row = [r.qIdx + 1, r.qLabel];
      cols.forEach(function (c) { row.push(r.counts[c] || 0); });
      if (showOther) row.push(r.counts['(other)'] || 0);
      row.push(r.counts['(blank)'] || 0);
      aoa.push(row);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Choice_Summary');
  }
  var aoa3 = [['Store', 'Store Name', 'AM', 'ZFM', 'Q#', 'Question', 'Type', 'Answer', 'In Master']];
  details.slice().sort(function (a, b) { return (a.storeCode || '').localeCompare(b.storeCode || '') || (a.qIdx - b.qIdx); })
    .forEach(function (d) { aoa3.push([d.storeCode, d.storeName, d.amName, d.zfmName, d.qIdx, d.qLabel, d.qType, d.answer, d.inMaster]); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa3), 'Details');
  XLSX.writeFile(wb, 'Dash_Question_Summary_' + toDateStr(new Date()) + '.xlsx');
  toast('Excel downloaded (summary + details)');
}
function snapDashQSummary() {
  var src = $('dashQSummary'); if (!src || !src.querySelector('table')) { toast('Load question summary first'); return; }
  if (typeof html2canvas !== 'function') { toast('Snapshot tool still loading…'); return; }
  loader(true, 'Capturing HD…');
  var meta = ($('dashQSumMeta') && $('dashQSumMeta').textContent) || '';
  var wrap = document.createElement('div');
  // Full opacity required (html2canvas copies opacity → washout). Park under loader overlay.
  wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:1;pointer-events:none;background:#ffffff;padding:36px 40px;display:inline-block;font-family:Roboto,Arial,sans-serif;color:#222;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision';
  wrap.innerHTML = '<div style="font-weight:800;font-size:26px;color:#1565C0;letter-spacing:.2px">VMM Exec Check — Question-wise Summary</div>' +
    '<div style="font-size:15px;color:#555;margin:8px 0 18px">' + esc(meta) + ' · ' + esc(new Date().toLocaleString('en-IN')) + '</div>' +
    '<div id="dashQSnapHost"></div>';
  document.body.appendChild(wrap);
  var host = wrap.querySelector('#dashQSnapHost'); host.innerHTML = src.innerHTML;
  host.querySelectorAll('button.ho-num-link').forEach(function (b) {
    var sp = document.createElement('span'); sp.textContent = b.textContent; sp.style.cssText = 'font-weight:800;color:#1565C0;font-size:18px';
    b.parentNode.replaceChild(sp, b);
  });
  var tw = host.querySelector('.tbl-wrap'); if (tw) { tw.style.overflow = 'visible'; tw.style.maxWidth = 'none'; tw.style.width = 'auto'; }
  host.querySelectorAll('table').forEach(function (tbl) {
    tbl.style.fontSize = '18px'; tbl.style.borderCollapse = 'collapse';
    tbl.querySelectorAll('th,td').forEach(function (c) { c.style.padding = '13px 16px'; c.style.border = '1px solid #cfd8dc'; c.style.whiteSpace = 'nowrap'; c.style.fontSize = '18px'; c.style.lineHeight = '1.45'; });
    tbl.querySelectorAll('th').forEach(function (c) { c.style.background = '#1565C0'; c.style.color = '#fff'; c.style.fontWeight = '700'; c.style.fontSize = '17px'; });
  });
  void wrap.offsetHeight;
  var W = Math.max(wrap.scrollWidth, wrap.offsetWidth, 900), H = Math.max(wrap.scrollHeight, wrap.offsetHeight, 300);
  var sc = typeof snapBestScale === 'function' ? snapBestScale(W, H, 4) : 3;
  html2canvas(wrap, { backgroundColor: '#ffffff', scale: sc, useCORS: true, allowTaint: true, logging: false, width: W, height: H, windowWidth: W, windowHeight: H, scrollX: 0, scrollY: 0, imageTimeout: 0 }).then(function (canvas) {
    try { document.body.removeChild(wrap); } catch (x) { } loader(false);
    canvas.toBlob(function (blob) {
      if (typeof deliverHdPng === 'function') deliverHdPng(blob, 'VMM_Dash_Q_Summary_HD_' + toDateStr(new Date()) + '.png', true);
      else dlBlob(blob, 'VMM_Dash_Q_Summary_HD_' + toDateStr(new Date()) + '.png');
    }, 'image/png');
  }).catch(function (e) { try { document.body.removeChild(wrap); } catch (x) { } loader(false); toast('Capture failed: ' + e.message); });
}

/* ==========================================================================
   v42 — ZM → AM → STORE DRILL-DOWN (replaces the flat ZFM/AM table)
   View by ◉ZM ○AM ○Store · Show ◉All ○Pending/re-do only. Built from data
   the dashboard already loaded (no extra reads). Excel = current view + a
   full store list sheet.
   ========================================================================== */
var _dashDrill = null, _drillView = 'zm', _drillShow = 'all', _drillOpen = {};
var DRILL_ST = { notsub: ['Not submitted', 'dr-no'], redo: ['Re-do', 'dr-redo'], rejected: ['Rejected', 'dr-redo'], ampend: ['AM to validate', 'dr-amp'], review: ['Reviewer to check', 'dr-amp'], validated: ['Submitted · AM validated', 'dr-ok'], submitted: ['Submitted', 'dr-ok'] };
function buildDrill(stores, subs, subjById, selSubj, mode) {
  var latest = {}, cnt = {};
  subs.forEach(function (o) {
    if (mode === 'pic' && o.type !== 'pic') return; if (mode === 'data' && o.type === 'pic') return;
    cnt[o.storeCode] = (cnt[o.storeCode] || 0) + 1;
    var p = latest[o.storeCode]; if (!p || String(o.ts || '') > String(p.ts || '')) latest[o.storeCode] = o;
  });
  var rows = stores.map(function (s) {
    var o = latest[s.code], st;
    if (!o) st = 'notsub';
    else if (o.reviewStatus === 'rejected') st = 'rejected';
    else if (o.amStatus === 'redo') st = 'redo';
    else if (amValOn(subjById[o.subjectId])) st = o.amStatus === 'validated' ? 'validated' : 'ampend';
    else if (o.type === 'pic' && (o.reviewStatus || 'pending') === 'pending') st = 'review';
    else st = 'submitted';
    return { code: s.code, name: s.name || s.storeName || '', zm: zfmLabel(s) || '(unmapped)', am: amLabel(s) || '(unmapped)', amCode: String(s.amCode || ''), st: st, ts: (o && o.ts) || '', remark: (o && (o.amRemark || o.reviewRemark)) || '', n: cnt[s.code] || 0, subj: (o && o.subjectName) || '' };
  });
  return { rows: rows, subj: selSubj };
}
function drillAgg(rows) {
  var a = { stores: rows.length, recd: 0, pend: 0, redo: 0, val: 0, ampend: 0 };
  rows.forEach(function (r) { if (r.st === 'notsub') a.pend++; else a.recd++; if (r.st === 'redo' || r.st === 'rejected') a.redo++; if (r.st === 'validated') a.val++; if (r.st === 'ampend') a.ampend++; });
  return a;
}
function drillIsPend(r) { return r.st === 'notsub' || r.st === 'redo' || r.st === 'rejected'; }
function drillRowsNow() { var rows = (_dashDrill && _dashDrill.rows) || []; return _drillShow === 'pend' ? rows.filter(drillIsPend) : rows; }
function drillGroup(rows, key) { var g = {}; rows.forEach(function (r) { (g[r[key]] = g[r[key]] || []).push(r); }); return g; }
function drillBar(a) { var p = pct(a.recd, a.stores); return '<div class="dr-bar"><i style="width:' + p + '%;background:' + (p >= 90 ? 'var(--green)' : (p >= 60 ? 'var(--amber)' : 'var(--red)')) + '"></i></div><span class="dr-pct">' + p + '%</span>'; }
function drillCells(a) {
  return '<td>' + a.stores + '</td><td>' + a.recd + '</td><td class="' + (a.pend ? 'pend' : '') + '">' + a.pend + '</td><td class="' + (a.redo ? 'pend' : '') + '">' + a.redo + '</td>' + (_dashShowAmVal ? '<td>' + a.val + (a.ampend ? '<span class="small text3"> · ' + a.ampend + ' to do</span>' : '') + '</td>' : '') + '<td class="dr-prog">' + drillBar(a) + '</td>';
}
function drillStoreRow(r, indent) {
  var s = DRILL_ST[r.st] || ['', ''];
  return '<tr class="dr-st"><td class="l" style="padding-left:' + (indent * 22 + 10) + 'px"><b>' + esc(r.code) + '</b> <span class="small text2">' + esc(r.name) + '</span>' + (_drillView === 'store' ? '<div class="small text3">' + esc(r.zm) + ' · ' + esc(r.am) + '</div>' : '') + '</td><td colspan="' + (_dashShowAmVal ? 5 : 4) + '"><span class="dr-chip ' + s[1] + '">' + s[0] + '</span>' + (r.ts ? ' <span class="small text3">' + esc(fmtWhen(r.ts)) + '</span>' : '') + (r.remark && (r.st === 'redo' || r.st === 'rejected') ? ' <span class="small" style="color:var(--red)">“' + esc(r.remark) + '”</span>' : '') + '</td><td></td></tr>';
}
function renderAMSummary() {
  var box = $('amSummary'); if (!box) return;
  if (!_dashDrill) return;
  var rows = drillRowsNow();
  var ctl = '<div class="dr-ctl"><span class="qradio">View by <label><input type="radio" name="drView" value="zm"' + (_drillView === 'zm' ? ' checked' : '') + '> ZM</label><label><input type="radio" name="drView" value="am"' + (_drillView === 'am' ? ' checked' : '') + '> AM</label><label><input type="radio" name="drView" value="store"' + (_drillView === 'store' ? ' checked' : '') + '> Store</label></span>' +
    '<span class="qradio">Show <label><input type="radio" name="drShow" value="all"' + (_drillShow === 'all' ? ' checked' : '') + '> All</label><label><input type="radio" name="drShow" value="pend"' + (_drillShow === 'pend' ? ' checked' : '') + '> Pending / re-do only</label></span>' +
    (_dashDrill.subj ? '<button type="button" class="btn btn-sm btn-pink" id="btnDrRemind">Remind pending</button>' : '') + '</div>';
  if (!rows.length) { box.innerHTML = ctl + '<div class="empty"><div class="empty-i">' + (_drillShow === 'pend' ? '' : '') + '</div><div class="empty-t">' + (_drillShow === 'pend' ? 'Nothing pending — all stores submitted' : 'No stores for this filter') + '</div></div>'; drillWire(); return; }
  var nameH = _drillView === 'zm' ? 'ZM → AM → Store' : (_drillView === 'am' ? 'AM → Store' : 'Store');
  var head = '<div class="tbl-wrap"><table class="amsum drill"><thead><tr><th class="grp l">' + nameH + '</th><th>Stores</th><th>Received</th><th>Pending</th><th>Re-do</th>' + (_dashShowAmVal ? '<th>AM validated</th>' : '') + '<th>Progress</th></tr></thead><tbody>';
  var body = '', all = drillAgg((_dashDrill.rows || []).filter(function (r) { return _drillShow === 'all' || drillIsPend(r); }));
  var tog = function (k, open) { return '<span class="dr-tog">' + (open ? '▾' : '▸') + '</span>'; };
  var amBlock = function (list, prefix, indent) {
    var g = drillGroup(list, 'am'), out = '';
    Object.keys(g).sort().forEach(function (am) {
      var k = prefix + '|' + am, open = !!_drillOpen[k], a = drillAgg(g[am]);
      out += '<tr class="dr-am" data-k="' + esc(k) + '"><td class="l" style="padding-left:' + (indent * 22 + 10) + 'px">' + tog(k, open) + ' ' + esc(am) + '</td>' + drillCells(a) + '</tr>';
      if (open) g[am].sort(function (x, y) { return (drillIsPend(y) - drillIsPend(x)) || x.code.localeCompare(y.code); }).forEach(function (r) { out += drillStoreRow(r, indent + 1); });
    });
    return out;
  };
  if (_drillView === 'zm') {
    var gz = drillGroup(rows, 'zm');
    Object.keys(gz).sort().forEach(function (z) {
      var k = 'Z|' + z, open = !!_drillOpen[k], a = drillAgg(gz[z]);
      body += '<tr class="dr-zm" data-k="' + esc(k) + '"><td class="l">' + tog(k, open) + ' <b>' + esc(z) + '</b></td>' + drillCells(a) + '</tr>';
      if (open) body += amBlock(gz[z], k, 1);
    });
  } else if (_drillView === 'am') body = amBlock(rows, 'A', 0);
  else rows.slice().sort(function (x, y) { return (drillIsPend(y) - drillIsPend(x)) || x.zm.localeCompare(y.zm) || x.am.localeCompare(y.am) || x.code.localeCompare(y.code); }).forEach(function (r) { body += drillStoreRow(r, 0); });
  var grand = '<tr class="grand"><td class="l">GRAND TOTAL</td>' + drillCells(all) + '</tr>';
  box.innerHTML = ctl + head + grand + body + '</tbody></table></div><div class="small text3" style="margin-top:6px">Tip: click a ZM or AM row to open it.</div>';
  drillWire();
}
function drillWire() {
  var box = $('amSummary');
  box.querySelectorAll('input[name="drView"]').forEach(function (r) { r.addEventListener('change', function () { _drillView = this.value; renderAMSummary(); }); });
  box.querySelectorAll('input[name="drShow"]').forEach(function (r) { r.addEventListener('change', function () { _drillShow = this.value; _dashView.pendingOnly = this.value === 'pend'; renderAMSummary(); }); });
  box.querySelectorAll('tr[data-k]').forEach(function (tr) { tr.addEventListener('click', function () { var k = this.getAttribute('data-k'); _drillOpen[k] = !_drillOpen[k]; renderAMSummary(); }); });
  var rb = $('btnDrRemind'); if (rb) rb.addEventListener('click', function () {
    var sj = _dashDrill.subj, pend = (_dashDrill.rows || []).filter(drillIsPend).map(function (r) { return r.code; });
    if (!pend.length) { toast('No pending stores '); return; }
    if (!confirm('Send a reminder for "' + sj.name + '" to ' + pend.length + ' pending / re-do store(s) in this view?')) return;
    alSend({ title: 'Reminder: ' + (sj.name || 'survey'), body: 'Your store has not completed this yet (or AM asked for a re-do). Please complete it now.', target: { mode: 'list', roles: ['store'], stores: pend, label: pend.length + ' pending store(s)' }, urgent: false, kind: 'reminder', subjectId: sj.id });
  });
}
function exportAMSummaryXls() {
  if (typeof XLSX === 'undefined') { toast('Excel library not loaded — check your internet'); return; }
  if (!_dashDrill) { toast('Open Dashboard first'); return; }
  var rows = drillRowsNow(), sumHead = ['Level', 'ZM', 'AM', 'Stores', 'Received', 'Pending', 'Re-do', 'AM validated', 'AM to validate', 'Received %'];
  var line = function (lv, z, am, a) { return [lv, z, am, a.stores, a.recd, a.pend, a.redo, a.val, a.ampend, pct(a.recd, a.stores) + '%']; };
  var sum = [sumHead, line('GRAND TOTAL', '', '', drillAgg(rows))];
  var gz = drillGroup(rows, 'zm');
  Object.keys(gz).sort().forEach(function (z) {
    if (_drillView !== 'am') sum.push(line('ZM', z, '', drillAgg(gz[z])));
    var ga = drillGroup(gz[z], 'am'); Object.keys(ga).sort().forEach(function (am) { sum.push(line('AM', z, am, drillAgg(ga[am]))); });
  });
  var st = [['ZM', 'AM', 'Store Code', 'Store Name', 'Status', 'Last submitted', 'Remark (re-do / reject)', 'Submissions']].concat(rows.slice().sort(function (x, y) { return x.zm.localeCompare(y.zm) || x.am.localeCompare(y.am) || x.code.localeCompare(y.code); }).map(function (r) { return [r.zm, r.am, r.code, r.name, (DRILL_ST[r.st] || [r.st])[0], r.ts ? fmtWhen(r.ts) : '', r.remark, r.n]; }));
  var wb = XLSX.utils.book_new();
  [['Summary', sum], ['Stores', st]].forEach(function (p) { var ws = XLSX.utils.aoa_to_sheet(p[1]); ws['!cols'] = p[1][0].map(function () { return { wch: 18 }; }); XLSX.utils.book_append_sheet(wb, ws, p[0]); });
  var nm = (_dashDrill.subj ? expSafe(_dashDrill.subj.name) : 'All_surveys') + '_' + (_drillShow === 'pend' ? 'pending_' : '') + 'ZM_AM_Store_' + toDateStr(new Date()) + '.xlsx';
  xlsxBytes(wb).then(function (u8) { downloadBlob(new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nm); toast('Excel downloaded'); });
}

function dlBlob(blob, fname) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 6000); toast('Image downloaded'); }
/* HD PNG deliver: always download full-res (clipboard/WhatsApp compresses and blurs). */
function deliverHdPng(blob, fname, alsoCopy) {
  if (!blob) { toast('Snapshot failed'); return; }
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 6000);
  if (!alsoCopy) { toast('HD PNG downloaded'); return; }
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () {
        toast('HD PNG downloaded (+ copied). Share the file for sharp text.');
      }).catch(function () { toast('HD PNG downloaded'); });
      return;
    }
  } catch (e) { }
  toast('HD PNG downloaded');
}
/* Pick highest scale that stays under browser canvas limits (avoids soft/downscaled captures). */
function snapBestScale(W, H, prefer) {
  var maxSide = 8192, maxArea = 68000000, sc = prefer || 4;
  while (sc > 1.5) {
    if (W * sc <= maxSide && H * sc <= maxSide && W * H * sc * sc <= maxArea) return Math.round(sc * 100) / 100;
    sc -= 0.25;
  }
  return 1.5;
}
function snapSummary() {
  var src = $('amSummary'); if (!src || !src.querySelector('table')) { toast('Open Dashboard first to build the summary'); return; }
  if (typeof html2canvas !== 'function') { toast('Snapshot tool still loading…'); return; }
  loader(true, 'Capturing HD…');
  var meta = ($('amSumMeta') && $('amSumMeta').textContent) || '';
  var wrap = document.createElement('div');
  // Full opacity required (html2canvas copies opacity → washout/blank). Park under loader overlay.
  wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:1;pointer-events:none;background:#ffffff;padding:40px 44px;display:inline-block;font-family:Roboto,Arial,sans-serif;color:#222;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision';
  wrap.innerHTML = '<div style="font-weight:800;font-size:28px;color:#1565C0;letter-spacing:.2px;line-height:1.25">VMM Execution — ZFM → AM Compliance</div>' +
    '<div style="font-size:16px;color:#555;margin:10px 0 22px;line-height:1.4">' + esc(meta) + ' · ' + esc(new Date().toLocaleString('en-IN')) + '</div>' +
    '<div id="snapTblHost"></div>';
  document.body.appendChild(wrap);
  var host = wrap.querySelector('#snapTblHost'); host.innerHTML = src.innerHTML;
  var tw = host.querySelector('.tbl-wrap'); if (tw) { tw.style.overflow = 'visible'; tw.style.maxWidth = 'none'; tw.style.width = 'auto'; }
  var tbl = host.querySelector('table');
  if (tbl) {
    tbl.classList.remove('amsum'); // avoid page CSS (13–14px) fighting capture styles
    tbl.style.cssText = 'border-collapse:collapse;width:auto;font-size:18px;font-family:Roboto,Arial,sans-serif';
    tbl.querySelectorAll('th,td').forEach(function (c) {
      c.style.padding = '14px 18px';
      c.style.border = '1px solid #cfd8dc';
      c.style.whiteSpace = 'nowrap';
      c.style.fontSize = '18px';
      c.style.lineHeight = '1.45';
      c.style.letterSpacing = '0';
      c.style.fontFamily = 'Roboto,Arial,sans-serif';
      c.style.webkitFontSmoothing = 'antialiased';
    });
    tbl.querySelectorAll('th').forEach(function (c) {
      c.style.background = c.classList.contains('grp') ? '#1565C0' : (c.classList.contains('valok') ? '#33691E' : '#0D47A1');
      c.style.color = '#fff'; c.style.fontWeight = '700'; c.style.fontSize = '17px';
    });
    tbl.querySelectorAll('td.pend, td.valpend, td.valwarn').forEach(function (c) { c.style.color = '#C62828'; c.style.fontWeight = '700'; c.style.background = c.closest('tr.grand') ? '#0D47A1' : (c.closest('tr.zfm-sub') ? '#E3F2FD' : '#ffffff'); });
    tbl.querySelectorAll('td.valok').forEach(function (c) { c.style.color = '#1B5E20'; c.style.fontWeight = '700'; c.style.background = c.closest('tr.grand') ? '#0D47A1' : (c.closest('tr.zfm-sub') ? '#E3F2FD' : '#ffffff'); });
    tbl.querySelectorAll('tr.grand td.pend, tr.grand td.valpend, tr.grand td.valwarn').forEach(function (c) { c.style.color = '#FFCDD2'; });
    tbl.querySelectorAll('tr.grand td.valok').forEach(function (c) { c.style.color = '#C8E6C9'; });
    tbl.querySelectorAll('tr.zfm-sub td').forEach(function (c) { c.style.background = '#E3F2FD'; c.style.fontWeight = '700'; c.style.color = '#0D47A1'; });
    tbl.querySelectorAll('tr.grand td').forEach(function (c) { if (!c.classList.contains('pend') && !c.classList.contains('valok') && !c.classList.contains('valpend') && !c.classList.contains('valwarn')) { c.style.background = '#0D47A1'; c.style.color = '#fff'; } c.style.fontWeight = '700'; });
  }
  // Force layout before measure
  void wrap.offsetHeight;
  var W = Math.max(wrap.scrollWidth, wrap.offsetWidth, 1100);
  var H = Math.max(wrap.scrollHeight, wrap.offsetHeight, 400);
  var sc = snapBestScale(W, H, 4);
  html2canvas(wrap, {
    backgroundColor: '#ffffff',
    scale: sc,
    useCORS: true,
    allowTaint: true,
    logging: false,
    width: W,
    height: H,
    windowWidth: W,
    windowHeight: H,
    scrollX: 0,
    scrollY: 0,
    imageTimeout: 0,
    onclone: function (doc) {
      var el = doc.getElementById('snapTblHost');
      if (!el) return;
      el.querySelectorAll('th,td').forEach(function (c) {
        c.style.fontSize = c.tagName === 'TH' ? '17px' : '18px';
        c.style.webkitFontSmoothing = 'antialiased';
      });
    }
  }).then(function (canvas) {
    try { document.body.removeChild(wrap); } catch (x) { }
    loader(false);
    // Prefer lossless PNG; never JPEG (WhatsApp paste path already softens clipboard images)
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        deliverHdPng(blob, 'VMM_Exec_AM_Summary_HD_' + toDateStr(new Date()) + '.png', true);
      }, 'image/png');
    } else {
      var data = canvas.toDataURL('image/png');
      var a = document.createElement('a'); a.href = data; a.download = 'VMM_Exec_AM_Summary_HD_' + toDateStr(new Date()) + '.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      toast('HD PNG downloaded');
    }
  }).catch(function (e) { try { document.body.removeChild(wrap); } catch (x) { } loader(false); toast('Capture failed: ' + e.message); });
}
function drawBar(id, label, labels, data, color) { var c = $(id); if (!c || typeof Chart === 'undefined') return; if (_charts[id]) _charts[id].destroy(); if (!labels.length) { c.getContext('2d').clearRect(0, 0, c.width, c.height); return; } _charts[id] = new Chart(c.getContext('2d'), { type: 'bar', data: { labels: labels, datasets: [{ label: label, data: data, backgroundColor: color }] }, options: { responsive: true, plugins: { legend: { display: false }, title: { display: true, text: label } }, scales: { y: { beginAtZero: true } } } }); }
