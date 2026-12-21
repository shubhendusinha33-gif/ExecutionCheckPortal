/* Execution Check v1.0 — admin */
'use strict';
/* === 9. ADMIN === */
function enterAdmin() { try { linkConsentIdentity('admin', S.empcode, S.empName, ''); } catch (e) { } saveSession(); try { fillAllDeptSelects(); } catch (e2) { } showScreen('scrAdmin'); adminNav('dash'); }
function adminNav(page) {
  var pages = ['subjects', 'depts', 'reviewers', 'email', 'stores', 'subs', 'dash', 'hoissues', 'amview', 'consent', 'settings', 'ai', 'alerts', 'users', 'adoption'];
  pages.forEach(function (p) { var pg = $('pg-' + p), nv = $('nav-' + p); if (pg) pg.style.display = p === page ? 'block' : 'none'; if (nv) nv.classList.toggle('active', p === page); });
  var titles = { subjects: 'Surveys', depts: 'Departments', reviewers: 'Reviewers', users: 'Accounts and PINs', email: 'Email', stores: 'Stores', subs: 'Submissions', dash: 'Dashboard', hoissues: 'HO Issues', amview: 'AM View', consent: 'Consent Log', settings: 'Settings', ai: 'AI', alerts: 'Broadcast', adoption: 'App adoption' };
  $('admTitle').textContent = titles[page] || '';
  if ($('sidebar')) $('sidebar').classList.remove('open');
  if (page === 'subjects') { fillAllDeptSelects(); renderAdminSubjects(); }
  if (page === 'depts') renderDepartments();
  if (page === 'reviewers') renderReviewers();
  if (page === 'email') { populateEmailSubjectFilter(); setTimeout(updateEmailFilterBadge, 0); }
  if (page === 'stores') renderStoresTab();
  if (page === 'subs') renderSubmissions();
  if (page === 'dash') renderDashboard();
  if (page === 'hoissues') renderAdminHOIssues();
  if (page === 'amview') renderAMViewTab();
  if (page === 'consent') loadConsentLog();
  if (page === 'settings') renderSettings();
  if (page === 'ai') renderAiPage();
  if (page === 'alerts') renderAlertsPage();
  if (page === 'users') renderUsers();
  if (page === 'adoption') renderAdoption();
  $('admPhRight').innerHTML = page === 'dash' ? '<button type="button" class="btn btn-outline btn-sm" id="admRef">' + I('refresh', 's') + 'Refresh</button>' : page === 'adoption' ? '<button type="button" class="btn btn-outline btn-sm" id="adRef">' + I('refresh', 's') + 'Refresh</button> <button type="button" class="btn btn-outline btn-sm" id="adX">' + I('down', 's') + 'Excel</button>' : '';
  on('adRef', 'click', function () { renderAdoption(true); }); on('adX', 'click', adXls);
  on('admRef', 'click', function () { _subsLightBySubj = {}; _dashSubsLight = null; renderDashboard(); });
  var mc = document.querySelector('.main-content'); if (mc) mc.scrollTop = 0;
}
/* ==== v22 — Consent Log (admin) ==== */
var _clRows = [];
function loadConsentLog() {
  var body = $('clBody'); if (body) body.innerHTML = '<tr><td colspan="6" class="text3" style="text-align:center">Loading…</td></tr>';
  db.collection('consents').orderBy('acceptedAt', 'desc').limit(1000).get().then(function (qs) {
    _clRows = []; qs.forEach(function (d) { var o = d.data(); o._id = d.id; _clRows.push(o); });
    paintConsentLog();
  }).catch(function (e) {
    // no index / no ordering field on legacy rows — fall back to an unordered read
    db.collection('consents').limit(1000).get().then(function (qs) {
      _clRows = []; qs.forEach(function (d) { var o = d.data(); o._id = d.id; _clRows.push(o); });
      _clRows.sort(function (a, b) { return String(b.acceptedAt || '').localeCompare(String(a.acceptedAt || '')); });
      paintConsentLog();
    }).catch(function (e2) { if (body) body.innerHTML = '<tr><td colspan="6" class="text3" style="text-align:center">' + esc(e2.message) + '</td></tr>'; });
  });
}
function clFiltered() {
  var q = (($('clSearch') && $('clSearch').value) || '').toLowerCase().trim();
  var pf = (($('clPlatform') && $('clPlatform').value) || '');
  return _clRows.filter(function (r) {
    if (pf && (r.platform || '') !== pf) return false;
    if (!q) return true;
    return ((r.deviceId || '') + ' ' + (r.identity || '') + ' ' + (r.linkedName || '') + ' ' + (r.linkedCode || '') + ' ' + (r.linkedStore || '') + ' ' + (r.platform || '') + ' ' + (r.browser || '')).toLowerCase().indexOf(q) > -1;
  });
}
function clWhen(r) {
  var v = r.acceptedAt || ''; if (!v) return '—';
  var d = new Date(v); return isNaN(d.getTime()) ? String(v) : d.toLocaleString('en-IN');
}
function paintConsentLog() {
  var rows = clFiltered(), body = $('clBody');
  if ($('clCount')) $('clCount').textContent = rows.length + (rows.length === _clRows.length ? '' : ' / ' + _clRows.length);
  var ios = 0, and = 0, desk = 0, linked = 0;
  _clRows.forEach(function (r) {
    var p = r.platform || '';
    if (p === 'iOS') ios++; else if (p === 'Android') and++; else desk++;
    if (r.identity) linked++;
  });
  if ($('clIos')) $('clIos').textContent = ios;
  if ($('clAnd')) $('clAnd').textContent = and;
  if ($('clDesk')) $('clDesk').textContent = desk;
  if ($('clLinked')) $('clLinked').textContent = linked;
  if (!body) return;
  if (!rows.length) { body.innerHTML = '<tr><td colspan="6" class="text3" style="text-align:center">No records</td></tr>'; return; }
  body.innerHTML = rows.map(function (r) {
    var idCell = r.identity
      ? '<span class="cl-id">' + esc(r.identity) + '</span>' + (r.linkedRole ? ' <span class="badge ' + (r.linkedRole === 'store' ? 'badge-pink' : r.linkedRole === 'reviewer' ? 'badge-green' : 'badge-blue') + '">' + esc(r.linkedRole) + '</span>' : '')
      : '<span class="text3">Not logged in yet</span>';
    var pf = r.platform || '—';
    var pfBadge = pf === 'iOS' ? 'badge-blue' : pf === 'Android' ? 'badge-green' : 'badge-gray';
    return '<tr><td class="mono small">' + esc(r.deviceId || '—') + '</td><td>' + idCell + '</td><td class="small">' + esc(clWhen(r)) + '</td><td class="small">' + esc(r.appVersion || '—') + '</td><td><span class="badge ' + pfBadge + '">' + esc(pf) + '</span></td><td class="small text2">' + esc(r.browser || '—') + '</td></tr>';
  }).join('');
}
function exportConsentCSV() {
  var rows = clFiltered();
  if (!rows.length) { toast('Nothing to export'); return; }
  var aoa = [['Device ID', 'Identity', 'Role', 'Store', 'Emp Code', 'Name', 'Accepted At', 'Policy Accepted At', 'App Version', 'Platform', 'Browser', 'User Agent']];
  rows.forEach(function (r) {
    aoa.push([r.deviceId || '', r.identity || '', r.linkedRole || '', r.linkedStore || '', r.linkedCode || '', r.linkedName || '', r.acceptedAt || '', r.policyAcceptedAt || '', r.appVersion || '', r.platform || '', r.browser || '', r.ua || '']);
  });
  var csv = aoa.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
  var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }), u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = 'VMM_ExecPortal_ConsentLog_' + toDateStr(new Date()) + '.csv';
  document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(u);
  toast('CSV downloaded');
}

