/* Execution Check v1.0 — am */
'use strict';
/* ==========================================================================
   === 7B. AM VALIDATION LAYER (v24) ========================================
   AM logs in with Emp Code (mapped via Store Master "AM Code"). Camera/selfie
   is mandatory, geo-fence is NOT. AM sees every store under him for a task,
   opens each one and marks it Validated / Re-Edit (fixes it himself) /
   Re-do (pushes it back to the store). When every submitted store is handled
   he does one Final Submission for that task.
   ========================================================================== */
var _amTask = null;          // { subj:{}, rows:[{store, sub}] }
var _amRec = null;           // row currently open in scrAMReview
var _amGrpPatch = null;      // v36 — recomputed tracker group check on AM Re-Edit
var _amEditMode = false;     // AM is editing the store's answers
var _amEditPics = null;      // pic re-edit working copy
var _amCamIdx = -1;

function amValOn(s) { return !!s && s.amValidation !== false; }   // undefined (pre-v24 tasks) => ON
function amStateOf(o) {
  if (!o) return 'none';
  if (o.amStatus === 'redo') return 'redo';
  if (o.amStatus === 'validated') return (o.amAction === 'Re-Edit') ? 'edit' : 'ok';
  return 'pending';
}
function amBanner(st) {
  if (st === 'ok') return '<span class="am-banner ok">✓ VALIDATED</span>';
  if (st === 'edit') return '<span class="am-banner edit">✓ VALIDATED · RE-EDITED</span>';
  if (st === 'redo') return '<span class="am-banner redo">SENT FOR RE-DO</span>';
  if (st === 'pending') return '<span class="am-banner wait">● PENDING VALIDATION</span>';
  if (st === 'sub') return '<span class="am-banner ok">SUBMITTED · NO AM CHECK</span>';
  return '<span class="am-banner wait">◻ NOT SUBMITTED</span>';
}
function amWho() { return S.empName + ' (' + S.empcode + ') · ' + (S.role === 'zfm' ? 'ZFM' : 'AM'); }

function amStoreCodes() { return (S.amStores || []).map(function (s) { return s.code; }); }
function amSubjInScope(subj, code) { return subj.scope !== 'select' || (Array.isArray(subj.storeList) && subj.storeList.indexOf(code) > -1); }
function amScopedStores(subj) { return (S.amStores || []).filter(function (s) { return amSubjInScope(subj, s.code); }); }

