/* Execution Check v1.0 — submissions */
'use strict';
function renderSubmissions() {
  _subFilter.date = '';
  if ($('subDate')) $('subDate').value = '';
  var cached = _subAll.length > 0;
  if (cached) applySubFilters();
  else if ($('subTable')) $('subTable').innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Loading submissions…</div></div>';
  loadActiveSubjectMap(function (subjMap) {
    /* Default DB subject → latest active survey */
    if (!_subSubjectUserSet && !_subFilter.subjectId) {
      var latest = latestActiveSubject(subjMap, true);
      if (latest) {
        _subFilter.subjectId = latest.id;
        _subFilter.subject = latest.name || latest.id;
      }
    }
    var sid = _subFilter.subjectId || '';
    if (!sid && _subFilter.subject && subjMap) {
      Object.keys(subjMap).forEach(function (id) {
        if ((subjMap[id].name || '') === _subFilter.subject) sid = id;
      });
      _subFilter.subjectId = sid;
    }
    loadStoreCache(function (stores) {
      _subStoreMap = stores || {};
      loadSubsLight(function (arr) {
        if (!arr.length && !cached && !sid) {
          if ($('subTable')) $('subTable').innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Pick a survey filter above</div><div class="small text3" style="margin-top:6px">Full “all submissions” download is disabled to keep the portal fast</div></div>';
          renderSubPending(null, []);
          return;
        }
        /* Prefer fresh data; fall back to cache if empty result during live use */
        if (arr.length || !cached) {
          _subRows = {}; _subAll = arr.slice();
          _subAll.forEach(function (o) { _subRows[o._id] = o; });
          _subAll.sort(function (a, b) { return (b.ts || '').localeCompare(a.ts || ''); });
        }
        applySubFilters();
        var selSubj = sid && subjMap[sid] ? subjMap[sid] : null;
        renderSubPending(selSubj, _subAll);
      }, !cached, sid);
    });
  });
}
function subStatusOf(o) { return o.reviewStatus ? o.reviewStatus : (o.type === 'pic' ? 'pending' : 'submitted'); }
/* v24 — AM validation cell / export values */
function amValYesNo(o) { return o.amStatus === 'validated' ? 'YES' : (o.amStatus === 'redo' ? 'RE-DO SENT' : 'NO'); }
function amCellHtml(o) {
  if (o.amStatus === 'validated') return '<span class="badge badge-green">✓ ' + esc(o.amAction || 'All ok') + '</span>' + (o.amValidatedBy ? '<div class="small text3">' + esc(o.amValidatedBy) + '</div>' : '');
  if (o.amStatus === 'redo') return '<span class="badge badge-red">Re-do</span>' + (o.amRemark ? '<div class="small" style="color:var(--red)">' + esc(o.amRemark) + '</div>' : '');
  return '<span class="badge badge-gray">pending</span>';
}
function subStoreMeta(o) {
  var st = (_subStoreMap && o.storeCode && _subStoreMap[o.storeCode]) || {};
  return {
    zfm: (st.zfmName || st.zfmCode || o.zfmName || o.zfmCode || '').trim(),
    am: (st.amName || o.amName || '').trim()
  };
}
function filteredSubs() {
  var q = (_subFilter.q || '').toLowerCase();
  return _subAll.filter(function (o) {
    if (_subFilter.type !== 'all' && o.type !== _subFilter.type) return false;
    if (_subFilter.status !== 'all' && subStatusOf(o) !== _subFilter.status) return false;
    if (_subFilter.subjectId && o.subjectId !== _subFilter.subjectId) return false;
    if (!_subFilter.subjectId && _subFilter.subject && (o.subjectName || '') !== _subFilter.subject) return false;
    if (_subFilter.date && (!o.ts || toDateStr(new Date(o.ts)) !== _subFilter.date)) return false;
    var meta = subStoreMeta(o);
    if (_subFilter.zfm && meta.zfm !== _subFilter.zfm) return false;
    if (_subFilter.am && meta.am !== _subFilter.am) return false;
    if (q && ((o.storeCode || '') + ' ' + (o.subjectName || '') + ' ' + (o.amName || '') + ' ' + (o.empName || '') + ' ' + meta.zfm).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}
var _subSel = {};
function populateSubSubjects(subjMap) {
  var sel = $('subSubject'); if (!sel) return;
  var list = [];
  if (subjMap) {
    list = Object.keys(subjMap).map(function (id) { return subjMap[id]; })
      .sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || (a.name || '').localeCompare(b.name || ''); });
  } else {
    var names = {}; _subAll.forEach(function (o) { if (o.subjectName) names[o.subjectName] = o.subjectId || ''; });
    list = Object.keys(names).sort().map(function (n) { return { id: names[n], name: n }; });
  }
  var sig = list.map(function (s) { return s.id || s.name; }).join('|') + '::' + (_subFilter.subjectId || _subFilter.subject || '');
  if (sel.getAttribute('data-sig') === sig) return;
  sel.setAttribute('data-sig', sig);
  var curId = _subFilter.subjectId, curName = _subFilter.subject;
  sel.innerHTML = '<option value="">All surveys</option>' + list.map(function (s) {
    var selected = (curId && s.id === curId) || (!curId && curName && (s.name || '') === curName);
    return '<option value="' + esc(s.id || s.name) + '" data-name="' + esc(s.name || s.id) + '"' + (selected ? ' selected' : '') + '>' + esc(s.name || s.id) + '</option>';
  }).join('');
}
function populateSubZfmAm() {
  var zSel = $('subZfm'), aSel = $('subAm');
  if (!zSel && !aSel) return;
  var zset = {}, aset = {};
  var stores = _subStoreMap || {};
  Object.keys(stores).forEach(function (code) {
    var s = stores[code];
    var z = (s.zfmName || s.zfmCode || '').trim(); if (z) zset[z] = 1;
    var a = (s.amName || '').trim(); if (a) aset[a] = 1;
  });
  /* Also from submissions in case store master incomplete */
  _subAll.forEach(function (o) {
    var m = subStoreMeta(o);
    if (m.zfm) zset[m.zfm] = 1;
    if (m.am) aset[m.am] = 1;
  });
  if (zSel) {
    var curZ = _subFilter.zfm;
    zSel.innerHTML = '<option value="">All ZFM</option>' + Object.keys(zset).sort().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === curZ ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
  }
  if (aSel) {
    var curA = _subFilter.am;
    aSel.innerHTML = '<option value="">All AM</option>' + Object.keys(aset).sort().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === curA ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
  }
}
function renderSubPending(selSubj, subs) {
  var hint = $('subPendNoSubj'), wrap = $('subPendTableWrap');
  var cnt = $('subPendCount'), xlsBtn = $('btnSubPendXls'), body = $('subPendBodyRows');
  if (!selSubj) {
    _subPendRows = [];
    if (hint) hint.style.display = 'block';
    if (wrap) wrap.style.display = 'none';
    if (cnt) cnt.style.display = 'none';
    if (xlsBtn) xlsBtn.style.display = 'none';
    return;
  }
  var done = {};
  (subs || []).forEach(function (o) {
    if (o.subjectId === selSubj.id && o.reviewStatus !== 'rejected') done[o.storeCode] = 1;
  });
  var zfmF = _subFilter.zfm || '', amF = _subFilter.am || '';
  var rows = [];
  Object.keys(_subStoreMap || {}).forEach(function (code) {
    var s = _subStoreMap[code];
    if (!s || !s.code || !isStoreCode(s.code)) return;
    if (!subjInScope(selSubj, s.code)) return;
    if (done[s.code]) return;
    var zLab = (s.zfmName || s.zfmCode || '').trim();
    var aLab = (s.amName || '').trim();
    if (zfmF && zLab !== zfmF) return;
    if (amF && aLab !== amF) return;
    rows.push({ code: s.code, name: s.name || '', amName: s.amName || '', amEmail: s.amEmail || '', zfmName: zLab, city: s.city || '' });
  });
  rows.sort(function (a, b) { return (a.amName || '').localeCompare(b.amName || '') || (a.code || '').localeCompare(b.code || ''); });
  _subPendRows = rows;
  if (hint) hint.style.display = 'none';
  if (wrap) wrap.style.display = 'block';
  if (cnt) { cnt.style.display = 'inline-flex'; cnt.textContent = rows.length ? (rows.length + ' pending') : 'All submitted'; cnt.className = 'badge ' + (rows.length ? 'badge-amber' : 'badge-green'); }
  if (xlsBtn) xlsBtn.style.display = rows.length ? 'inline-flex' : 'none';
  if (!body) return;
  if (!rows.length) { body.innerHTML = '<tr><td colspan="7" class="text3" style="text-align:center;padding:18px">All in-scope stores have submitted' + (zfmF || amF ? ' (for this AM/ZFM filter)' : '') + '</td></tr>'; return; }
  body.innerHTML = rows.map(function (r, i) {
    return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(r.code) + '</b></td><td>' + esc(r.name) + '</td><td><b>' + esc(r.amName) + '</b></td><td class="small text2">' + esc(r.amEmail) + '</td><td>' + esc(r.zfmName) + '</td><td>' + esc(r.city) + '</td></tr>';
  }).join('');
}
function exportSubPendXls() {
  if (typeof XLSX === 'undefined') { toast('Excel library not loaded'); return; }
  if (!_subPendRows.length) { toast('No pending rows to export'); return; }
  var aoa = [['#', 'Store Code', 'Store Name', 'AM Name', 'AM Email', 'ZFM', 'City', 'Subject', 'Status']];
  _subPendRows.forEach(function (r, i) { aoa.push([i + 1, r.code, r.name, r.amName, r.amEmail, r.zfmName, r.city, _subFilter.subject || '', 'Pending']); });
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Pending Stores');
  XLSX.writeFile(wb, 'DB_PendingStores_' + (_subFilter.subject || 'All').replace(/[^A-Za-z0-9_-]/g, '_') + '_' + toDateStr(new Date()) + '.xlsx');
  toast('Excel downloaded');
}
function applySubFilters() {
  populateSubSubjects(_subjActiveCache);
  populateSubZfmAm();
  var box = $('subTable'), rows = filteredSubs();
  var nPic = 0, nData = 0, nPend = 0, nDone = 0, nRej = 0;
  _subAll.forEach(function (o) { var s = subStatusOf(o); if (o.type === 'pic') nPic++; else nData++; if (s === 'pending') nPend++; else if (s === 'approved') nDone++; else if (s === 'rejected') nRej++; });
  if ($('subMeta')) $('subMeta').textContent = _subAll.length + ' total · ' + nPic + ' pic · ' + nData + ' data · ' + nPend + ' pending · ' + nDone + ' done · ' + nRej + ' rejected · showing ' + rows.length;
  if (!_subAll.length) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No submissions yet</div></div>'; }
  else if (!rows.length) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No submissions match this filter</div></div>'; }
  else {
  // prune selection to currently-visible rows
  var vis = {}; rows.forEach(function (o) { vis[o._id] = 1; }); Object.keys(_subSel).forEach(function (k) { if (!vis[k]) delete _subSel[k]; });
  var selCount = Object.keys(_subSel).length;
  var bar = '<div class="flex gap wrap" style="align-items:center;margin-bottom:8px">' +
    '<label class="flex center gap small"><input type="checkbox" id="subSelAll"> <b>Select all (' + rows.length + ')</b></label>' +
    '<span class="small text2" id="subSelInfo">' + (selCount ? selCount + ' selected' : '') + '</span><div style="flex:1"></div>' +
    '<button class="btn btn-sm btn-red" id="btnSubDelSel"' + (selCount ? '' : ' disabled style="opacity:.5"') + '>Delete selected</button>' +
    '<button class="btn btn-sm btn-outline" id="btnSubClearSel">Clear</button></div>';
  var html = bar + '<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Store</th><th>Type</th><th>By</th><th>Status</th><th>AM Validation</th><th>Gate</th><th>When</th><th>Action</th></tr></thead><tbody>';
  rows.forEach(function (o) {
    var status = subStatusOf(o);
    var bc = status === 'approved' ? 'badge-green' : status === 'rejected' ? 'badge-red' : status === 'submitted' ? 'badge-blue' : 'badge-amber';
    var picN = (o.pics && o.pics.length) ? o.pics.length : (o.pic ? 1 : 0);
    var typeCell = o.type === 'pic' ? ('Pic' + (picN > 1 ? ' ×' + picN : '')) : ('Data · ' + (o.dataMode === 'sysphy' ? 'Sys/Phy' : 'Raw'));
    var act = '<button class="btn btn-xs btn-blue" data-view="' + esc(o._id) + '">View</button>';
    if (o.selfie) act += ' <button class="btn btn-xs btn-outline" data-self="' + esc(o._id) + '" title="Store selfie" aria-label="Store selfie">' + I('user', 's') + '</button>';
    if (o.type === 'pic' && status !== 'approved') act += ' <button class="btn btn-xs btn-green" data-app="' + esc(o._id) + '">Approve</button>';
    act += ' <button class="btn btn-xs btn-red" data-rej="' + esc(o._id) + '">Re-do</button>';
    if (status === 'rejected') act += (o.mailedAt ? ' <span class="badge badge-gray">mailed</span>' : ' <span class="badge badge-amber">to mail</span>');
    html += '<tr data-row="' + esc(o._id) + '" style="cursor:pointer"><td onclick="event.stopPropagation()"><input type="checkbox" class="sub-chk" data-id="' + esc(o._id) + '"' + (_subSel[o._id] ? ' checked' : '') + '></td><td>' + esc(o.storeCode) + (o.flagged ? ' <span style="color:var(--red)" title="Low-match override — flagged">' + I('alert', 's') + '</span>' : '') + (o.reviewRemark ? '<div class="small" style="color:var(--red)">↳ ' + esc(o.reviewRemark) + '</div>' : '') + '</td><td>' + esc(typeCell) + '</td><td>' + esc(o.designation || '') + ' ' + esc(o.empName || '') + '</td><td><span class="badge ' + bc + '">' + status + '</span></td><td class="amv-cell">' + amCellHtml(o) + '</td><td>' + (o.match ? o.match.score + '%' : '–') + (o.flagged ? ' <span class="badge badge-red" style="font-size:9px;padding:1px 5px">flag</span>' : '') + '</td><td>' + (o.ts ? new Date(o.ts).toLocaleString() : '') + '</td><td class="lactions" onclick="event.stopPropagation()">' + act + '</td></tr>';
  });
  html += '</tbody></table></div>'; box.innerHTML = html;
  box.querySelectorAll('tr[data-row]').forEach(function (tr) { tr.addEventListener('click', function () { showSubDetail(this.getAttribute('data-row')); }); });
  box.querySelectorAll('.sub-chk').forEach(function (c) { c.addEventListener('click', function (e) { e.stopPropagation(); if (this.checked) _subSel[this.getAttribute('data-id')] = 1; else delete _subSel[this.getAttribute('data-id')]; refreshSubSelBar(); }); });
  var selAll = $('subSelAll'); if (selAll) { selAll.checked = (selCount === rows.length && rows.length > 0); selAll.addEventListener('click', function () { var on = this.checked; rows.forEach(function (o) { if (on) _subSel[o._id] = 1; else delete _subSel[o._id]; }); applySubFilters(); }); }
  on('btnSubClearSel', 'click', function () { _subSel = {}; applySubFilters(); });
  on('btnSubDelSel', 'click', bulkDeleteSubs);
  var vw = box.querySelectorAll('button[data-view]'); for (var v = 0; v < vw.length; v++) vw[v].addEventListener('click', function (e) { e.stopPropagation(); showSubDetail(this.getAttribute('data-view')); });
  var sf = box.querySelectorAll('button[data-self]'); for (var s = 0; s < sf.length; s++) sf[s].addEventListener('click', function (e) { e.stopPropagation(); var o = _subRows[this.getAttribute('data-self')]; if (o && o.selfie) showImgModal('Store selfie · ' + o.storeCode, o.selfie); });
  var rj = box.querySelectorAll('button[data-rej]'); for (var i = 0; i < rj.length; i++) rj[i].addEventListener('click', function (e) { e.stopPropagation(); adminRedo(this.getAttribute('data-rej')); });
  var ap = box.querySelectorAll('button[data-app]'); for (var j = 0; j < ap.length; j++) ap[j].addEventListener('click', function (e) { e.stopPropagation(); adminApprove(this.getAttribute('data-app')); });
  }
  /* Refresh pending panel with current ZFM/AM filter */
  var selSubj = null;
  if (_subFilter.subjectId && _subjActiveCache && _subjActiveCache[_subFilter.subjectId]) selSubj = _subjActiveCache[_subFilter.subjectId];
  renderSubPending(selSubj, _subAll);
}
function refreshSubSelBar() {
  var n = Object.keys(_subSel).length;
  if ($('subSelInfo')) $('subSelInfo').textContent = n ? n + ' selected' : '';
  var b = $('btnSubDelSel'); if (b) { b.disabled = !n; b.style.opacity = n ? '1' : '.5'; }
}
function bulkDeleteSubs() {
  var ids = Object.keys(_subSel); if (!ids.length) { toast('Select rows first'); return; }
  if (!confirm('Permanently delete ' + ids.length + ' submission(s) from the database? This cannot be undone.')) return;
  loader(true, 'Deleting ' + ids.length + '…');
  var i = 0;
  (function step() {
    if (i >= ids.length) { loader(false); _subSel = {}; toast('Deleted ' + ids.length + ' submission(s)'); renderSubmissions(); return; }
    var batch = db.batch(), end = Math.min(i + 400, ids.length);
    for (; i < end; i++) batch.delete(db.collection('submissions').doc(ids[i]));
    batch.commit().then(step).catch(function (e) { loader(false); toast('Delete error: ' + e.message); });
  })();
}
// === Excel export — MS-Forms-style mini-DB: one sheet per data subject (rows=stores, cols=questions) ===
/* ===== v34 — photo file naming shared by Excel links + zip ===== */
function subSafe(t, n) { return String(t || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, n || 40) || 'x'; }
function subPhotoFolder(o) { return 'Photos/' + subSafe(o.subjectName || 'subject', 40) + '/'; }
/* v35 — question-wise folders: Photos/<Subject>/Q#_<Question>/StCd_Q#_<Question>.jpg */
function subDataPhotoKey(a, ai) {
  var qn = (a.qIdx != null ? Number(a.qIdx) : ai) + 1;
  var lbl = String(a.label || '').replace(/^\s*Q\s*\d+\s*[\.\):\-]\s*/i, '');
  return 'Q' + qn + '_' + subSafe(lbl, 40);
}
function subDataPhotoName(o, a, ai) { return (o.storeCode || 'ST') + '_' + subDataPhotoKey(a, ai) + '.jpg'; }
function subDataPhotoPath(o, a, ai) { return subPhotoFolder(o) + subDataPhotoKey(a, ai) + '/' + subDataPhotoName(o, a, ai); }
var _shotLblBySubj = {};   /* per subject: shot index -> label, so every store lands in the same folder */
function subShotKey(o, i) {
  var sl = _shotLblBySubj[o.subjectName || ''] || {};
  var m = (o.viewMeta && o.viewMeta[i]) || {};
  var lbl = String(sl[i] || m.label || '').trim();
  return 'Shot' + (i + 1) + (lbl && !/^photo\s*\d*$/i.test(lbl) ? '_' + subSafe(lbl, 40) : '');
}
function subProofName(o, a, ai, pn) { return (o.storeCode || 'ST') + '_' + subDataPhotoKey(a, ai) + '_p' + pn + '.jpg'; }
function subProofPath(o, a, ai, pn) { return subPhotoFolder(o) + subDataPhotoKey(a, ai) + '/' + subProofName(o, a, ai, pn); }
/* v36 — signed-proof pages: inline (fallback) or fetched from subfiles in small chunks; cb(count) */
function addSubProofsToZip(zip, rows, cb) {
  var todo = rows.filter(function (o) { return o.type === 'data' && (o.answers || []).some(function (a) { return (a.type === 'fileproof' && a.pages) || (a.type === 'dispcheck' && a.photos); }); });   /* v42 — + display check photos */
  var count = 0, i = 0, CH = 8;
  var addFor = function (o, files) {
    (o.answers || []).forEach(function (a, ai) { var isD = a.type === 'dispcheck' && a.photos; if (!isD && (a.type !== 'fileproof' || !a.pages)) return; var pg = (files && files['q' + (a.qIdx != null ? a.qIdx : ai)]) || []; pg.forEach(function (u, pi) { var b = subB64(u); if (!b) return; var path = subProofPath(o, a, ai, pi + 1); if (isD) path = path.replace(/_p(\d+)\.jpg$/, '_' + String((a.shotLabels || [])[pi] || ('photo' + (pi + 1))).replace(/[^\w]+/g, '_') + (a.ai && a.ai.score != null ? '_AI' + a.ai.score : '') + '.jpg'); zip.file(path, b, { base64: true }); count++; }); });
  };
  (function step() {
    if (i >= todo.length) { cb(count); return; }
    var chunk = todo.slice(i, i + CH); i += CH;
    loader(true, 'Adding proofs / display photos… ' + Math.min(i, todo.length) + '/' + todo.length);
    Promise.all(chunk.map(function (o) {
      if (o.proofInline) { addFor(o, o.proofInline); return Promise.resolve(); }
      return db.collection('subfiles').doc(subIdOf(o)).get().then(function (d) { if (d.exists) addFor(o, d.data().files || {}); }).catch(function () { });
    })).then(step);
  })();
}
function subB64(durl) { var m = /^data:image\/[a-z]+;base64,(.*)$/i.exec(durl || ''); return m ? m[1] : null; }
/* Adds exec pics + data-question photos to the zip. Returns count. */
function addSubPhotosToZip(zip, rows) {
  var count = 0, used = {};
  _shotLblBySubj = {};
  rows.forEach(function (o) { if (o.type !== 'pic' || !o.viewMeta) return; var mp = _shotLblBySubj[o.subjectName || ''] = _shotLblBySubj[o.subjectName || ''] || {}; o.viewMeta.forEach(function (v, i) { if (!mp[i] && v && v.label && !/^photo\s*\d*$/i.test(String(v.label).trim())) mp[i] = v.label; }); });
  function put(path, b64) { var p = path, k = 2; while (used[p.toLowerCase()]) { p = path.replace(/\.jpg$/i, '_' + k + '.jpg'); k++; } used[p.toLowerCase()] = 1; zip.file(p, b64, { base64: true }); count++; return p; }
  rows.forEach(function (o) {
    var folder = subPhotoFolder(o);
    if (o.type === 'pic') {
      var list = (o.pics && o.pics.length) ? o.pics : (o.pic ? [o.pic] : []);
      list.forEach(function (durl, i) { var b = subB64(durl); if (!b) return; var sk = subShotKey(o, i); put(folder + sk + '/' + (o.storeCode || 'ST') + '_' + sk + '.jpg', b); });
    } else {
      (o.answers || []).forEach(function (a, ai) { if (a.type !== 'livepic' || !a.photo) return; var b = subB64(a.photo); if (!b) return; put(subDataPhotoPath(o, a, ai), b); });
    }
  });
  return count;
}
/* ===== v39 — export data loader: the list is "light" (no answers/photos), so fetch them for the filtered rows only ===== */
var XP_BASE = ['gps', 'answers', 'rows', 'descLabels', 'grpChk', 'altUsed', 'qtyMismatch', 'proofInline', 'viewMeta'];
var XP_HEAVY = ['answers', 'rows', 'descLabels', 'pics', 'pic', 'proofInline'];
function fsBatchGet(ids, fields) {
  var u = firebase.auth().currentUser; if (!u) return Promise.reject(new Error('not signed in'));
  var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null, to = ctl ? setTimeout(function () { ctl.abort(); }, 90000) : null;
  var root = 'projects/' + firebaseConfig.projectId + '/databases/(default)/documents';
  return u.getIdToken().then(function (tok) {
    return fetch('https://firestore.googleapis.com/v1/' + root + ':batchGet', {
      method: 'POST', headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined,
      body: JSON.stringify({ documents: ids.map(function (id) { return root + '/submissions/' + id; }), mask: { fieldPaths: fields } })
    });
  }).then(function (r) {
    if (to) clearTimeout(to);
    if (!r.ok) return r.text().then(function (t) { throw new Error('REST ' + r.status + ' ' + String(t).slice(0, 140)); });
    return r.json();
  }).then(function (arr) {
    var out = {};
    (arr || []).forEach(function (x) { if (!x.found) return; var o = {}, f = x.found.fields || {}; Object.keys(f).forEach(function (k) { o[k] = fsDecode(f[k]); }); out[String(x.found.name).split('/').pop()] = o; });
    return out;
  }).catch(function (e) { if (to) clearTimeout(to); throw e; });
}
function sdkGetMany(ids, fields) {
  var out = {};
  return Promise.all(ids.map(function (id) { return db.collection('submissions').doc(id).get().then(function (d) { if (d.exists) { var o = d.data(), r = {}; fields.forEach(function (k) { if (o[k] !== undefined) r[k] = o[k]; }); out[id] = r; } }); })).then(function () { return out; });
}
/* Fills answers/rows/grpChk/gps (+ photos when withPhotos) into the filtered rows, in small parallel chunks. */
function ensureExportData(rows, withPhotos, cb) {
  var need = rows.filter(function (o) { return !o._fullLoaded && !(o._xfull === 'p' || (o._xfull === 'x' && !withPhotos)); });
  if (!need.length) { cb(null); return; }
  var fields = XP_BASE.concat(withPhotos ? ['pics', 'pic'] : []), CH = 10, i = 0, done = 0, active = 0, failed = false, byId = {};
  need.forEach(function (o) { byId[o._id] = o; });
  function fin(err) { if (failed) return; if (err) { failed = true; cb(err); return; } if (done >= need.length) cb(null); }
  function pump() {
    if (failed) return;
    while (active < 3 && i < need.length) {
      (function (chunk) {
        active++;
        var ids = chunk.map(function (o) { return o._id; });
        fsBatchGet(ids, fields).catch(function (e) { console.warn('[export] REST batchGet failed, SDK fallback:', e && e.message); return sdkGetMany(ids, fields); }).then(function (got) {
          chunk.forEach(function (o) {
            var g = got[o._id]; if (!g) return;
            if (!withPhotos) (g.answers || []).forEach(function (a) { if (a && a.type === 'livepic' && a.photo) a.photo = 'data:image/jpeg;base64,AA=='; });
            Object.keys(g).forEach(function (k) { o[k] = g[k]; });
            o._xfull = withPhotos ? 'p' : 'x';
          });
          active--; done += chunk.length; loader(true, 'Fetching responses… ' + Math.min(done, need.length) + '/' + need.length);
          if (done >= need.length) fin(null); else pump();
        }).catch(function (e) { active--; fin(e); });
      })(need.slice(i, i + CH)); i += CH;
    }
  }
  loader(true, 'Fetching responses… 0/' + need.length);
  pump();
}
function releaseExportData(rows) {
  rows.forEach(function (o) { if (o._xfull && !o._fullLoaded) { XP_HEAVY.forEach(function (k) { delete o[k]; }); delete o._xfull; } });
}
/* MS-Forms style name: "<Subject>(1-N)" — N = responses in this download */
function expBaseName(rows) {
  var names = {}; rows.forEach(function (o) { names[o.subjectName || ''] = 1; });
  var k = Object.keys(names), nm = (k.length === 1 && k[0]) ? k[0] : 'Execution Submissions';
  nm = nm.replace(/[\\\/:*?"<>|\[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Execution Submissions';
  return nm + '(1-' + rows.length + ')';
}
/* Calibri 10 default font + 80% sheet zoom (SheetJS community build can't style cells, so patch the xlsx package) */
function polishXlsx(u8) {
  if (typeof JSZip === 'undefined') return Promise.resolve(u8);
  return JSZip.loadAsync(u8).then(function (z) {
    var jobs = [];
    z.forEach(function (path, f) {
      if (path === 'xl/styles.xml') jobs.push(f.async('string').then(function (x) {
        x = x.replace(/<fonts([^>]*)>([\s\S]*?)<\/fonts>/, function (m, at, inner) {
          inner = inner.replace(/<sz val="[^"]*"\s*\/>/g, '<sz val="10"/>').replace(/<name val="[^"]*"\s*\/>/g, '<name val="Calibri"/>').replace(/<scheme val="[^"]*"\s*\/>/g, '');
          return '<fonts' + at + '>' + inner + '</fonts>';
        });
        z.file(path, x);
      }));
      else if (/^xl\/worksheets\/sheet\d+\.xml$/.test(path)) jobs.push(f.async('string').then(function (x) {
        if (/<sheetView[ >\/]/.test(x)) x = x.replace(/<sheetView(?![A-Za-z])/, '<sheetView zoomScale="80" zoomScaleNormal="80"');
        else if (/<sheetViews>/.test(x)) x = x.replace('<sheetViews>', '<sheetViews><sheetView zoomScale="80" zoomScaleNormal="80" workbookViewId="0"/>');
        else x = x.replace(/(<dimension[^>]*\/>)/, '$1<sheetViews><sheetView zoomScale="80" zoomScaleNormal="80" workbookViewId="0"/></sheetViews>');
        z.file(path, x);
      }));
    });
    return Promise.all(jobs).then(function () { return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }); });
  }).catch(function (e) { console.warn('[polishXlsx]', e); return u8; });
}
function xlsxBytes(wb) { return polishXlsx(XLSX.write(wb, { bookType: 'xlsx', type: 'array' })); }
function downloadBlob(blob, fname) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
}
function buildSubWorkbook(rows) {
  var wb = XLSX.utils.book_new();
  // Overview sheet
  var ov = [['Store Code', 'Store Name', 'Subject', 'Type', 'Mode', 'Filled By', 'Emp Code', 'Status', 'AM Validated', 'AM Action', 'AM Validated By', 'AM Remark', 'Gate %', 'Flagged', 'AM', 'ZFM', 'GPS', 'When']];
  rows.forEach(function (o) { ov.push([o.storeCode || '', o.storeName || '', o.subjectName || '', o.type || '', o.dataMode || '', (o.designation || '') + ' ' + (o.empName || ''), o.empcode || '', subStatusOf(o), amValYesNo(o), o.amAction || '', o.amValidatedBy || '', o.amRemark || '', (o.match ? o.match.score : ''), (o.flagged ? 'YES' : ''), o.amName || '', o.zfmName || '', o.gps || '', o.ts ? new Date(o.ts).toLocaleString() : '']); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ov), 'Overview');
  // group data subs by subject name
  var bySubj = {};
  rows.filter(function (o) { return o.type === 'data'; }).forEach(function (o) { (bySubj[o.subjectName] = bySubj[o.subjectName] || []).push(o); });
  var used = {};
  Object.keys(bySubj).forEach(function (sn) {
    var list = bySubj[sn], mode = list[0].dataMode;
    var aoa, links = [];
    if (mode === 'sysphy') {
      aoa = [['Store Code', 'Store Name', 'Filled By', 'When', 'AM Validated', 'AM Action', 'Descriptor', 'System', 'Physical', 'Diff', 'Diff %']];
      list.forEach(function (o) { (o.rows || []).forEach(function (r) { var ds = r.descs ? r.descs.join(' · ') : (r.desc || ''); aoa.push([o.storeCode, o.storeName || '', (o.designation || '') + ' ' + (o.empName || ''), o.ts ? new Date(o.ts).toLocaleString() : '', amValYesNo(o), o.amAction || '', ds, r.sys, r.phy, r.diff, (r.diffPct != null ? r.diffPct : r.shrinkPct)]); }); });
    } else {
      // collect union of question labels in order (v31/v32: a "per HO record" question also gets a companion "<label> — As per HO record" column)
      var labels = [], seen = {}, refLabelOf = {}, artLabelOf = {}, pendLabelOf = {}, detLabelOf = {}, remLabelOf = {}, pendSheet = [], grpKeys = [], grpSeen = {}, grpName = {};
      list.forEach(function (o) { (o.answers || []).forEach(function (a) { if (!seen[a.label]) { seen[a.label] = 1; labels.push(a.label); } if (a.refOn) refLabelOf[a.label] = true; if (a.hoDetail) detLabelOf[a.label] = true; if (a.remark) remLabelOf[a.label] = true; if (a.type === 'artlines') artLabelOf[a.label] = true; if (a.type === 'pendlines') pendLabelOf[a.label] = true; }); if (o.grpChk) Object.keys(o.grpChk).forEach(function (gk) { if (!grpSeen[gk]) { grpSeen[gk] = 1; grpKeys.push(gk); grpName[gk] = o.grpChk[gk].name || gk; } }); });
      var headerCols = []; labels.forEach(function (l) { headerCols.push(l); if (refLabelOf[l]) headerCols.push(l + ' — As per HO record'); if (artLabelOf[l]) headerCols.push(l + ' — Article lines'); if (pendLabelOf[l]) headerCols.push(l + ' — Pending bills'); if (detLabelOf[l]) headerCols.push(l + ' — Details for HO'); if (remLabelOf[l]) headerCols.push(l + ' — Remarks'); });
      grpKeys.forEach(function (gk) { var gn = grpName[gk]; headerCols.push(gn + ' — Total', gn + ' — Eligible', gn + ' — Diff', gn + ' — Alt qty', gn + ' — Mismatch reason'); });
      aoa = [['Store Code', 'Store Name', 'Filled By', 'When', 'AM Validated', 'AM Action'].concat(headerCols)];
      list.forEach(function (o) {
        var m = {}, rm = {}, lk = {}, am = {}, pm = {}, dm = {}, qm = {}; (o.answers || []).forEach(function (a, ai) { var val = a.value; dm[a.label] = a.hoDetail || ''; qm[a.label] = a.remark || ''; if (a.type === 'dispcheck') val = (a.value || '') + (a.ai && a.ai.score != null ? ' · AI ' + a.ai.score + '% ' + (a.ai.pass ? 'pass' : 'fail') : '') + (a.flagged ? ' · flagged' : ''); if (a.type === 'pendlines') { pm[a.label] = pendSummary(a.lines); (a.lines || []).forEach(function (pl, pi) { pendSheet.push([o.storeCode, o.storeName || '', (o.designation || '') + ' ' + (o.empName || ''), o.ts ? new Date(o.ts).toLocaleString() : '', a.label, pi + 1, pl.date || '', pl.bill || '', pl.mobile || '', pl.code || '', pl.desc || '', pl.qty === '' ? '' : pl.qty]); }); } if (a.type === 'physcount') val = 'Phy ' + a.value + ' (Diff ' + a.diff + ', ' + (a.diffPct != null ? a.diffPct : a.shrinkPct) + '%)'; if (a.type === 'livepic' && a.photo && subB64(a.photo)) { val = subDataPhotoName(o, a, ai); lk[a.label] = subDataPhotoPath(o, a, ai); } if (a.type === 'artlines') { val = Number(a.value) || 0; am[a.label] = (a.lines || []).map(function (l) { return l.code + ' ' + l.desc + ' ×' + l.qty; }).join('; '); } if (a.type === 'fileproof' && a.pages) { val = subProofName(o, a, ai, 1) + (a.pages > 1 ? ' (+' + (a.pages - 1) + ' more)' : ''); lk[a.label] = subProofPath(o, a, ai, 1); } m[a.label] = val; if (a.refOn) rm[a.label] = a.refValue || ''; });
        var row = [o.storeCode, o.storeName || '', (o.designation || '') + ' ' + (o.empName || ''), o.ts ? new Date(o.ts).toLocaleString() : '', amValYesNo(o), o.amAction || ''];
        labels.forEach(function (l) { if (lk[l]) links.push({ r: aoa.length, c: row.length, t: lk[l] }); row.push(m[l] != null ? m[l] : ''); if (refLabelOf[l]) row.push(rm[l] != null ? rm[l] : ''); if (artLabelOf[l]) row.push(am[l] != null ? am[l] : ''); if (pendLabelOf[l]) row.push(pm[l] != null ? pm[l] : ''); if (detLabelOf[l]) row.push(dm[l] || ''); if (remLabelOf[l]) row.push(qm[l] || ''); });
        grpKeys.forEach(function (gk) { var g = (o.grpChk || {})[gk] || {}; row.push(g.qty != null ? g.qty : '', g.elig != null ? g.elig : '', g.diff != null ? g.diff : '', g.alt != null ? g.alt : '', g.reason || ''); });
        aoa.push(row);
      });
    }
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    links.forEach(function (L) { var ref = XLSX.utils.encode_cell({ r: L.r, c: L.c }); if (ws[ref]) ws[ref].l = { Target: L.t, Tooltip: 'Open photo (extract the zip first)' }; });
    var nm = sn.replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 28) || 'Subject'; var base = nm, k = 2; while (used[nm.toLowerCase()]) { nm = (base.slice(0, 25) + ' ' + k); k++; } used[nm.toLowerCase()] = 1;
    XLSX.utils.book_append_sheet(wb, ws, nm);
    if (pendSheet && pendSheet.length) {
      var pn = (nm.slice(0, 20) + ' Pending'), pb = pn, pk = 2; while (used[pn.toLowerCase()]) { pn = pb.slice(0, 28) + pk; pk++; } used[pn.toLowerCase()] = 1;
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Store Code', 'Store Name', 'Filled By', 'When', 'Question', 'Line #', 'Bill Date', 'Complete Bill No', 'Mobile No', 'Article Code', 'Article Description', 'Qty']].concat(pendSheet)), pn);
    }
  });
  return { wb: wb, nData: Object.keys(bySubj).length };
}
function exportSubXls() {
  if (typeof XLSX === 'undefined') { toast('Excel library not loaded — check your internet / unblock cdnjs.cloudflare.com'); return; }
  try {
  var rows = filteredSubs(); if (!rows.length) { toast('Nothing to export for this filter'); return; }
  ensureExportData(rows, false, function (err) {
    if (err) { loader(false); toast('Export failed: ' + err.message); return; }
    try {
      loader(true, 'Building Excel…');
      var r = buildSubWorkbook(rows), fn = expBaseName(rows) + '.xlsx';
      xlsxBytes(r.wb).then(function (u8) {
        releaseExportData(rows); loader(false);
        downloadBlob(new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fn);
        toast('Excel exported: ' + fn + ' — use Excel + Photos (zip) for clickable photos');
      }).catch(function (e) { releaseExportData(rows); loader(false); toast('Export failed: ' + e.message); });
    } catch (e) { releaseExportData(rows); loader(false); toast('Export failed: ' + e.message); }
  });
  } catch (e) { loader(false); toast('Export failed: ' + e.message); }
}
function zipDownload(zip, fname, okMsg) {
  zip.generateAsync({ type: 'blob', compression: 'STORE' }).then(function (blob) {
    loader(false);
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
    toast(okMsg);
  }).catch(function (e) { loader(false); toast('Zip failed: ' + e.message); });
}
// === Photo export — zip of execution + data-question photos, StCd_Subject_n.jpg / StCd_Q#_Question.jpg ===
function exportSubPhotos() {
  if (typeof JSZip === 'undefined') { toast('Zip tool still loading — try again'); return; }
  var rows = filteredSubs(); if (!rows.length) { toast('Nothing to export for this filter'); return; }
  ensureExportData(rows, true, function (err) {
    if (err) { loader(false); toast('Zip failed: ' + err.message); return; }
    loader(true, 'Zipping photos…');
    setTimeout(function () {
      try {
        var zip = new JSZip(), count = addSubPhotosToZip(zip, rows);
        addSubProofsToZip(zip, rows, function (pc) {
          if (!count && !pc) { releaseExportData(rows); loader(false); toast('No photos in this filter'); return; }
          loader(true, 'Zipping photos…');
          var zn = expBaseName(rows).replace(/\(1-/, ' Photos(1-') + '.zip';
          releaseExportData(rows);
          zipDownload(zip, zn, 'Zipped ' + (count + pc) + ' photo(s) — folder per question');
        });
      } catch (e) { releaseExportData(rows); loader(false); toast('Zip failed: ' + e.message); }
    }, 30);
  });
}
// === v34 — Excel + Photos in one zip (links in Excel open Photos/...) ===
function exportSubBundle() {
  if (typeof XLSX === 'undefined') { toast('Excel library not loaded — check your internet / unblock cdnjs.cloudflare.com'); return; }
  if (typeof JSZip === 'undefined') { toast('Zip tool still loading — try again'); return; }
  var rows = filteredSubs(); if (!rows.length) { toast('Nothing to export for this filter'); return; }
  ensureExportData(rows, true, function (err) {
    if (err) { loader(false); toast('Export failed: ' + err.message); return; }
    loader(true, 'Building Excel + photos…');
    setTimeout(function () {
      try {
        var bn = expBaseName(rows), r = buildSubWorkbook(rows), zip = new JSZip();
        xlsxBytes(r.wb).then(function (u8) {
          zip.file(bn + '.xlsx', u8);
          var count = addSubPhotosToZip(zip, rows);
          addSubProofsToZip(zip, rows, function (pc) {
            loader(true, 'Zipping Excel + photos…');
            releaseExportData(rows);
            zipDownload(zip, bn + '.zip', 'Zipped Excel + ' + (count + pc) + ' photo(s) — extract, then click photo cells');
          });
        }).catch(function (e) { releaseExportData(rows); loader(false); toast('Export failed: ' + e.message); });
      } catch (e) { releaseExportData(rows); loader(false); toast('Export failed: ' + e.message); }
    }, 30);
  });
}
function showImgModal(title, src) { $('ovImgTitle').textContent = title; $('ovImgPic').src = src; $('ovImg').classList.add('show'); }
function showSubDetail(id) {
  var o = _subRows[id]; if (!o) { toast('Not found'); return; }
  /* Light list omits answers/photos — fetch full doc once when opening */
  var needsFull = (o.type === 'pic' && !(o.pic || (o.pics && o.pics.length))) ||
    (o.type !== 'pic' && !o.answers && !o.rows);
  if (needsFull && !o._fullLoaded) {
    loader(true, 'Opening…');
    db.collection('submissions').doc(id).get().then(function (d) {
      loader(false);
      if (!d.exists) { toast('Not found'); return; }
      var full = d.data(); full._id = d.id; full._fullLoaded = true;
      _subRows[id] = full;
      for (var i = 0; i < _subAll.length; i++) { if (_subAll[i]._id === id) { _subAll[i] = full; break; } }
      showSubDetail(id);
    }).catch(function (e) { loader(false); toast(e.message); });
    return;
  }
  $('ovDetailTitle').textContent = o.storeCode + ' · ' + o.subjectName;
  var status = o.reviewStatus ? o.reviewStatus : (o.type === 'pic' ? 'pending' : 'submitted');
  var h = '<div class="small text2" style="margin-bottom:10px">' + esc(o.type.toUpperCase()) + ' · ' + esc(o.designation || '') + ' ' + esc(o.empName || '') + ' · ' + (o.ts ? new Date(o.ts).toLocaleString() : '') + ' · ' + esc(o.gps || '–') + ' · <b>' + status + '</b>' + (o.reviewedBy ? ' by ' + esc(o.reviewedBy) : '') + (o.reviewRemark ? '<br><span style="color:var(--red)">Remark: ' + esc(o.reviewRemark) + '</span>' : '') + '</div>';
  if (o.flagged) h += '<div class="warn-box" style="margin:0 0 10px">Low-match override — store submitted after 4 failed match attempts. Verify the flagged photo(s) against the reference.</div>';
  if (o.selfie) h += '<div style="margin-bottom:12px"><div class="rem-lbl">Store selfie</div><img src="' + safeSrc(o.selfie) + '" style="width:120px;border-radius:8px;cursor:pointer" onclick="(function(){})()" class="js-selfie"></div>';
  if (o.type === 'pic') {
    var pics = (o.pics && o.pics.length) ? o.pics : (o.pic ? [o.pic] : []), matches = o.matches || (o.match ? [o.match] : []);
    h += '<div class="rem-lbl">Execution photo(s) — ' + pics.length + '</div>';
    h += pics.map(function (p, i) { var fl = (o.viewMeta && o.viewMeta[i] && o.viewMeta[i].flagged) || (matches[i] && matches[i].flagged); return '<div style="margin-bottom:10px"><img src="' + safeSrc(p) + '" style="width:100%;border-radius:8px"><div class="small text3">Photo #' + (i + 1) + (matches[i] ? ' · gate ' + matches[i].score + '%' : '') + (fl ? ' · <b style="color:var(--red)">flagged (forced submit)</b>' : '') + '</div></div>'; }).join('');
  } else if (o.rows) {
    var labels = o.descLabels || [];
    h += '<div class="rem-lbl">System vs Physical</div><div class="tbl-wrap"><table class="tbl"><thead><tr>' + labels.map(function (l) { return '<th>' + esc(l) + '</th>'; }).join('') + '<th>Sys</th><th>Phy</th><th>Diff</th><th>Diff %</th></tr></thead><tbody>';
    h += o.rows.map(function (r) { var ds = r.descs || (r.desc != null ? [r.desc] : []); return '<tr>' + ds.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '<td>' + esc(r.sys) + '</td><td>' + esc(r.phy) + '</td><td>' + esc(r.diff) + '</td><td style="color:' + (r.diff !== 0 ? 'var(--red)' : 'var(--green)') + '">' + esc((r.diffPct != null ? r.diffPct : r.shrinkPct)) + '%</td></tr>'; }).join('');
    h += '</tbody></table></div>';
  } else if (o.answers) {
    h += grpSummaryHtml(o);
    h += '<div class="rem-lbl">Form answers</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Question</th><th>Answer</th></tr></thead><tbody>';
    h += o.answers.map(function (a) { var val = a.value; if (a.type === 'physcount') val = 'Phy ' + a.value + ' · Diff ' + a.diff + ' · ' + (a.diffPct != null ? a.diffPct : a.shrinkPct) + '%'; var vc = ansExtraHtml(a, o) || ((a.type === 'livepic' && a.photo) ? '<img src="' + safeSrc(a.photo) + '" style="width:180px;border-radius:8px">' : esc(val || '—')); return '<tr><td>' + esc(a.label) + '</td><td>' + vc + (a.hoDetail ? '<div class="small" style="color:var(--bad);margin-top:4px"><b>Details for HO:</b> ' + esc(a.hoDetail) + '</div>' : '') + (a.remark ? '<div class="small text3" style="color:var(--blue)">' + esc(a.remark) + '</div>' : '') + '</td></tr>'; }).join('');
    h += '</tbody></table></div>';
  }
  $('ovDetailBody').innerHTML = h;
  var sb = $('ovDetailBody').querySelector('.js-selfie'); if (sb) sb.addEventListener('click', function () { showImgModal('Store selfie · ' + o.storeCode, o.selfie); });
  $('ovDetail').classList.add('show');
}
function adminRedo(id) {
  askText('Send back to the store', 'What must the store correct? They will see this reason.', 'Send back', function (remark) {
  loader(true, 'Saving…');
  db.collection('submissions').doc(id).update({ reviewStatus: 'rejected', reviewRemark: remark, reviewedBy: S.empName + ' (' + S.empcode + ') · Admin', reviewedAt: nowISO(), mailedAt: '' }).then(function () { loader(false); toast('Store pushed for Re-do — send the mail from the Email page.'); renderSubmissions(); }).catch(function (e) { loader(false); toast(e.message); });
  });
}
function adminApprove(id) {
  loader(true, 'Saving…');
  db.collection('submissions').doc(id).update({ reviewStatus: 'approved', reviewRemark: '', reviewedBy: S.empName + ' (' + S.empcode + ') · Admin', reviewedAt: nowISO() }).then(function () { loader(false); toast('Pic approved'); renderSubmissions(); }).catch(function (e) { loader(false); toast(e.message); });
}
var _charts = {};
