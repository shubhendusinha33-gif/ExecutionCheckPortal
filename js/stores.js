/* Execution Check v1.0 — stores */
'use strict';
function renderStoresTab() {
  var wrap = $('storeTableWrap'); wrap.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Loading store master…</div></div>';
  db.collection('stores').get().then(function (qs) {
    _storeMaster = []; qs.forEach(function (d) { _storeMaster.push(d.data()); });
    _storeMaster.sort(function (a, b) { return (a.code || '').localeCompare(b.code || ''); });
    $('storeCountBadge').textContent = _storeMaster.length + ' store' + (_storeMaster.length === 1 ? '' : 's');
    $('storeStatus').textContent = _storeMaster.length ? ('Store master present — ' + _storeMaster.length + ' stores loaded.') : 'No store master loaded yet.';
    populateStoreFilters();
    filterStoreTable();
  }).catch(function (e) { wrap.innerHTML = '<div class="warn-box" style="margin:0">Load failed: ' + esc(e.message) + '</div>'; });
}
function populateStoreFilters() {
  var zSel = $('storeZfm'), aSel = $('storeAm');
  var curZ = zSel ? zSel.value : '', curA = aSel ? aSel.value : '';
  var zset = {}, aset = {};
  _storeMaster.forEach(function (s) {
    var z = (s.zfmName || s.zfmCode || '').trim(); if (z) zset[z] = 1;
    var a = (s.amName || '').trim(); if (a) aset[a] = 1;
  });
  if (zSel) {
    zSel.innerHTML = '<option value="">All ZFM</option>' + Object.keys(zset).sort().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === curZ ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
  }
  if (aSel) {
    aSel.innerHTML = '<option value="">All AM</option>' + Object.keys(aset).sort().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === curA ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
  }
}
function paintStoreTable(list) {
  var wrap = $('storeTableWrap');
  if (!list.length) { wrap.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No stores match</div></div>'; return; }
  var h = '<div class="small text2" style="margin-bottom:8px">Showing ' + list.length + ' of ' + _storeMaster.length + ' store(s)</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>StoreCode</th><th>StoreName</th><th>SM Name</th><th>SM Mail</th><th>AM Name</th><th>AM Code</th><th>AM Mail</th><th>ZFM Code</th><th>ZFM Email</th><th>City</th><th>State</th><th>Latitude</th><th>Longitude</th><th>Active</th><th>Updated By</th><th></th></tr></thead><tbody>';
  list.forEach(function (s) { h += '<tr><td class="mono">' + esc(s.code) + '</td><td>' + esc(s.name || '') + '</td><td class="small">' + esc(s.smName || '') + '</td><td class="small">' + esc(s.smEmail || '') + '</td><td class="small">' + esc(s.amName || '') + '</td><td class="small mono">' + esc(s.amCode || '') + '</td><td class="small">' + esc(s.amEmail || '') + '</td><td class="small mono">' + esc(s.zfmCode || (s.zfmName || '')) + '</td><td class="small">' + esc(s.zfmEmail || '') + '</td><td class="small">' + esc(s.city || '') + '</td><td class="small">' + esc(s.state || '') + '</td><td class="small mono">' + esc(s.lat != null ? s.lat : '') + '</td><td class="small mono">' + esc(s.lng != null ? s.lng : '') + '</td><td class="small">' + (s.active === false ? 'N' : 'Y') + '</td><td class="small">' + esc(s.updatedBy || '') + '</td><td><button class="btn btn-outline btn-sm js-st-edit" data-code="' + esc(s.code) + '">Edit</button></td></tr>'; });
  h += '</tbody></table></div>'; wrap.innerHTML = h;
}
function filterStoreTable() {
  var q = (($('storeSearch') && $('storeSearch').value) || '').toLowerCase().trim();
  var zfm = (($('storeZfm') && $('storeZfm').value) || '');
  var am = (($('storeAm') && $('storeAm').value) || '');
  var act = (($('storeActive') && $('storeActive').value) || 'all');
  paintStoreTable(_storeMaster.filter(function (s) {
    if (zfm && (s.zfmName || s.zfmCode || '') !== zfm) return false;
    if (am && (s.amName || '') !== am) return false;
    if (act === 'Y' && s.active === false) return false;
    if (act === 'N' && s.active !== false) return false;
    if (!q) return true;
    return ((s.code || '') + ' ' + (s.name || '') + ' ' + (s.amName || '') + ' ' + (s.amEmail || '') + ' ' + (s.amCode || '') + ' ' + (s.zfmName || '') + ' ' + (s.zfmCode || '') + ' ' + (s.zfmEmail || '') + ' ' + (s.smName || '') + ' ' + (s.city || '') + ' ' + (s.state || '')).toLowerCase().indexOf(q) > -1;
  }));
}
function isStoreCode(c) { return /^[A-Za-z0-9_-]{2,12}$/.test(c); }   // no spaces, no %, plausible code → drops "AVG COMPLIANCE %", "DATE RANGE" etc.
function findCol(headers, rxs) { for (var i = 0; i < headers.length; i++) { var h = (headers[i] || '').toString().trim().toLowerCase(); for (var j = 0; j < rxs.length; j++) if (rxs[j].test(h)) return i; } return -1; }
function commitOps(ops, doneCb) {
  if (!ops.length) { doneCb(0); return; }
  var i = 0, total = ops.length;
  function next() {
    if (i >= total) { doneCb(total); return; }
    var batch = db.batch(), c = 0;
    while (i < total && c < 450) { var op = ops[i++]; if (op.del) batch.delete(db.collection('stores').doc(op.code)); else batch.set(db.collection('stores').doc(op.code), op.rec, { merge: !!op.merge }); c++; }
    batch.commit().then(next).catch(function (e) { loader(false); toast('Write failed: ' + e.message); });
  }
  next();
}
var _storeMergeMode = false, _storeEditCode = '';
/* ===== v38 — single-store form + export ===== */
var SF_IDS = ['sfCode', 'sfName', 'sfSmName', 'sfSmMail', 'sfAmName', 'sfAmCode', 'sfAmMail', 'sfZfmName', 'sfZfmCode', 'sfZfmMail', 'sfCity', 'sfState', 'sfLat', 'sfLng'];
function storeFormOpen(code) {
  var s = null; if (code) _storeMaster.forEach(function (x) { if (x.code === code) s = x; });
  if (code && !s) { toast('Store not found — reload the Store Master'); return; }
  _storeEditCode = s ? s.code : '';
  $('sfTitle').textContent = s ? ('Edit store — ' + s.code) : 'Add store';
  var v = s ? { sfCode: s.code, sfName: s.name, sfSmName: s.smName, sfSmMail: s.smEmail, sfAmName: s.amName, sfAmCode: s.amCode, sfAmMail: s.amEmail, sfZfmName: (s.zfmName && s.zfmName !== s.zfmCode ? s.zfmName : ''), sfZfmCode: s.zfmCode, sfZfmMail: s.zfmEmail, sfCity: s.city, sfState: s.state, sfLat: s.lat, sfLng: s.lng } : {};
  SF_IDS.forEach(function (id) { $(id).value = v[id] != null ? v[id] : ''; });
  $('sfCode').readOnly = !!s; $('sfActive').checked = s ? s.active !== false : true;
  $('ovStoreForm').classList.add('show');
  setTimeout(function () { try { (s ? $('sfName') : $('sfCode')).focus(); } catch (e) { } }, 60);
}
function storeFormClose() { $('ovStoreForm').classList.remove('show'); }
function storeFormSave() {
  var v = function (id) { return ($(id).value || '').trim(); };
  var code = v('sfCode').toUpperCase(), name = v('sfName');
  if (!isStoreCode(code)) { toast('Enter a valid store code (letters / digits, no spaces)'); return; }
  if (!name) { toast('Enter the store name'); return; }
  var existing = null; _storeMaster.forEach(function (x) { if (x.code === code) existing = x; });
  if (!_storeEditCode && existing) { toast('Store ' + code + ' already exists — find it in the list and use Edit'); return; }
  var bad = ''; [['sfSmMail', 'SM mail'], ['sfAmMail', 'AM mail'], ['sfZfmMail', 'ZFM mail']].forEach(function (m) { var e = v(m[0]); if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) bad = bad || m[1]; });
  if (bad) { toast('Check the ' + bad + ' — not a valid email'); return; }
  var la = v('sfLat'), ln = v('sfLng');
  if ((la === '') !== (ln === '')) { toast('Enter both Latitude and Longitude (or leave both blank)'); return; }
  if (la !== '' && (isNaN(Number(la)) || Math.abs(Number(la)) > 90)) { toast('Latitude must be a number between -90 and 90'); return; }
  if (ln !== '' && (isNaN(Number(ln)) || Math.abs(Number(ln)) > 180)) { toast('Longitude must be a number between -180 and 180'); return; }
  var rec = Object.assign({}, existing || {});   /* keep any fields this form does not show */
  rec.code = code; rec.name = name; rec.smName = v('sfSmName'); rec.smEmail = v('sfSmMail'); rec.amName = v('sfAmName'); rec.amEmail = v('sfAmMail');
  rec.zfmEmail = v('sfZfmMail'); rec.city = v('sfCity'); rec.state = v('sfState'); rec.active = !!$('sfActive').checked;
  var zc = v('sfZfmCode'); rec.zfmName = v('sfZfmName') || zc; if (zc) rec.zfmCode = zc; else delete rec.zfmCode;
  var ac = v('sfAmCode'); if (ac) rec.amCode = ac; else delete rec.amCode;
  if (la !== '') { rec.lat = Number(la); rec.lng = Number(ln); } else { delete rec.lat; delete rec.lng; }
  rec.updatedBy = ((S && (S.empName || S.empcode)) || 'Admin') + ' (form)'; rec.updatedAt = nowISO();
  loader(true, 'Saving store…');
  db.collection('stores').doc(code).set(rec).then(function () {
    loader(false);
    var hit = false; _storeMaster = _storeMaster.map(function (x) { if (x.code === code) { hit = true; return rec; } return x; }); if (!hit) _storeMaster.push(rec);
    _storeMaster.sort(function (a, b) { return (a.code || '').localeCompare(b.code || ''); });
    try { _hoStoreCache = null; _hoStoreCacheAt = 0; } catch (e) { }
    $('storeCountBadge').textContent = _storeMaster.length + ' store' + (_storeMaster.length === 1 ? '' : 's');
    populateStoreFilters(); filterStoreTable(); storeFormClose();
    toast(existing ? ('Store ' + code + ' updated') : ('Store ' + code + ' added'));
  }).catch(function (e) { loader(false); toast('Save failed: ' + e.message); });
}
/* Same columns the importer reads, so an exported file can be edited and uploaded straight back. */
function exportStoreMaster() {
  if (typeof XLSX === 'undefined') { toast('Excel library not loaded — check your internet / unblock cdnjs.cloudflare.com'); return; }
  if (!_storeMaster.length) { toast('Nothing to export — open Store Master and let it load first'); return; }
  var aoa = [['StoreCode', 'StoreName', 'SM Name', 'SM Mail', 'AM Name', 'AM Code', 'AM Mail', 'ZFM Name', 'ZFM Code', 'ZFM Email', 'City', 'State', 'Latitude', 'Longitude', 'Active', 'Updated By']];
  _storeMaster.forEach(function (s) { aoa.push([s.code || '', s.name || '', s.smName || '', s.smEmail || '', s.amName || '', s.amCode || '', s.amEmail || '', (s.zfmName && s.zfmName !== s.zfmCode ? s.zfmName : ''), s.zfmCode || '', s.zfmEmail || '', s.city || '', s.state || '', s.lat != null ? s.lat : '', s.lng != null ? s.lng : '', s.active === false ? 'N' : 'Y', s.updatedBy || '']); });
  var ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [10, 22, 18, 26, 18, 10, 26, 18, 10, 26, 14, 14, 11, 11, 7, 18].map(function (w) { return { wch: w }; });
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'StoreMaster');
  XLSX.writeFile(wb, 'StoreMaster_' + toDateStr(new Date()) + '.xlsx');
  toast('Exported ' + _storeMaster.length + ' store(s)');
}
function onStoreUpload(file) {
  if (!file) return; loader(true, 'Reading store master…'); var r = new FileReader();
  r.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' }), rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
      if (!rows.length) { loader(false); toast('Empty file'); return; }
      // Header-driven column mapping (DDR export: StoreCode, StoreName, SM Name, SM Mail, AM Name, AM Code, AM Mail, ZFM Code, ZFM Email, City, State, Latitude, Longitude, Active …)
      var H = rows[0], C = {
        code: findCol(H, [/^store ?code$/, /^st ?cd$/, /^code$/]),
        name: findCol(H, [/^store ?name$/, /^st ?name$/]),
        smName: findCol(H, [/^sm ?name$/]),
        smEmail: findCol(H, [/sm.*(mail|email)/]),
        amName: findCol(H, [/^am ?name$/]),
        amCode: findCol(H, [/^am ?code$/]),
        amEmail: findCol(H, [/am.*(mail|email)/]),
        zfmName: findCol(H, [/^zfm ?name$/]),
        zfmCode: findCol(H, [/^zfm ?code$/]),
        zfmEmail: findCol(H, [/zfm.*(mail|email)/]),
        city: findCol(H, [/^city$/]), state: findCol(H, [/^state$/]),
        lat: findCol(H, [/^lat/, /latitude/]), lng: findCol(H, [/^lng/, /^long/, /longitude/]),
        active: findCol(H, [/^active$/, /^status$/]), updatedBy: findCol(H, [/updated ?by/])
      };
      var headerMode = C.code > -1, start = headerMode ? 1 : 0;
      if (!headerMode) { C = { code: 0, name: 1, smEmail: 2, amEmail: 3, zfmEmail: 4, lat: 5, lng: 6, smName: -1, amName: -1, zfmName: -1, city: -1, state: -1 }; }  // legacy 7-col fallback
      function g(row, idx) { return idx > -1 && row[idx] != null ? row[idx].toString().trim() : ''; }
      var recs = [], seen = {}, skipped = 0, inactive = 0;
      for (var i = start; i < rows.length; i++) {
        var row = rows[i], code = g(row, C.code).toUpperCase();
        if (!code) continue;
        if (!isStoreCode(code)) { skipped++; continue; }
        if (seen[code]) continue; seen[code] = 1;
        var rec = { code: code, name: g(row, C.name), smName: g(row, C.smName), smEmail: g(row, C.smEmail), amName: g(row, C.amName), amEmail: g(row, C.amEmail), zfmName: g(row, C.zfmName), zfmEmail: g(row, C.zfmEmail), city: g(row, C.city), state: g(row, C.state) };
        var amCd = g(row, C.amCode); if (amCd) rec.amCode = amCd;
        var zfCd = g(row, C.zfmCode); if (zfCd) { rec.zfmCode = zfCd; if (!rec.zfmName) rec.zfmName = zfCd; }
        var upBy = g(row, C.updatedBy); if (upBy) rec.updatedBy = upBy;
        if (C.active > -1 && (!_storeMergeMode || g(row, C.active) !== '')) { rec.active = !/^(n|no|0|inactive|false|closed)$/i.test(g(row, C.active)); if (rec.active === false) inactive++; }   /* v38: merge mode — blank Active cell leaves status unchanged */
        var la = g(row, C.lat), ln = g(row, C.lng);
        if (la !== '' && !isNaN(Number(la))) rec.lat = Number(la);
        if (ln !== '' && !isNaN(Number(ln))) rec.lng = Number(ln);
        recs.push(rec);
      }
      if (!recs.length) { loader(false); toast('No valid store rows found. Expected a header row with StoreCode/StoreName/AM Mail/ZFM Email.'); return; }
      if (_storeMergeMode) {   /* v38 — add / update only, never deletes, blank cells keep current value */
        var exSet = {}; _storeMaster.forEach(function (c) { exSet[c.code] = 1; });
        var nNew = 0, nUpd = 0; recs.forEach(function (x) { if (exSet[x.code]) nUpd++; else nNew++; });
        if (!confirm('Import ' + recs.length + ' row(s): ' + nNew + ' new store(s), ' + nUpd + ' existing store(s) updated.' + (skipped ? ' (' + skipped + ' junk row(s) ignored)' : '') + '\n\nBlank cells keep the current value. No store is deleted.')) { loader(false); return; }
        loader(true, 'Updating store master…');
        var mops = recs.map(function (rec) { var c = {}; Object.keys(rec).forEach(function (k) { if (rec[k] !== '' && rec[k] != null) c[k] = rec[k]; }); c.updatedAt = nowISO(); return { del: false, merge: true, code: rec.code, rec: c }; });
        commitOps(mops, function () { loader(false); _storeMergeMode = false; try { _hoStoreCache = null; _hoStoreCacheAt = 0; } catch (e) { } $('storeStatus').textContent = 'Import done — ' + nNew + ' added, ' + nUpd + ' updated, none deleted.'; toast('Store master updated (' + nNew + ' new, ' + nUpd + ' updated)'); renderStoresTab(); });
        return;
      }
      if (!confirm('Replace the store master with ' + recs.length + ' store(s)?' + (skipped ? ' (' + skipped + ' junk/non-store row(s) ignored)' : '') + (inactive ? ' (' + inactive + ' marked inactive)' : '') + '\n\nDetected ' + (headerMode ? 'DDR headers' : 'legacy 7-column layout') + '. This removes any old/stale stores not in this file.')) { loader(false); return; }
      loader(true, 'Replacing store master…');
      var newSet = {}; recs.forEach(function (x) { newSet[x.code] = 1; });
      db.collection('stores').get().then(function (qs) {
        var ops = []; qs.forEach(function (d) { if (!newSet[d.id]) ops.push({ del: true, code: d.id }); });
        recs.forEach(function (rec) { ops.push({ del: false, code: rec.code, rec: rec }); });
        commitOps(ops, function () { loader(false); $('storeStatus').textContent = 'Store master replaced — ' + recs.length + ' store(s)' + (skipped ? ', ' + skipped + ' junk row(s) skipped' : '') + (inactive ? ', ' + inactive + ' inactive' : '') + '.'; toast('Store master updated (' + recs.length + ')'); renderStoresTab(); });
      }).catch(function (e) { loader(false); toast(e.message); });
    } catch (err) { loader(false); toast('File error: ' + err.message); }
  };
  r.readAsArrayBuffer(file);
}
var _subRows = {}, _subAll = [], _subFilter = { type: 'all', status: 'all', q: '', date: '', subject: '', subjectId: '', zfm: '', am: '' };
var _subSubjectUserSet = false, _subPendRows = [], _subStoreMap = {};