function renderSettings() {
  var tm = !!(S.config && S.config.testMode), thr = cfgThr();
  $('setTestMode').checked = tm; $('setTestBadge').textContent = tm ? 'ON' : 'OFF'; $('setTestBadge').className = 'badge ' + (tm ? 'badge-amber' : 'badge-gray');
  $('setTestHint').textContent = tm ? 'Currently ON — test mode (GPS bypassed)' : 'Currently OFF — live mode';
  $('setThreshold').value = thr; $('setThresholdRange').value = thr;
  if ($('setGeoRadius')) $('setGeoRadius').value = (S.config && S.config.geoRadius) || GEO_RADIUS_M;
  db.collection('stores').get().then(function (qs) { var n = qs.size, junk = 0; qs.forEach(function (d) { if (!isStoreCode(d.id)) junk++; }); $('setStoreInfo').textContent = 'Store master: ' + n + ' store(s)' + (junk ? ' · ' + junk + ' junk/unmapped to purge' : ' · clean'); }).catch(function () { });
}
function saveSettings() {
  var thr = Math.max(0, Math.min(100, numOr(parseInt($('setThreshold').value, 10), 60)));
  S.config.testMode = $('setTestMode').checked; S.config.matchThreshold = thr;
  if ($('setGeoRadius')) { var gr = Math.max(20, Math.min(5000, parseInt($('setGeoRadius').value, 10) || 300)); S.config.geoRadius = gr; GEO_RADIUS_M = gr; }
  saveConfig(function () { toast('Settings saved'); renderSettings(); });
}
function purgeJunkStores() {
  loader(true, 'Scanning…');
  db.collection('stores').get().then(function (qs) {
    var ops = []; qs.forEach(function (d) { if (!isStoreCode(d.id)) ops.push({ del: true, code: d.id }); });
    if (!ops.length) { loader(false); toast('No junk stores found'); return; }
    if (!confirm('Delete ' + ops.length + ' junk/unmapped store row(s)?')) { loader(false); return; }
    loader(true, 'Purging ' + ops.length + '…');
    commitOps(ops, function () { loader(false); toast('Purged ' + ops.length + ' row(s)'); renderSettings(); });
  }).catch(function (e) { loader(false); toast(e.message); });
}
function purgeOldSubs() {
  loader(true, 'Scanning submissions…');
  var cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  db.collection('submissions').get().then(function (qs) {
    var old = []; qs.forEach(function (d) { var o = d.data(); var t = o.ts ? new Date(o.ts).getTime() : 0; if (t && t < cutoff) old.push(d.id); });
    loader(false);
    if (!old.length) { toast('Nothing older than 7 days'); return; }
    askText('Delete ' + old.length + ' old submission(s)?', 'Submissions older than 7 days and their photos are deleted for good. This cannot be undone. Type DELETE to go ahead.', 'Delete for good', function (w) {
    if (w.toUpperCase() !== 'DELETE') { toast('Nothing was deleted'); return; }
    loader(true, 'Purging ' + old.length + '…');
    var i = 0;
    (function step() {
      if (i >= old.length) { loader(false); toast('Purged ' + old.length + ' old submission(s)'); return; }
      var batch = db.batch(), end = Math.min(i + 200, old.length);
      for (; i < end; i++) { batch.delete(db.collection('submissions').doc(old[i])); batch.delete(db.collection('subfiles').doc(old[i])); }
      batch.commit().then(step).catch(function (e) { loader(false); toast('Purge error: ' + e.message); });
    })();
    });
  }).catch(function (e) { loader(false); toast(e.message); });
}
var _adminSubjects = [];
function setPreviewMode(m) {
  var seg = $('prevSeg'); if (seg) { var bs = seg.querySelectorAll('.seg-btn'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('active', bs[i].getAttribute('data-pv') === m); }
  var f = $('prevFrame'); if (f) f.style.maxWidth = (m === 'mobile' ? '390px' : '760px');
}
function previewSubject(o) {
  $('ovPrevTitle').textContent = 'User view · ' + (o.name || '');
  $('prevSubjName2').textContent = o.name || '';
  $('prevSubjMeta').textContent = (o.type === 'pic' ? 'Execution Picture' : ('Data · ' + (o.dataMode === 'sysphy' ? 'Sys vs Phy' : 'Raw Data'))) + (o.active ? ' · ACTIVE' : ' · OFF');
  var host = $('prevHost'); host.innerHTML = '';
  if (o.type === 'pic') {
    subjViews(o).forEach(function (v, i) {
      var c = document.createElement('div'); c.className = 'ms-q';
      c.innerHTML = '<div class="ms-q-t">Shot ' + (i + 1) + ' — ' + esc(v.label || ('Photo ' + (i + 1))) + '</div>' + (v.sample ? '<img src="' + safeSrc(v.sample) + '" style="width:100%;border-radius:8px;margin:6px 0">' : '<div class="info-box" style="margin:6px 0">Reference sample</div>') + (v.note ? '<div class="small text2">' + esc(v.note) + '</div>' : '') + '<div class="small text3" style="margin-top:6px">Store captures a live photo here</div>';
      host.appendChild(c);
    });
    if ((o.guidelines || []).length) { var g = document.createElement('div'); g.className = 'ms-q'; g.innerHTML = '<div class="ms-q-t">Guidelines</div><ul style="margin:4px 0 0;padding-left:18px;font-size:13px">' + o.guidelines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; host.appendChild(g); }
  } else if (o.dataMode === 'sysphy') {
    var d = document.createElement('div'); d.className = 'ms-q'; d.innerHTML = '<div class="ms-q-t">System vs Physical</div><div class="small text2">Each store sees its own uploaded rows (Article / Description / Sys) and enters Physical — Diff & Diff% auto-calculate.</div>'; host.appendChild(d);
  } else {
    renderOpenForm(o, host);
  }
  var inert = host.querySelectorAll('input,textarea,select,button'); for (var k = 0; k < inert.length; k++) inert[k].setAttribute('disabled', 'disabled');
  setPreviewMode('mobile');
  $('ovPreview').classList.add('show');
}
function renderAdminSubjects() {
  var cached = _adminSubjects.length > 0;
  if (cached) paintAdminSubjects(); else loader(true, 'Loading…');
  db.collection('subjects').get().then(function (qs) {
    if (!cached) loader(false); _adminSubjects = []; qs.forEach(function (d) { var o = d.data(); o.id = d.id; _adminSubjects.push(o); });
    _adminSubjects.sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); });
    paintAdminSubjects();
  }).catch(function (e) { if (!cached) loader(false); toast(e.message); });
}
function paintAdminSubjects() {
  var box = $('subjList'); box.innerHTML = '';
  var q = (($('subjSearch') && $('subjSearch').value) || '').trim().toLowerCase();
  var list = _adminSubjects.filter(function (o) { return !q || (o.name || '').toLowerCase().indexOf(q) > -1; });
  if (!list.length) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">' + (q ? 'No survey matches “' + esc(q) + '”' : 'No surveys yet') + '</div></div>'; return; }
  list.forEach(function (o) {
    var row = document.createElement('div'); row.className = 'lrow';
    var shots = (o.type === 'pic') ? ((o.views && o.views.length) ? o.views.length : (o.picCount || 1)) : 0;
    var startTxt = '';
    if (o.startAt) { var dt = new Date(o.startAt); if (!isNaN(dt.getTime())) { var future = dt.getTime() > Date.now(); startTxt = ' · <span style="color:' + (future ? 'var(--amber)' : 'var(--green)') + '">' + (future ? 'starts ' : '▶ live ') + dt.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</span>'; } }
    row.innerHTML = '<div class="lav" style="background:' + (o.type === 'pic' ? 'var(--blue)' : 'var(--pink)') + '">' + I(o.type === 'pic' ? 'cam' : o.dataMode === 'sysphy' ? 'box' : 'clip') + '</div>' +
      '<div class="linfo"><div class="lname">' + esc(o.name) + '</div><div class="lsub">' + esc(o.type === 'pic' ? (shots + ' shot' + (shots > 1 ? 's' : '')) : 'Data · ' + (o.dataMode === 'sysphy' ? 'Sys vs Phy' : 'Raw Data')) + (o.scope === 'select' ? ' · ' + ((o.storeList || []).length) + ' stores' : ' · All stores') + startTxt + '</div></div>' +
      '<span class="badge ' + (o.amValidation !== false ? 'badge-blue' : 'badge-gray') + '" title="AM validation">' + (o.amValidation !== false ? 'AM VAL' : 'NO AM') + '</span>' +
      '<span class="badge ' + (o.active ? 'badge-green' : 'badge-gray') + '">' + (o.active ? 'ACTIVE' : 'OFF') + '</span><div class="lactions"></div>';
    var act = row.querySelector('.lactions');
    var pv = document.createElement('button'); pv.className = 'btn btn-sm btn-outline'; pv.textContent = 'View'; pv.addEventListener('click', function () { previewSubject(o); });
    var ed = document.createElement('button'); ed.className = 'btn btn-sm btn-blue'; ed.textContent = 'Edit'; ed.addEventListener('click', function () { editSubject(o); });
    var cp = document.createElement('button'); cp.className = 'btn btn-sm btn-purple'; cp.textContent = 'Copy'; cp.addEventListener('click', function () { copySubject(o); });
    var tg = document.createElement('button'); tg.className = 'btn btn-sm ' + (o.active ? 'btn-outline' : 'btn-green'); tg.textContent = o.active ? 'Deactivate' : 'Activate';
    tg.addEventListener('click', function () { db.collection('subjects').doc(o.id).update({ active: !o.active }).then(function () { try { invalidateSubjectCaches(); } catch (e) { } renderAdminSubjects(); }).catch(function (e) { toast(e.message); }); });
    var del = document.createElement('button'); del.className = 'btn btn-sm btn-red'; del.textContent = 'Del';
    del.addEventListener('click', function () { if (confirm('Delete "' + o.name + '"?')) db.collection('subjects').doc(o.id).delete().then(renderAdminSubjects); });
    act.appendChild(pv); act.appendChild(ed); act.appendChild(cp); act.appendChild(tg); act.appendChild(del); box.appendChild(row);
  });
}
var _picShots = [{ label: '', sample: '', note: '' }];
var _editId = null;   // when set, Save Subject performs an update instead of an add
function fillStartFields(o) {
  var sd = $('newStartDate'), st = $('newStartTime'); if (!sd) return;
  if (o && o.startAt) { var dt = new Date(o.startAt); if (!isNaN(dt.getTime())) { sd.value = toDateStr(dt); st.value = (dt.getHours() < 10 ? '0' : '') + dt.getHours() + ':' + (dt.getMinutes() < 10 ? '0' : '') + dt.getMinutes(); return; } }
  sd.value = ''; st.value = '';
}
function loadSubjectIntoForm(o) {
  $('newSubjName').value = o.name || '';
  $('newSubjType').value = o.type || 'pic'; toggleSubjType();
  if (o.scope === 'select' && (o.storeList || []).length) { $('scopeToggle').checked = true; _scopeStores = o.storeList.slice(); } else { $('scopeToggle').checked = false; _scopeStores = null; }
  toggleScope(); if (_scopeStores) $('scopeStatus').textContent = 'Editing: ' + _scopeStores.length + ' store code(s).';
  _picShots = [{ label: '', sample: '', note: '' }]; _openQs = []; _hoData = null; _hoDescLabels = null; _refData = null; _activeShot = 0;
  if ($('refStatus')) $('refStatus').textContent = '';
  if (o.type === 'pic') {
    var vws = (o.views && o.views.length) ? o.views : null;
    if (vws) { _picShots = vws.map(function (v, i) { return { label: v.label || ('Photo ' + (i + 1)), sample: v.sample || ((o.samples || [])[i]) || '', note: v.note || '' }; }); }
    else { var sm = (o.samples || []), n = Math.max(sm.length, o.picCount || 1) || 1; _picShots = []; for (var i = 0; i < n; i++) _picShots.push({ label: 'Photo ' + (i + 1), sample: sm[i] || '', note: '' }); }
    if (!_picShots.length) _picShots = [{ label: '', sample: '', note: '' }];
    renderShotRows();
    $('newGuidelines').value = (o.guidelines || []).join('\n');
    if ($('picDeptOn')) { $('picDeptOn').checked = !!o.deptOn; }
    if ($('picDept')) { fillDeptSelect($('picDept'), o.dept || '', false); $('picDept').style.display = o.deptOn ? 'block' : 'none'; if (o.dept) $('picDept').value = o.dept; }
  } else {
    $('newDataMode').value = o.dataMode || 'open'; toggleDataMode();
    if (o.dataMode === 'sysphy') { _hoData = o.hoData || null; _hoDescLabels = o.descLabels || []; if (_hoData) $('hoStatus').textContent = 'Editing: ' + Object.keys(_hoData).length + ' store(s) loaded (re-upload to replace).'; }
    else {
      _refData = o.refData || null;
      if (_refData && $('refStatus')) $('refStatus').textContent = 'Editing: ' + Object.keys(_refData.byStore || {}).length + ' store(s) · fields: ' + (_refData.fields || []).join(', ') + ' (re-upload to replace).';
      _openQs = ensureQuestionFlagDefaults(o.questions || []); clearQForm(); renderOpenQs();
    }
  }
  fillStartFields(o); fillDueFields(o); _tpl = 'blank'; paintTpl();
  if ($('amValToggle')) { $('amValToggle').checked = (o.amValidation !== false); try { $('amValToggle').dispatchEvent(new Event('change')); } catch (e) { } }
  var nm = $('newSubjName'); if (nm && nm.scrollIntoView) nm.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function editSubject(o) {
  _editId = o.id; _editSubjHasSubs = false; loadSubjectIntoForm(o); if ($('newSubjAlertWrap')) $('newSubjAlertWrap').style.display = 'none';
  db.collection('submissions').where('subjectId', '==', o.id).limit(1).get().then(function (qs) { _editSubjHasSubs = !qs.empty; if (_editSubjHasSubs) toast('Note: this survey already has submissions — add new questions at the end'); }).catch(function () { });
  var sv = $('btnSaveSubject'); if (sv) sv.textContent = 'Update survey'; $('bldTitle').textContent = 'Edit survey';
  toast('Editing “' + (o.name || '') + '” — make changes and Update.');
}
function copySubject(o) {
  _editId = null; loadSubjectIntoForm(o); if ($('newSubjAlertWrap')) $('newSubjAlertWrap').style.display = 'flex';
  $('newSubjName').value = (o.name || 'Subject') + ' (copy)';
  var sv = $('btnSaveSubject'); if (sv) sv.textContent = 'Save and go live';
  toast('Copied “' + (o.name || '') + '” — edit and Save as a new survey.');
}
function resetSubjectForm() {
  _editId = null; if ($('newSubjAlertWrap')) $('newSubjAlertWrap').style.display = 'flex'; _picShots = [{ label: '', sample: '', note: '' }]; _activeShot = 0; _openQs = []; _hoData = null; _hoDescLabels = null; _refData = null; _scopeStores = null;
  $('newSubjName').value = ''; $('newGuidelines').value = '';
  if ($('newStartDate')) $('newStartDate').value = ''; if ($('newStartTime')) $('newStartTime').value = ''; fillDueFields(null); $('bldTitle').textContent = 'New survey';
  if ($('picDeptOn')) $('picDeptOn').checked = false; if ($('picDept')) { $('picDept').value = ''; $('picDept').style.display = 'none'; }
  $('scopeToggle').checked = false; toggleScope(); renderShotRows(); clearQForm(); renderOpenQs(); $('hoStatus').textContent = ''; if ($('refStatus')) $('refStatus').textContent = '';
  if ($('amValToggle')) { $('amValToggle').checked = true; try { $('amValToggle').dispatchEvent(new Event('change')); } catch (e) { } }
  var sv = $('btnSaveSubject'); if (sv) sv.textContent = 'Save and go live';
}
var _activeShot = 0;
function addShot(label, sample, note) { _picShots.push({ label: label || '', sample: sample || '', note: note || '' }); _activeShot = _picShots.length - 1; renderShotRows(); }
function removeShot(i) { _picShots.splice(i, 1); if (!_picShots.length) _picShots.push({ label: '', sample: '', note: '' }); if (_activeShot >= _picShots.length) _activeShot = _picShots.length - 1; renderShotRows(); }
function setShotSample(i, dataURL) { if (_picShots[i]) { _picShots[i].sample = dataURL; renderShotRows(); } }
function shotFromImg(img) { var i = _activeShot; if (!_picShots[i]) i = 0; setShotSample(i, imgToDataURL(img, 820, 110)); }
function handleShotFiles(files) { var arr = Array.prototype.slice.call(files); if (!arr.length) return; var f = arr[0]; if (!/^image\//.test(f.type)) return; blobToImg(f, function (im) { if (im) shotFromImg(im); }); }
function renderShotRows() {
  var box = $('picShotList'); if (!box) return; box.innerHTML = '';
  _picShots.forEach(function (s, i) {
    var row = document.createElement('div'); row.className = 'q-card'; row.style.cssText = 'padding:10px;margin-bottom:8px' + (i === _activeShot ? ';outline:2px solid var(--blue)' : '');
    var sampHtml = s.sample
      ? '<div class="shot-samp" data-i="' + i + '" style="position:relative;width:64px;height:64px;flex:none;cursor:pointer"><img src="' + safeSrc(s.sample) + '" style="width:64px;height:64px;object-fit:cover;border-radius:8px"><button data-rm="' + i + '" style="position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:none;background:var(--pink);color:#fff;cursor:pointer">×</button></div>'
      : '<div class="shot-samp" data-i="' + i + '" style="width:64px;height:64px;flex:none;border:1.5px dashed var(--border);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--text3);text-align:center;cursor:pointer">+ sample</div>';
    row.innerHTML = '<div style="display:flex;gap:10px;align-items:center">' +
      '<div class="q-no">' + (i + 1) + '</div>' + sampHtml +
      '<div style="flex:1"><input class="form-control shot-lab" data-i="' + i + '" placeholder="Shot ' + (i + 1) + ' name — e.g. Front view" value="' + esc(s.label || '') + '"></div>' +
      (_picShots.length > 1 ? '<button class="btn btn-xs btn-red" data-del="' + i + '" title="Remove shot">✕</button>' : '') +
      '</div>' +
      '<div style="margin-top:8px;margin-left:64px"><textarea class="form-control shot-note" data-i="' + i + '" rows="3" placeholder="Guideline for THIS shot — ONE point per line (each line becomes a bullet for the store):&#10;White size sticker on each jeans (left side)&#10;Colour shelf strip on each shelf&#10;Sunboard installed, clean view">' + esc(s.note || '') + '</textarea></div>';
    box.appendChild(row);
  });
  box.querySelectorAll('.shot-lab').forEach(function (inp) {
    inp.addEventListener('focus', function () { _activeShot = Number(this.getAttribute('data-i')); markActiveShot(); });
    inp.addEventListener('input', function () { var i = Number(this.getAttribute('data-i')); if (_picShots[i]) _picShots[i].label = this.value; });
  });
  box.querySelectorAll('.shot-note').forEach(function (ta) {
    ta.addEventListener('focus', function () { _activeShot = Number(this.getAttribute('data-i')); markActiveShot(); });
    ta.addEventListener('input', function () { var i = Number(this.getAttribute('data-i')); if (_picShots[i]) _picShots[i].note = this.value; });
  });
  box.querySelectorAll('.shot-samp').forEach(function (el) {
    el.addEventListener('click', function (e) { if (e.target && e.target.getAttribute('data-rm') != null) return; _activeShot = Number(this.getAttribute('data-i')); markActiveShot(); $('shotFileFallback').click(); });
    el.addEventListener('dragover', function (e) { e.preventDefault(); this.style.opacity = '0.6'; });
    el.addEventListener('dragleave', function () { this.style.opacity = ''; });
    el.addEventListener('drop', function (e) { e.preventDefault(); this.style.opacity = ''; _activeShot = Number(this.getAttribute('data-i')); if (e.dataTransfer && e.dataTransfer.files) handleShotFiles(e.dataTransfer.files); });
  });
  box.querySelectorAll('button[data-rm]').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); setShotSample(Number(this.getAttribute('data-rm')), ''); }); });
  box.querySelectorAll('button[data-del]').forEach(function (b) { b.addEventListener('click', function () { removeShot(Number(this.getAttribute('data-del'))); }); });
}
function markActiveShot() { var rows = $('picShotList').children; for (var i = 0; i < rows.length; i++) rows[i].style.outline = (i === _activeShot ? '2px solid var(--blue)' : 'none'); }
function toggleSubjType() { var t = $('newSubjType').value; $('picFields').style.display = t === 'pic' ? 'block' : 'none'; $('dataFields').style.display = t === 'data' ? 'block' : 'none'; paintTpl(); }
function toggleDataMode() { var m = $('newDataMode').value; $('openBuilder').style.display = m === 'open' ? 'block' : 'none'; $('sysphyUploader').style.display = m === 'sysphy' ? 'block' : 'none'; paintTpl(); }
var _scopeStores = null;
function toggleScope() {
  var sel = $('scopeToggle').checked;
  $('scopeUploader').style.display = sel ? 'block' : 'none';
  $('scopeLbl').textContent = sel ? 'Selected stores only' : 'All stores';
  $('scopeHint').textContent = sel ? 'Upload an Excel of St Cd — only those stores will see this survey' : 'Every store in the master will see this survey';
  if (!sel) { _scopeStores = null; $('scopeStatus').textContent = ''; }
}
function onScopeUpload(file) {
  if (!file) return; loader(true, 'Reading store list…'); var r = new FileReader();
  r.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' }), rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }), set = {};
      for (var i = 1; i < rows.length; i++) { var sc = (rows[i][0] || '').toString().trim().toUpperCase(); if (sc) set[sc] = 1; }
      _scopeStores = Object.keys(set); loader(false);
      $('scopeStatus').textContent = _scopeStores.length ? ('Loaded ' + _scopeStores.length + ' store code(s).') : 'No store codes found in column A.';
    } catch (err) { loader(false); toast('Excel error: ' + err.message); }
  };
  r.readAsArrayBuffer(file);
}
var _openQs = [];
var _editQIdx = -1;   // index in _openQs currently being edited (-1 = adding new)