function enterAM() {
  try { linkConsentIdentity(S.role, S.empcode, S.empName, ''); } catch (e) { }
  saveSession();
  showScreen('scrAM'); renderAMHome(); openFromLink();
}
function amEnsureStores(cb) {
  if (S.amStores && S.amStores.length) { cb(); return; }
  loader(true, 'Loading your stores…');
  db.collection('stores').where(S.role === 'zfm' ? 'zfmCode' : 'amCode', '==', String(S.empcode)).get().then(function (qs) {
    loader(false); var arr = []; qs.forEach(function (d) { var o = d.data(); o.code = o.code || d.id; arr.push(o); });
    arr.sort(function (a, b) { return (a.code || '').localeCompare(b.code || ''); });
    S.amStores = arr; cb();
  }).catch(function (e) { loader(false); toast('Could not load stores: ' + e.message); S.amStores = S.amStores || []; cb(); });
}
/* active + started + AM-validation-enabled + applicable to at least one of my stores */
function amActiveSubjects(type, cb) {
  db.collection('subjects').where('active', '==', true).get().then(function (qs) {
    var codes = amStoreCodes(), arr = [];
    qs.forEach(function (d) {
      var o = d.data(); o.id = d.id;
      if (type && o.type !== type) return;
      /* every started survey that covers one of my stores is listed; the tag shows whether it needs my check */
      if (!startReached(o)) return;
      var any = codes.some(function (c) { return amSubjInScope(o, c); });
      if (any) arr.push(o);
    });
    cb(arr);
  }).catch(function (e) { toast('Load failed: ' + e.message); cb([]); });
}
/* Tag for one survey on the AM's Surveys list. Only "To validate" asks for action. */
function amSurveyTag(s, done, stat) {
  stat = stat || { n: 0, sub: 0, pend: 0 };
  if (done) return { tag: '<span class="badge badge-green">✓ Final submitted</span>', color: 'var(--green)' };
  if (!amValOn(s)) return { tag: '<span class="badge badge-gray">No AM check · ' + stat.sub + ' of ' + stat.n + ' submitted</span>', color: 'var(--border)' };
  if (stat.pend > 0) return { tag: '<span class="badge badge-amber">● To validate · ' + stat.pend + '</span>', color: '#F9A825' };
  if (stat.sub > 0) return { tag: '<span class="badge badge-blue">Ready for final · ' + stat.sub + ' of ' + stat.n + '</span>', color: 'var(--blue)' };
  return { tag: '<span class="badge badge-gray">Waiting for stores · 0 of ' + stat.n + '</span>', color: 'var(--border)' };
}
/* per survey: how many of my stores submitted, and how many still wait for my check */
function amSurveyStats(subjs, cb) {
  var out = {}, left = subjs.length;
  if (!left) { cb(out); return; }
  subjs.forEach(function (s) {
    loadSubsLight(function (subs) {
      var m = {}; (subs || []).forEach(function (o) { m[o.storeCode] = o; });
      var st = { n: amScopedStores(s).length, sub: 0, pend: 0 };
      amScopedStores(s).forEach(function (x) { var o = m[x.code]; if (!o) return; st.sub++; if (amValOn(s) && amStateOf(o) === 'pending') st.pend++; });
      out[s.id] = st;
      if (--left === 0) cb(out);
    }, false, s.id);
  });
}
function amPaintSubjects(t, arr, fin, stats) {
  $('amSubjHdr').textContent = 'Surveys';
  var box = $('amSubjectList'); box.innerHTML = '';
  arr.forEach(function (s) {
    var done = !!fin[s.id], n = amScopedStores(s).length;
    var c = document.createElement('div'); c.className = 's-card';
    
    var tg = amSurveyTag(s, done, (stats || {})[s.id]);
    c.innerHTML = '<div class="s-card-accent" style="background:' + tg.color + '"></div>' +
      '<div class="s-card-in"><div class="s-card-top"><div><div class="s-card-name">' + esc(s.name) + '</div>' +
      '<div class="s-card-loc">' + n + ' store(s) under you' + (s.type === 'data' ? ' · ' + (s.dataMode === 'sysphy' ? 'Sys vs Phy' : 'Raw Data') : '') + '</div></div>' +
      '<div class="s-card-right">' + tg.tag + '</div></div></div>';
    c.addEventListener('click', function () { openAMSubject(s); });
    box.appendChild(c);
  });
  showScreen('scrAMSubject');
}
function openAMSubject(subj, code) {
  loader(true, 'Loading store data…');
  db.collection('submissions').where('subjectId', '==', subj.id).get().then(function (qs) {
    var byStore = {}; qs.forEach(function (d) { var o = d.data(); o._id = d.id; byStore[o.storeCode] = o; });
    var rows = amScopedStores(subj).map(function (st) { return { store: st, sub: byStore[st.code] || null }; });
    _amTask = { subj: subj, rows: rows };
    loader(false);
    $('amTaskName').textContent = subj.name;
    $('amTaskTag').textContent = (subj.type === 'pic' ? 'Execution Picture' : 'Data Form') + ' · tap a store to check';
    $('amHdrChip').textContent = rows.length + ' stores';
    if ($('amStoreSearch')) $('amStoreSearch').value = '';
    renderAMStoreList();
    var one = code && rows.filter(function (r) { return r.store.code === code && r.sub; })[0]; if (one) openAMStore(one); else showScreen('scrAMStores');
  }).catch(function (e) { loader(false); toast(e.message); });
}
function amProgress() {
  var submitted = 0, handled = 0;
  (_amTask.rows || []).forEach(function (r) { if (r.sub) { submitted++; if (amStateOf(r.sub) !== 'pending') handled++; } });
  return { submitted: submitted, handled: handled, total: (_amTask.rows || []).length };
}
function renderAMStoreList(hostEl, readOnly) {
  var box = hostEl || $('amStoreList'); if (!box || !_amTask) return;
  var q = (!hostEl && $('amStoreSearch') ? ($('amStoreSearch').value || '') : '').toLowerCase().trim();
  box.innerHTML = '';
  var p = amProgress();
  var offAM = !amValOn(_amTask.subj);   /* AM check switched off for this survey: view only */
  if (!hostEl) {
    var pctDone = p.submitted ? Math.round((p.handled / p.submitted) * 100) : 0;
    if ($('amProgBar')) $('amProgBar').style.width = pctDone + '%';
    if ($('amProgTxt')) $('amProgTxt').textContent = offAM ? p.submitted + ' of ' + p.total + ' store(s) submitted · no AM check for this survey' : p.handled + ' of ' + p.submitted + ' submitted store(s) validated · ' + (p.total - p.submitted) + ' store(s) yet to submit';
    var fb = $('btnAMFinal'); if (fb) { fb.style.display = offAM ? 'none' : ''; var ready = p.submitted > 0 && p.handled === p.submitted; fb.style.opacity = ready ? '1' : '.55'; fb.textContent = ready ? '✓ Final Submission' : '✓ Final Submission (' + (p.submitted - p.handled) + ' left)'; }
  }
  var list = _amTask.rows.filter(function (r) { return !q || ((r.store.code || '') + ' ' + (r.store.name || '')).toLowerCase().indexOf(q) > -1; });
  if (!list.length) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No stores match</div></div>'; return; }
  list.forEach(function (r) {
    var st = (offAM && r.sub) ? 'sub' : amStateOf(r.sub);
    var c = document.createElement('div'); c.className = 's-card am-store-card ' + (st === 'ok' || st === 'edit' || st === 'redo' ? st : '');

    var who = r.sub ? ((r.sub.designation || '') + ' ' + (r.sub.empName || '') + (r.sub.ts ? ' · ' + new Date(r.sub.ts).toLocaleString() : '')) : 'Store has not submitted yet';
    c.innerHTML = '<div class="s-card-accent" style="background:' + (st === 'ok' || st === 'edit' || st === 'sub' ? 'var(--green)' : st === 'redo' ? 'var(--red)' : st === 'pending' ? '#F9A825' : 'var(--border)') + '"></div>' +
      '<div class="s-card-in"><div class="s-card-top"><div><div class="s-card-name">' + esc(r.store.code) + ' · ' + esc(r.store.name || '') + '</div>' +
      '<div class="s-card-loc">' + esc(who) + '</div>' +
      '<div style="margin-top:6px">' + amBanner(st) + '</div>' +
      (r.sub && r.sub.amRemark ? '<div class="small" style="color:var(--red);margin-top:4px">' + esc(r.sub.amRemark) + '</div>' : '') +
      '</div><div class="s-card-right"><span class="badge ' + (r.sub ? 'badge-blue' : 'badge-gray') + '">' + (r.sub ? 'Open ›' : '—') + '</span></div></div></div>';
    if (r.sub && !readOnly && !offAM) c.addEventListener('click', function () { openAMStore(r); });
    else if (r.sub) c.addEventListener('click', function () { showSubDetailObj(r.sub); });
    box.appendChild(c);
  });
}
/* ---- store review screen ---- */
function openAMStore(rec) {
  if (!amValOn(_amTask.subj)) { showSubDetailObj(rec.sub); return; }   /* no AM check: view only */
  _amRec = rec; _amEditMode = false; _amEditPics = null;
  $('amRevStore').textContent = rec.store.code + ' · ' + (rec.store.name || '');
  $('amRevTask').textContent = _amTask.subj.name;
  $('amRevChip').textContent = (rec.sub.type === 'pic' ? 'Picture' : 'Data');
  renderAMReview();
  showScreen('scrAMReview');
}
function renderAMReview() {
  var host = $('amRevHost'), o = _amRec.sub, subj = _amTask.subj;
  host.innerHTML = '';
  var st = amStateOf(o);
  var head = document.createElement('div'); head.className = 'info-box'; head.style.marginBottom = '10px';
  head.innerHTML = '<div>' + amBanner(st) + '</div><div class="small text2" style="margin-top:6px">Filled by <b>' + esc((o.designation || '') + ' ' + (o.empName || '')) + '</b>' + (o.empcode ? ' (' + esc(o.empcode) + ')' : '') + ' · ' + (o.ts ? new Date(o.ts).toLocaleString() : '') + (o.gps ? ' · ' + esc(o.gps) : '') + '</div>' +
    (o.amValidatedBy ? '<div class="small text2" style="margin-top:4px">AM action: <b>' + esc(o.amAction || '') + '</b> by ' + esc(o.amValidatedBy) + ' · ' + (o.amValidatedAt ? new Date(o.amValidatedAt).toLocaleString() : '') + '</div>' : '');
  host.appendChild(head);
  if (o.selfie) { var sf = document.createElement('div'); sf.style.marginBottom = '10px'; sf.innerHTML = '<div class="rem-lbl">Store selfie</div><img src="' + safeSrc(o.selfie) + '" style="width:110px;border-radius:8px">'; host.appendChild(sf); }

  if (o.type === 'pic') { amRenderPics(host, o); }
  else if (o.rows) { amRenderSysPhy(host, o); }
  else { amRenderAnswers(host, subj, o); }

  $('amRevEditFoot').style.display = _amEditMode ? 'block' : 'none';
  $('amRevActFoot').style.display = _amEditMode ? 'none' : 'block';
}
function amRenderPics(host, o) {
  var pics = _amEditMode ? _amEditPics : ((o.pics && o.pics.length) ? o.pics : (o.pic ? [o.pic] : []));
  var meta = o.viewMeta || [];
  var w = document.createElement('div');
  w.innerHTML = '<div class="rem-lbl">Photo(s) submitted — ' + pics.length + '</div>';
  host.appendChild(w);
  pics.forEach(function (p, i) {
    var c = document.createElement('div'); c.className = 'ms-q';
    c.innerHTML = '<div class="ms-q-t"><span class="qn-chip">' + (i + 1) + '</span><span class="qn-txt">' + esc((meta[i] && meta[i].label) || ('Photo ' + (i + 1))) + '</span></div>' +
      '<img src="' + safeSrc(p) + '" style="width:100%;border-radius:8px;margin:6px 0">' +
      '<div class="small text3">' + (meta[i] && meta[i].score != null ? 'gate ' + meta[i].score + '%' : '') + ((meta[i] && meta[i].flagged) ? ' · <b style="color:var(--red)">flagged (forced submit)</b>' : '') + '</div>' +
      (_amEditMode ? '<button type="button" class="btn btn-blue btn-sm am-recap" data-i="' + i + '" style="margin-top:6px">Re-capture this shot</button>' : '');
    host.appendChild(c);
  });
  if (_amEditMode) {
    var bs = host.querySelectorAll('.am-recap');
    for (var k = 0; k < bs.length; k++) bs[k].addEventListener('click', function () { openAMCam(Number(this.getAttribute('data-i'))); });
  }
}
function amRenderSysPhy(host, o) {
  var labels = o.descLabels || [];
  var w = document.createElement('div');
  var h = '<div class="rem-lbl">System vs Physical</div><div class="tbl-wrap"><table class="tbl"><thead><tr>' + labels.map(function (l) { return '<th>' + esc(l) + '</th>'; }).join('') + '<th>Sys</th><th>Phy</th><th>Diff</th><th>Diff %</th></tr></thead><tbody>';
  h += (o.rows || []).map(function (r, i) {
    var ds = r.descs || (r.desc != null ? [r.desc] : []);
    var phyCell = _amEditMode ? '<input class="fd-i am-phy" inputmode="numeric" data-i="' + i + '" value="' + esc(r.phy) + '" style="width:80px">' : esc(r.phy);
    return '<tr>' + ds.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '<td>' + esc(r.sys) + '</td><td>' + phyCell + '</td><td>' + esc(r.diff) + '</td><td style="color:' + (r.diff !== 0 ? 'var(--red)' : 'var(--green)') + '">' + esc(r.diffPct != null ? r.diffPct : r.shrinkPct) + '%</td></tr>';
  }).join('');
  h += '</tbody></table></div>';
  w.innerHTML = h; host.appendChild(w);
}
function amRenderAnswers(host, subj, o) {
  if (!_amEditMode) {
    var w = document.createElement('div'); w.innerHTML = grpSummaryHtml(o) + '<div class="rem-lbl">Answers submitted</div>'; host.appendChild(w);
    (o.answers || []).forEach(function (a, i) {
      var val = a.value;
      if (a.type === 'physcount') val = 'Phy ' + a.value + ' · Diff ' + a.diff + ' · ' + (a.diffPct != null ? a.diffPct : a.shrinkPct) + '%';
      var vHtml = ansExtraHtml(a, o) || ((a.type === 'livepic' && a.photo) ? '<img src="' + safeSrc(a.photo) + '" style="width:100%;max-width:260px;border-radius:8px;margin-top:6px">' : esc(val || '—'));
      var c = document.createElement('div'); c.className = 'ms-q';
      var qdef = ((subj && subj.questions) || [])[a.qIdx != null ? a.qIdx : i] || null;
      c.innerHTML = '<div class="ms-q-t"><span class="qn-chip">Q' + (i + 1) + '</span><span class="qn-txt">' + esc(a.label) + '</span></div>' + (qdef ? refImgHtml(qdef, a.qIdx != null ? a.qIdx : i) : '') + (a.refOn ? '<div class="small" style="color:var(--green);margin-bottom:4px">As per HO record (' + esc(a.refField || '') + '): ' + esc(a.refValue || '—') + '</div>' : '') + '<div>' + vHtml + '</div>' + (a.hoDetail ? '<div class="small" style="color:var(--bad);margin-top:4px"><b>Details for HO:</b> ' + esc(a.hoDetail) + '</div>' : '') + (a.remark ? '<div class="small" style="color:var(--blue);margin-top:4px">' + esc(a.remark) + '</div>' : '');
      host.appendChild(c); paintRefImgs(c);
    });
    return;
  }
  // editable — rebuild the store form and pre-fill it with what the store submitted
  var wrap = document.createElement('div'); host.appendChild(wrap);
  renderOpenForm(subj, wrap);
  amPrefillForm(wrap, subj, o);
}
function amPrefillForm(host, subj, o) {
  var byIdx = {}, byLabel = {}; (o.answers || []).forEach(function (a, ai) { byIdx[a.qIdx != null ? a.qIdx : ai] = a; byLabel[a.label] = a; });
  (subj.questions || []).forEach(function (q, k) {
    var a = byIdx[k] || byLabel[q.label]; if (!a) return;   /* v42 — match by question number first (labels can repeat) */
    if (q.type === 'choice') { var r = host.querySelector('input[name="q' + k + '"][value="' + (a.value || '').replace(/"/g, '\\"') + '"]'); if (r) r.checked = true; }
    else if (q.type === 'multi') { var vals = a.values || String(a.value || '').split(',').map(function (x) { return x.trim(); }); var cks = host.querySelectorAll('input[type="checkbox"][data-i="' + k + '"]'); for (var m = 0; m < cks.length; m++) cks[m].checked = vals.indexOf(cks[m].value) > -1; }
    else if (q.type === 'rating') { var wr = host.querySelector('.ms-stars[data-i="' + k + '"]'); if (wr) { var hid = wr.querySelector('input'); if (hid) hid.value = a.value || ''; var stars = wr.querySelectorAll('.ms-star'); for (var t = 0; t < stars.length; t++) stars[t].classList.toggle('on', Number(stars[t].getAttribute('data-v')) <= Number(a.value || 0)); } }
    else if (q.type === 'livepic') { var slot = host.querySelector('.q-pic[data-i="' + k + '"]'); if (slot && a.photo) { slot.setAttribute('data-val', a.photo); slot.innerHTML = '<img src="' + safeSrc(a.photo) + '" style="width:100%;max-width:260px;border-radius:8px;display:block;margin:6px 0">'; } }
    else if (q.type === 'pendlines') { var pcard = host.querySelector('.ms-q[data-qi="' + k + '"]'); if (pcard) pendPrefill(pcard, host, q, k, a); }
    else if (q.type === 'artlines') { var abox = host.querySelector('.q-art[data-i="' + k + '"]'); if (abox) { var al = a.lines || []; abox.innerHTML = (al.length ? al : [{}]).map(artRowHtml).join(''); var acard = abox.closest('.ms-q'); if (acard && acard._artRecalc) acard._artRecalc(); } }
    else if (q.type === 'fileproof') { var pbx = host.querySelector('.q-proof[data-i="' + k + '"]'); if (pbx) { pbx.parentNode.innerHTML = '<div class="small text2">Signed proof kept as submitted by the store (' + esc(a.pages || 0) + ' page(s)).</div>'; } }
    else if (q.type === 'dispcheck') { var dbx = host.querySelector('.q-disp[data-i="' + k + '"]'); if (dbx) { dbx.parentNode.innerHTML = '<div class="small text2">Display photos kept as submitted by the store (' + esc(a.photos || 0) + ' photo(s)).</div>'; } }
    else { var gin = host.querySelector('.q-inp[data-i="' + k + '"]'); if (gin) { gin.value = a.value != null ? a.value : ''; try { gin.dispatchEvent(new Event('input')); } catch (e) { } } }
    if (q.remarks) { var rem = host.querySelector('.q-rem[data-i="' + k + '"]'); if (rem) rem.value = a.remark || ''; }
    if (q.hoDetail) { var hdt = host.querySelector('.q-hodet[data-i="' + k + '"]'); if (hdt) hdt.value = a.hoDetail || ''; }
  });
  try { hoDetailPaint(subj, host); } catch (e) { }
  if (o.grpChk) host.querySelectorAll('.grp-reason').forEach(function (t) { var g = o.grpChk[t.getAttribute('data-g')]; if (g && g.reason) t.value = g.reason; });
  try { grpPaint(subj, host); } catch (e) { }
  try { applyBranchVisibility(subj, host); } catch (e) { }
}
/* AM re-capture camera (pic tasks) */
function openAMCam(i) {
  _amCamIdx = i;
  $('amCamTitle').textContent = 'Re-capture photo ' + (i + 1);
  $('ovAMCam').classList.add('show');
  startCam('amCamVid', 'environment', function (ok, msg) { if (!ok) toast(msg || 'Camera error'); });
}
function closeAMCam() { stopCam(); $('ovAMCam').classList.remove('show'); _amCamIdx = -1; }
function shootAMCam() {
  if (!camStream) { toast('Camera not ready'); return; }
  var u = compressToKB('amCamVid', 64);
  if (!u) { toast('Capture failed — try again'); return; }
  if (_amEditPics && _amCamIdx > -1) _amEditPics[_amCamIdx] = u;
  closeAMCam(); renderAMReview(); toast('Photo replaced — save to confirm');
}
/* ---- AM actions ---- */
function amStartEdit() {
  var o = _amRec.sub;
  if (o.type === 'pic') _amEditPics = ((o.pics && o.pics.length) ? o.pics.slice() : (o.pic ? [o.pic] : []));
  _amEditMode = true; renderAMReview(); $('amRevHost').scrollTop = 0;
  toast(o.type === 'pic' ? 'Re-capture any shot, then save' : 'Correct the answers, then save');
}
function amCancelEdit() { _amEditMode = false; _amEditPics = null; renderAMReview(); }
function amSaveEdit() {
  var o = _amRec.sub, subj = _amTask.subj, host = $('amRevHost'), patch = {};
  if (o.type === 'pic') {
    if (!_amEditPics || !_amEditPics.length) { toast('Nothing to save'); return; }
    patch.pics = _amEditPics.slice(); patch.pic = _amEditPics[0];
  } else if (o.rows) {
    var ins = host.querySelectorAll('.am-phy'), out = (o.rows || []).slice(), bad = false;
    for (var i = 0; i < ins.length; i++) {
      var v = ins[i].value; if (v === '' || isNaN(Number(v))) { bad = true; break; }
      var idx = Number(ins[i].getAttribute('data-i')), r = out[idx];
      var sys = Number(r.sys), phy = Number(v), diff = sys - phy, shr = sys === 0 ? 0 : (diff / sys) * 100;
      out[idx] = { desc: r.desc, descs: r.descs, sys: sys, phy: phy, diff: diff, diffPct: Number(shr.toFixed(2)), shrinkPct: Number(shr.toFixed(2)) };
    }
    if (bad) { toast('Fill all physical counts'); return; }
    patch.rows = out;
  } else {
    _amGrpPatch = null;
    var res = amCollectAnswers(subj, host); if (!res) return;
    patch.answers = res;
    if (_amGrpPatch) { for (var gk in _amGrpPatch) if (_amGrpPatch.hasOwnProperty(gk)) patch[gk] = _amGrpPatch[gk]; }
  }
  amCommit('Re-Edit', '', patch);
}
/* mirror of the store-side extraction, used when the AM corrects a Raw Data form (v26: respects branching) */
function amCollectAnswers(subj, host) {
  var CR = collectOpenAnswers(subj, host, 'am');
  if (CR.err) { toast(CR.err); return null; }
  var GC = CR.GC;
  if (GC.chk) { _amGrpPatch = { grpChk: GC.chk, altUsed: !!GC.altUsed, qtyMismatch: Object.keys(GC.chk).some(function (g) { return GC.chk[g].diff !== 0; }) }; }
  return CR.ans;
}
function amValidateOk() { amCommit('All ok', '', {}); }
function amRedoToStore() {
  askText('Send back to the store', 'What must the store correct? They will see this reason.', 'Send back', function (remark) { amCommit('Re-do', remark, {}); });
}
function amCommit(action, remark, patch) {
  var o = _amRec.sub;
  var upd = {
    amAction: action,
    amStatus: (action === 'Re-do') ? 'redo' : 'validated',
    amRemark: remark || '',
    amCode: S.empcode, amValidatedBy: amWho(), amValidatedAt: nowISO(),
    amSelfie: S.selfie || ''
  };
  if (action === 'Re-do') { upd.reviewStatus = 'rejected'; upd.reviewRemark = remark; upd.reviewedBy = amWho(); upd.reviewedAt = nowISO(); upd.mailedAt = ''; }
  if (action === 'Re-Edit') { upd.amEdited = true; }
  for (var k in patch) if (patch.hasOwnProperty(k)) upd[k] = patch[k];
  loader(true, 'Saving…');
  db.collection('submissions').doc(o._id).update(upd).then(function () {
    loader(false);
    for (var k2 in upd) if (upd.hasOwnProperty(k2)) o[k2] = upd[k2];
    _amEditMode = false; _amEditPics = null;
    toast(action === 'Re-do' ? 'Sent back to store for Re-do' : (action === 'Re-Edit' ? 'Saved & marked Validated' : '✓ Marked Validated'));
    renderAMStoreList(); showScreen('scrAMStores');
  }).catch(function (e) { loader(false); toast(e.message); });
}
function amFinalSubmit() {
  if (!_amTask) return;
  var p = amProgress();
  if (!p.submitted) { toast('No store under you has submitted this task yet'); return; }
  if (p.handled < p.submitted) { toast((p.submitted - p.handled) + ' store(s) still pending validation'); return; }
  var counts = { ok: 0, edit: 0, redo: 0 };
  _amTask.rows.forEach(function (r) { var st = amStateOf(r.sub); if (st === 'ok') counts.ok++; else if (st === 'edit') counts.edit++; else if (st === 'redo') counts.redo++; });
  if (!confirm('Final submission for “' + _amTask.subj.name + '”?\n\nAll ok: ' + counts.ok + '\nRe-Edited by you: ' + counts.edit + '\nSent for Re-do: ' + counts.redo + '\nNot submitted by store: ' + (p.total - p.submitted))) return;
  loader(true, 'Submitting…');
  var doc = {
    subjectId: _amTask.subj.id, subjectName: _amTask.subj.name, type: _amTask.subj.type,
    amCode: S.empcode, amName: S.empName, selfie: S.selfie || '',
    storesTotal: p.total, storesSubmitted: p.submitted, allOk: counts.ok, reEdited: counts.edit, reDo: counts.redo,
    storeCodes: _amTask.rows.filter(function (r) { return !!r.sub; }).map(function (r) { return r.store.code; }),
    ts: nowISO()
  };
  db.collection('amvalidations').doc(_amTask.subj.id + '__' + S.empcode).set(doc).then(function () {
    loader(false); AH.fin[_amTask.subj.id] = 1; doneMsgAM('Final submission done for “' + _amTask.subj.name + '” — ' + p.handled + ' store(s) validated.');
  }).catch(function (e) { loader(false); toast(e.message); });
}
/* ---- ADMIN: AM View page (admin sees & drives the same console) ---- */
var _avStores = [];
function renderAMViewTab() {
  var sel = $('avAM'); if (!sel) return;
  if (_avStores.length) { amvFillSelectors(); return; }
  loader(true, 'Loading…');
  Promise.all([db.collection('stores').get(), db.collection('subjects').get()]).then(function (res) {
    loader(false);
    _avStores = []; res[0].forEach(function (d) { var o = d.data(); o.code = o.code || d.id; _avStores.push(o); });
    _avSubjects = []; res[1].forEach(function (d) { var o = d.data(); o.id = d.id; if (amValOn(o)) _avSubjects.push(o); });
    amvFillSelectors();
  }).catch(function (e) { loader(false); toast(e.message); });
}
var _avSubjects = [];
function amvFillSelectors() {
  var ams = {}, sel = $('avAM');
  _avStores.forEach(function (s) { if (s.amCode) { if (!ams[s.amCode]) ams[s.amCode] = { name: s.amName || s.amCode, n: 0 }; ams[s.amCode].n++; } });
  var keys = Object.keys(ams).sort(function (a, b) { return (ams[a].name || '').localeCompare(ams[b].name || ''); });
  var cur = sel.value;
  sel.innerHTML = '<option value="">— Select AM —</option>' + keys.map(function (k) { return '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(ams[k].name) + ' · ' + esc(k) + ' (' + ams[k].n + ')</option>'; }).join('');
  var ss = $('avSubject'), cs = ss.value;
  var list = _avSubjects.slice().sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); });
  ss.innerHTML = '<option value="">— Select task —</option>' + list.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === cs ? ' selected' : '') + '>' + esc(s.name) + (s.active ? '' : ' (off)') + '</option>'; }).join('');
  $('avMeta').textContent = keys.length + ' AM(s) in the store master · ' + list.length + ' task(s) with AM validation ON';
}
function amvLoad() {
  var amCode = $('avAM').value, subjId = $('avSubject').value;
  if (!amCode) { toast('Select an AM'); return; }
  if (!subjId) { toast('Select a task'); return; }
  var subj = _avSubjects.filter(function (s) { return s.id === subjId; })[0]; if (!subj) { toast('Task not found'); return; }
  var mine = _avStores.filter(function (s) { return s.amCode === amCode && amSubjInScope(subj, s.code); });
  loader(true, 'Loading AM view…');
  db.collection('submissions').where('subjectId', '==', subjId).get().then(function (qs) {
    loader(false);
    var byStore = {}; qs.forEach(function (d) { var o = d.data(); o._id = d.id; byStore[o.storeCode] = o; });
    _amTask = { subj: subj, rows: mine.map(function (st) { return { store: st, sub: byStore[st.code] || null }; }) };
    $('avCount').textContent = mine.length;
    renderAMStoreList($('avHost'), true);
    var p = amProgress();
    $('avMeta').textContent = 'AM ' + amCode + ' · ' + p.total + ' store(s) · ' + p.submitted + ' submitted · ' + p.handled + ' validated · ' + (p.submitted - p.handled) + ' pending';
  }).catch(function (e) { loader(false); toast(e.message); });
}
/* admin taps a store card in AM View -> reuse the existing detail modal */
function showSubDetailObj(o) { _subRows[o._id] = o; showSubDetail(o._id); }
