/* Execution Check v1.0 — builder */
'use strict';
/* ==========================================================================
   v42 — SIMPLE QUESTION EDITOR
   Six answer chips, option list, picture, Required, one "Raise to HO" switch,
   everything else under More settings, live phone preview. Saves the same
   question fields as before, so old surveys load and run unchanged.
   ========================================================================== */
var QTYPE_NAMES = { text: 'Text', para: 'Paragraph', number: 'Number', email: 'Email', phone: 'Phone', date: 'Date', time: 'Time', choice: 'Pick one', multi: 'Pick many', dropdown: 'Dropdown', rating: 'Rating', physcount: 'Physical count', livepic: 'Live picture', dispcheck: 'Display check', artlines: 'Article lines', fileproof: 'Signed proof', pendlines: 'Pending gift lines' };
var _qShots = [], _qShotAct = -1, _qAi = [], _qHoWhen = [];
function qOptsNow() { return (($('qOptions') && $('qOptions').value) || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
function isYesNo(opts) { return opts.length === 2 && /^yes$/i.test(opts[0]) && /^no$/i.test(opts[1]); }
function qedSetType(t) {
  if (t === 'yesno') { $('qType').value = 'choice'; if (!qOptsNow().length || !isYesNo(qOptsNow())) $('qOptions').value = 'Yes,No'; }
  else { $('qType').value = t; if (t === 'choice' && isYesNo(qOptsNow())) $('qOptions').value = ''; }
  _qHoWhen = []; updateQTypeUI();
}
function updateQTypeUI() {
  var t = $('qType') ? $('qType').value : '', opts = qOptsNow();
  var show = function (id, on) { if ($(id)) $(id).style.display = on ? 'block' : 'none'; };
  show('qOptWrap', t === 'choice' || t === 'multi' || t === 'dropdown');
  if ($('qRangeWrap')) $('qRangeWrap').style.display = (t === 'number' || t === 'fileproof') ? 'grid' : 'none';
  show('qPendWrap', t === 'pendlines'); show('qSysWrap', t === 'physcount'); show('qDispWrap', t === 'dispcheck');
  var chip = t === 'choice' && isYesNo(opts) ? 'yesno' : t;
  document.querySelectorAll('#qChips .qchip').forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-t') === chip); });
  var inChips = ['yesno', 'choice', 'multi', 'number', 'text', 'dispcheck'].indexOf(chip) > -1;
  if (!inChips && $('qMoreTypesBox')) $('qMoreTypesBox').style.display = 'inline';
  var hoOk = t !== 'dispcheck' && t !== 'livepic' && t !== 'fileproof' && t !== 'artlines';
  var hoSw = $('qHoOn') && $('qHoOn').closest('.qsw'); if (hoSw) hoSw.style.display = hoOk ? 'flex' : 'none';
  if (!hoOk && $('qHoOn')) $('qHoOn').checked = false;
  renderOptList(); renderQShots(); renderQAi(); qHoUI(); renderBranchUI(); qedPreview();
}
/* --- option list --- */
function renderOptList() {
  var box = $('qOptList'); if (!box || !$('qOptWrap') || $('qOptWrap').style.display === 'none') return;
  var opts = qOptsNow(); if (!opts.length) opts = ['', ''];
  if (box._busy) return;
  box.innerHTML = opts.map(function (o, i) { return '<div class="qopt-row"><span class="small text3">' + (i + 1) + '.</span><input class="form-control qopt-in" value="' + esc(o) + '" placeholder="Option ' + (i + 1) + '"><button type="button" class="qopt-x" data-x="' + i + '" title="Remove">×</button></div>'; }).join('');
}
function syncOpts() {
  var ins = document.querySelectorAll('#qOptList .qopt-in'), v = [];
  for (var i = 0; i < ins.length; i++) { var t = (ins[i].value || '').replace(/,/g, ' ').trim(); if (t) v.push(t); }
  $('qOptions').value = v.join(',');
  var t2 = $('qType').value, chip = t2 === 'choice' && isYesNo(v) ? 'yesno' : t2;
  document.querySelectorAll('#qChips .qchip').forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-t') === chip); });
  qHoUI(); if ($('qBranchOn') && $('qBranchOn').checked) renderBranchUI(); qedPreview();
}
/* --- display check shots --- */
function qDispMulti() { var r = document.querySelector('input[name="qDispMode"]:checked'); return !!(r && r.value === 'multi'); }
function renderQShots() {
  var w = $('qDispShotsWrap'); if (!w) return;
  var multi = qDispMulti(); w.style.display = multi ? 'block' : 'none';
  if (!multi) return;
  if (_qShots.length < 2) { while (_qShots.length < 2) _qShots.push({ label: '', refImg: '', refImgData: '' }); }
  $('qDispShots').innerHTML = _qShots.map(function (sh, i) {
    var bg = sh.refImgData ? ' style="background-image:url(\'' + safeSrc(sh.refImgData) + '\')"' : '';
    return '<div class="qshot-row"><span class="small text3">' + (i + 1) + '.</span><input type="text" class="form-control qshot-in" data-i="' + i + '" value="' + esc(sh.label || '') + '" placeholder="e.g. Front view"><span class="qshot-pic' + (i === _qShotAct ? ' act' : '') + '" data-i="' + i + '" title="Sample picture — click to upload, or click then Ctrl+V"' + bg + '>' + (sh.refImgData ? '' : (sh.refImg ? '✓' : I('image', 's'))) + '</span><button type="button" class="qopt-x" data-sx="' + i + '" title="Remove">×</button></div>';
  }).join('');
  _qShots.forEach(function (sh, i) { if (sh.refImg && !sh.refImgData) refImgGet(sh.refImg, function (d) { if (d) { sh.refImgData = d; sh._fromId = true; renderQShots(); } }); });
  $('btnQShotAdd').style.display = _qShots.length >= 5 ? 'none' : 'inline-flex';
}
function qShotSetPic(i, file) {
  if (!file || !/^image\//.test(file.type || '')) { toast('Please use an image file'); return; }
  blobToImg(file, function (im, url) {
    if (!im) { toast('Could not read that image'); return; }
    var u = refImgCompress(im); try { URL.revokeObjectURL(url); } catch (e) { }
    if (!u || !_qShots[i]) return;
    _qShots[i].refImgData = u; _qShots[i].refImg = ''; _qShots[i]._fromId = false; renderQShots(); qedPreview();
    toast('Sample added for photo ' + (i + 1));
  });
}
/* --- AI checklist --- */
function renderQAi() {
  var on = $('qAiOn') && $('qAiOn').checked; if ($('qAiWrap')) $('qAiWrap').style.display = on ? 'block' : 'none';
  if (!on) return;
  while (_qAi.length < 3) _qAi.push({ t: '', must: false });
  $('qAiList').innerHTML = _qAi.map(function (it, i) { return '<div class="qai-row"><span class="small text3">' + (i + 1) + '.</span><input type="text" class="form-control qai-in" data-i="' + i + '" value="' + esc(it.t) + '" placeholder="e.g. Offer board visible on the table"><button type="button" class="qmust' + (it.must ? ' on' : '') + '" data-m="' + i + '">Must have</button><button type="button" class="qopt-x" data-ax="' + i + '" title="Remove">×</button></div>'; }).join('');
  $('btnQAiAdd').style.display = _qAi.length >= 10 ? 'none' : 'inline-flex';
  $('btnQAiAdd').textContent = '+ Add item (' + _qAi.length + ' of 10)';
}
/* --- Raise to HO --- */
function qHoChoices() {
  var t = $('qType').value;
  if (t === 'choice' || t === 'multi' || t === 'dropdown') return qOptsNow().map(function (o) { return [o, o]; });
  if (t === 'pendlines') return [['Yes', 'Yes'], ['No', 'No']];
  if (t === 'number' || t === 'physcount' || t === 'rating') return [['>0', 'more than 0'], ['=0', '0 (zero)']];
  return [['*', 'anything (any answer)']];
}
function qHoDefaultWhen(q) {
  var t = q.type;
  if (t === 'choice' || t === 'multi' || t === 'dropdown') return (q.options || []).filter(function (o) { return isNegativeAnswer(o); });
  if (t === 'pendlines') return ['Yes'];
  if (t === 'number') return [isHoWorkingCountLabel(hoLabelText(q)) ? '=0' : '>0'];
  return ['*'];
}
function qHoUI() {
  var on = $('qHoOn') && $('qHoOn').checked; if ($('qHoWrap')) $('qHoWrap').style.display = on ? 'block' : 'none';
  if (!on) return;
  var ch = qHoChoices();
  if (!_qHoWhen.length) _qHoWhen = qHoDefaultWhen({ type: $('qType').value, options: qOptsNow(), label: $('qLabel').value });
  $('qHoWhen').innerHTML = ch.length ? ch.map(function (c) { return '<label><input type="checkbox" class="qhow" value="' + esc(c[0]) + '"' + (_qHoWhen.indexOf(c[0]) > -1 ? ' checked' : '') + '> ' + esc(c[1]) + '</label>'; }).join('') : '<span class="small text3">add options first</span>';
  if ($('qHoDept') && !$('qHoDept')._filled) { fillDeptSelect($('qHoDept'), $('qHoDept').value || '', false); $('qHoDept')._filled = true; }
  var mw = $('qMergeWrap'); if (mw) { var cur = (_editQIdx > -1 && _openQs[_editQIdx] && _openQs[_editQIdx].mergeWith) || []; mw.style.display = cur.length ? 'block' : 'none'; if (cur.length) renderQMergeList(); }
}
/* --- draft + live preview --- */
function readQDraft() {
  var t = $('qType').value, q = { type: t, label: ($('qLabel').value || '').trim() || 'Your question', options: qOptsNow(), required: !!$('qRequired').checked, remarks: !!($('qRemarks') && $('qRemarks').checked), sys: $('qSys').value || 0 };
  if (t === 'number') { var mn = readNum('qMin'), mx = readNum('qMax'); if (mn != null) q.min = mn; if (mx != null) q.max = mx; }
  if (t === 'fileproof') { var pm = readNum('qMax'); q.max = pm > 0 ? Math.min(pm, 10) : 5; }
  if (t === 'pendlines') q.options = (($('qPendArts') && $('qPendArts').value) || '').split(/\r?\n/).map(function (l) { var pp = l.split('|'); var c = (pp.shift() || '').replace(/[,|]/g, ' ').trim(), d = pp.join(' ').replace(/[,|]/g, ' ').trim(); return c ? (c + '|' + d) : ''; }).filter(Boolean);
  if (_qRefPic.id) q.refImg = _qRefPic.id; else if (_qRefPic.data) q.refImgData = _qRefPic.data;
  if (t === 'dispcheck') {
    q.multi = qDispMulti(); q.match = !!$('qDispMatch').checked;
    if (q.multi) q.shots = _qShots.map(function (sh, i) { var o = { label: (sh.label || '').trim() || ('Photo ' + (i + 1)) }; if (sh.refImg) o.refImg = sh.refImg; else if (sh.refImgData) o.refImgData = sh.refImgData; return o; });
    if ($('qAiOn').checked) { q.aiItems = _qAi.filter(function (x) { return (x.t || '').trim(); }).map(function (x) { return { t: x.t.trim(), must: !!x.must }; }); q.aiPass = Number($('qAiPass').value) || 75; }
  }
  if ($('qHoOn') && $('qHoOn').checked) { q.flagHo = true; q.deptOn = true; q.dept = ($('qHoDept').value || '').trim(); q.hoWhen = readHoWhen(); q.hoDetail = !!$('qHoDetail').checked; }
  else { q.flagHo = false; q.deptOn = !!($('qDeptOn') && $('qDeptOn').checked); q.dept = q.deptOn ? (($('qDept') && $('qDept').value) || '').trim() : ''; }
  return q;
}
function readHoWhen() { var c = document.querySelectorAll('#qHoWhen .qhow:checked'), o = []; for (var i = 0; i < c.length; i++) o.push(c[i].value); return o; }
var _qedPrevT = 0;
function qedPreview() {
  clearTimeout(_qedPrevT);
  _qedPrevT = setTimeout(function () {
    var host = $('qLivePrev'); if (!host || !$('qType')) return;
    var q = readQDraft(), d = document.createElement('div');
    host.innerHTML = ''; host.appendChild(d);
    try {
      renderOpenForm({ questions: [q], refData: _refData }, d);
      var n = (_editQIdx > -1 ? _editQIdx : _openQs.length) + 1, chip = d.querySelector('.qn-chip'); if (chip) chip.textContent = 'Q' + n;
      if ($('qEdTitle')) $('qEdTitle').textContent = (_editQIdx > -1 ? 'Editing question ' : 'New question ') + n;
    } catch (e) { host.innerHTML = '<div class="small text3" style="padding:12px">Preview not available for this type</div>'; }
  }, 120);
}
function toggleQDeptUI() {
  var on = $('qDeptOn') && $('qDeptOn').checked;
  if ($('qDeptWrap')) $('qDeptWrap').style.display = on ? 'block' : 'none';
  if (on) fillDeptSelect($('qDept'), ($('qDept') && $('qDept').value) || '', false);
}
/* v31/v32 — "As per HO record" fact check. One Excel (St Cd + N field columns)
   uploaded once per subject (_refData); a question ticks "As per HO record" +
   picks which field, and the live form shows that store's HO value inline above
   the question. A store can confirm several HO record lines in one subject —
   just add one question per field (Unload Time, Fan Count, Counter Avl, ...),
   each pointed at its own column of the same uploaded row for that store.
   No extra Firestore reads at runtime — refData rides along with the subject
   doc it already fetches, so this can never add latency/hang for stores. */
function toggleQRefUI() {
  var on = $('qRefOn') && $('qRefOn').checked;
  if ($('qRefWrap')) $('qRefWrap').style.display = on ? 'block' : 'none';
  if (on) renderQRefFieldSelect();
}
function renderQRefFieldSelect() {
  var sel = $('qRefField'); if (!sel) return;
  var cur = sel.value;
  var fields = (_refData && _refData.fields) || [];
  sel.innerHTML = '<option value="">— Select HO record field —</option>' + fields.map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + '</option>'; }).join('');
  if (fields.indexOf(cur) > -1) sel.value = cur;
  if (!fields.length) sel.innerHTML = '<option value="">— Upload HO Record Data above first —</option>';
}
/* v30 — manual Merge-with picker (replaces auto department/type merge guessing).
   A question ticked into another question's Merge-with list is "consumed": it
   never becomes its own HO issue row, its answer only ever shows as a column
   under the question that claimed it. */
function claimedMergeSet(excludeIdx) {
  var set = {};
  _openQs.forEach(function (qq, qi) {
    if (qi === excludeIdx) return;
    (qq.mergeWith || []).forEach(function (mi) { set[mi] = true; });
  });
  return set;
}
function readQMergeFromUI() {
  var box = $('qMergeList'); if (!box) return [];
  var chks = box.querySelectorAll('.qmerge-chk:checked'), out = [];
  for (var i = 0; i < chks.length; i++) out.push(Number(chks[i].value));
  return out;
}
function updateQMergePreview() {
  var pv = $('qMergePreview'); if (!pv) return;
  var picked = readQMergeFromUI();
  pv.textContent = picked.length ? ('This issue will show columns: ' + picked.map(function (i) { return 'Q' + (i + 1); }).join(', ')) : '';
}
function renderQMergeList() {
  var box = $('qMergeList'); if (!box) return;
  var base = _editQIdx > -1 ? _editQIdx : _openQs.length;
  var claimed = claimedMergeSet(_editQIdx);
  var current = (_editQIdx > -1 && _openQs[_editQIdx] && _openQs[_editQIdx].mergeWith) || [];
  var h = '';
  for (var i = base + 1; i < _openQs.length; i++) {
    if (claimed[i]) continue;
    var q = _openQs[i];
    var chk = current.indexOf(i) > -1 ? ' checked' : '';
    h += '<label class="flex center gap" style="margin-bottom:4px"><input type="checkbox" class="qmerge-chk" value="' + i + '"' + chk + '> Q' + (i + 1) + '. ' + esc((q.label || '').slice(0, 60)) + '</label>';
  }
  box.innerHTML = h || '<span class="text3">No later questions available yet — add them first, then come back and pick here.</span>';
  var chks = box.querySelectorAll('.qmerge-chk');
  for (var k = 0; k < chks.length; k++) chks[k].addEventListener('change', updateQMergePreview);
  updateQMergePreview();
}
function toggleQBranchUI() {
  var on = $('qBranchOn') && $('qBranchOn').checked;
  if ($('qBranchBox')) $('qBranchBox').style.display = on ? 'block' : 'none';
  if (on) renderBranchUI();
}
function branchTargetOpts(excludeIdx, selected) {
  var h = '<option value="next"' + (selected === 'next' || selected == null || selected === '' ? ' selected' : '') + '>Next question</option>';
  h += '<option value="end"' + (selected === 'end' ? ' selected' : '') + '>End of form</option>';
  for (var i = 0; i < _openQs.length; i++) {
    if (i === excludeIdx) continue;
    var sel = (String(selected) === String(i)) ? ' selected' : '';
    h += '<option value="' + i + '"' + sel + '>Q' + (i + 1) + '. ' + esc((_openQs[i].label || '').slice(0, 40)) + '</option>';
  }
  return h;
}
function renderBranchUI() {
  var box = $('qBranchBox'); if (!box) return;
  if (!($('qBranchOn') && $('qBranchOn').checked)) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  var ty = $('qType') ? $('qType').value : '';
  var excl = _editQIdx > -1 ? _editQIdx : _openQs.length;
  var hasOpts = (ty === 'choice' || ty === 'dropdown' || ty === 'multi');
  var opts = ($('qOptions').value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var existing = (_editQIdx > -1 && _openQs[_editQIdx]) ? (_openQs[_editQIdx].branches || {}) : {};
  var goTo = (_editQIdx > -1 && _openQs[_editQIdx]) ? _openQs[_editQIdx].goTo : 'next';
  var h = '<div class="small text2" style="margin-bottom:8px">Like Microsoft Forms: for each answer, choose where to go next.</div>';
  if (hasOpts && opts.length) {
    opts.forEach(function (o) {
      var cur = existing.hasOwnProperty(o) ? existing[o] : 'next';
      h += '<div class="branch-row"><span class="br-opt">' + esc(o) + '</span><select class="form-control br-sel" data-opt="' + esc(o) + '" style="max-width:260px">' + branchTargetOpts(excl, cur) + '</select></div>';
    });
  } else {
    h += '<div class="branch-row"><span class="br-opt">After answer</span><select class="form-control" id="qGoTo" style="max-width:260px">' + branchTargetOpts(excl, goTo) + '</select></div>';
  }
  box.innerHTML = h;
}
function readBranchFromUI(ty) {
  var out = { branchOn: !!( $('qBranchOn') && $('qBranchOn').checked ) };
  if (!out.branchOn) return out;
  var hasOpts = (ty === 'choice' || ty === 'dropdown' || ty === 'multi');
  if (hasOpts) {
    var branches = {}, sels = document.querySelectorAll('#qBranchBox .br-sel');
    for (var i = 0; i < sels.length; i++) {
      var opt = sels[i].getAttribute('data-opt'), v = sels[i].value;
      branches[opt] = (v === 'next' || v === 'end') ? v : Number(v);
    }
    out.branches = branches;
  } else {
    var g = $('qGoTo'); var v = g ? g.value : 'next';
    out.goTo = (v === 'next' || v === 'end') ? v : Number(v);
  }
  return out;
}
function clearQForm() {
  $('qLabel').value = ''; $('qOptions').value = ''; $('qSys').value = ''; $('qRequired').checked = false;
  if ($('qMin')) $('qMin').value = ''; if ($('qMax')) $('qMax').value = ''; if ($('qRemarks')) $('qRemarks').checked = false;
  if ($('qDeptOn')) $('qDeptOn').checked = false; if ($('qDept')) $('qDept').value = '';
  if ($('qRefOn')) $('qRefOn').checked = false; if ($('qRefField')) $('qRefField').value = '';
  if ($('qFlagHo')) $('qFlagHo').checked = false;
  if ($('qBranchOn')) $('qBranchOn').checked = false;
  if ($('qGrp')) $('qGrp').value = ''; if ($('qElig')) $('qElig').value = ''; if ($('qKind')) $('qKind').value = ''; if ($('qReqIfAlt')) $('qReqIfAlt').checked = false;
  if ($('qPendArts')) $('qPendArts').value = ''; ['qPcDate', 'qPcBill', 'qPcMob', 'qPcArt', 'qPcQty'].forEach(function (id) { if ($(id)) $(id).checked = true; });
  if ($('qHoOn')) $('qHoOn').checked = false; if ($('qHoDetail')) $('qHoDetail').checked = false; if ($('qHoDept')) $('qHoDept').value = '';
  _qShots = []; _qShotAct = -1; _qAi = []; _qHoWhen = []; if ($('qDispMatch')) $('qDispMatch').checked = false; if ($('qAiOn')) $('qAiOn').checked = false; if ($('qAiPass')) { $('qAiPass').value = 75; $('qAiPassV').textContent = '75%'; }
  var dm = document.querySelector('input[name="qDispMode"][value="single"]'); if (dm) dm.checked = true;
  if ($('qAdv')) $('qAdv').open = false;
  _editQIdx = -1; toggleQDeptUI(); toggleQRefUI(); toggleQBranchUI(); setQRefPic(null); updateQTypeUI();
  _editQIdx = -1; if ($('btnAddQ')) $('btnAddQ').textContent = '+ Add question'; if ($('btnCancelQEdit')) $('btnCancelQEdit').style.display = 'none';
}
function readNum(id) { var el = $(id); if (!el) return null; var v = (el.value || '').trim(); if (v === '' || isNaN(Number(v))) return null; return Number(v); }
function addOpenQ() {
  var lbl = ($('qLabel').value || '').trim(); if (!lbl) { toast('Type the question first'); return; }
  var q = readQDraft(), ty = q.type; q.label = lbl;
  if (!/^(choice|multi|dropdown|pendlines)$/.test(ty)) q.options = [];   /* no left-over Yes/No on a number question */
  if (ty === 'pendlines') {
    if (!q.options.length) { toast('Add at least 1 article (code | description) for the dropdown'); return; }
    if (q.options.length > 20) { toast('Maximum 20 articles — you have ' + q.options.length); return; }
    q.pcols = { date: !!$('qPcDate').checked, bill: !!$('qPcBill').checked, mobile: !!$('qPcMob').checked, article: !!$('qPcArt').checked, qty: !!$('qPcQty').checked };
  }
  if ((ty === 'choice' || ty === 'multi' || ty === 'dropdown') && q.options.length < 2) { toast('Add at least 2 options'); return; }
  if (ty === 'number' && q.min != null && q.max != null && q.min > q.max) { toast('Min cannot be greater than Max'); return; }
  if (ty === 'fileproof') delete q.min;
  if (ty === 'dispcheck') {
    if (q.multi) {
      if (q.shots.length < 2) { toast('Multiple photos needs at least 2 photos — or choose Single'); return; }
      if (q.match && q.shots.some(function (x) { return !x.refImg && !x.refImgData; })) { toast('Matching is ON — give every photo a sample picture'); return; }
    } else if (q.match && !q.refImg && !q.refImgData) { toast('Matching is ON — add the sample picture (Picture with the question)'); return; }
    if (q.aiItems && (q.aiItems.length < 3 || q.aiItems.length > 10)) { toast('AI checklist needs 3 to 10 items (now ' + q.aiItems.length + ')'); return; }
  }
  if (q.flagHo) {
    if (!q.dept) { toast('Raise to HO — pick the department'); return; }
    if (!q.hoWhen.length) { toast('Raise to HO — tick which answer raises the issue'); return; }
    q.mergeWith = ($('qMergeWrap') && $('qMergeWrap').style.display !== 'none') ? readQMergeFromUI() : ((_editQIdx > -1 && _openQs[_editQIdx] && _openQs[_editQIdx].mergeWith) || []);
  } else { q.mergeWith = []; delete q.hoWhen; delete q.hoDetail; if (q.deptOn && !q.dept) { toast('Department tag is ON — pick one (or turn it off)'); return; } }
  q.refOn = !!($('qRefOn') && $('qRefOn').checked);
  q.refField = q.refOn ? (($('qRefField') && $('qRefField').value) || '').trim() : '';
  if (q.refOn && !q.refField) { toast('As per HO record needs a field selected'); return; }
  var br = readBranchFromUI(ty);
  q.branchOn = !!br.branchOn;
  if (br.branches) q.branches = br.branches; else delete q.branches;
  if (br.goTo != null) q.goTo = br.goTo; else delete q.goTo;
  var tGrp = (($('qGrp') && $('qGrp').value) || '').trim().toUpperCase(); if (tGrp) q.qtyGroup = tGrp;
  var tEl = (($('qElig') && $('qElig').value) || '').split(',').map(function (x) { return x.trim().toUpperCase(); }).filter(Boolean); if (tEl.length) q.eligFor = tEl;
  var tKd = $('qKind') ? $('qKind').value : ''; if (tKd) q.kind = tKd;
  if ($('qReqIfAlt') && $('qReqIfAlt').checked) { q.requiredIf = 'alt'; q.required = false; }
  if (_editQIdx > -1 && _openQs[_editQIdx]) _openQs[_editQIdx] = q; else _openQs.push(q);
  clearQForm(); renderOpenQs();
  toast('Question saved — remember to Save / Update the survey');
}
function editOpenQ(i) {
  var q = _openQs[i]; if (!q) return; _editQIdx = i;
  $('qType').value = q.type; updateQTypeUI();
  $('qLabel').value = q.label || ''; $('qOptions').value = (q.options || []).join(','); $('qSys').value = q.sys || '';
  $('qRequired').checked = !!q.required; if ($('qRemarks')) $('qRemarks').checked = !!q.remarks;
  if ($('qMin')) $('qMin').value = (q.min != null ? q.min : ''); if ($('qMax')) $('qMax').value = (q.max != null ? q.max : '');
  if ($('qDeptOn')) $('qDeptOn').checked = !!q.deptOn;
  if ($('qRefOn')) $('qRefOn').checked = !!q.refOn;
  if ($('qFlagHo')) $('qFlagHo').checked = Object.prototype.hasOwnProperty.call(q, 'flagHo') ? !!q.flagHo : qFlagHoDefault(q);
  if ($('qBranchOn')) $('qBranchOn').checked = !!q.branchOn;
  if ($('qGrp')) $('qGrp').value = q.qtyGroup || ''; if ($('qElig')) $('qElig').value = (q.eligFor || []).join(',');
  if ($('qKind')) $('qKind').value = q.kind || ''; if ($('qReqIfAlt')) $('qReqIfAlt').checked = q.requiredIf === 'alt';
  if (q.type === 'pendlines') { if ($('qPendArts')) $('qPendArts').value = (q.options || []).map(function (x) { var pp = String(x).split('|'); return pp[0] + ' | ' + (pp[1] || ''); }).join('\n'); var pc = q.pcols || {}; [['qPcDate', 'date'], ['qPcBill', 'bill'], ['qPcMob', 'mobile'], ['qPcArt', 'article'], ['qPcQty', 'qty']].forEach(function (x) { if ($(x[0])) $(x[0]).checked = pc[x[1]] !== false; }); }
  var flagOn = Object.prototype.hasOwnProperty.call(q, 'flagHo') ? !!q.flagHo : qFlagHoDefault(q);
  if ($('qHoOn')) $('qHoOn').checked = flagOn;
  if ($('qDeptOn')) $('qDeptOn').checked = !flagOn && !!q.deptOn;
  if ($('qHoDept')) { fillDeptSelect($('qHoDept'), flagOn ? (q.dept || '') : '', false); $('qHoDept')._filled = true; $('qHoDept').value = flagOn ? (q.dept || '') : ''; }
  _qHoWhen = (q.hoWhen && q.hoWhen.length) ? q.hoWhen.slice() : (flagOn ? qHoDefaultWhen(q) : []);
  if ($('qHoDetail')) $('qHoDetail').checked = !!q.hoDetail;
  var dmode = document.querySelector('input[name="qDispMode"][value="' + (q.multi ? 'multi' : 'single') + '"]'); if (dmode) dmode.checked = true;
  _qShots = (q.shots || []).map(function (x) { return { label: x.label || '', refImg: x.refImg || '', refImgData: x.refImgData || '' }; });
  if ($('qDispMatch')) $('qDispMatch').checked = !!q.match;
  _qAi = (q.aiItems || []).map(function (x) { return { t: x.t, must: !!x.must }; });
  if ($('qAiOn')) $('qAiOn').checked = !!(q.aiItems && q.aiItems.length);
  if ($('qAiPass')) { $('qAiPass').value = q.aiPass || 75; $('qAiPassV').textContent = (q.aiPass || 75) + '%'; }
  if ($('qAdv')) $('qAdv').open = !!(q.remarks || q.branchOn || q.refOn || (!flagOn && q.deptOn) || q.qtyGroup || q.eligFor || q.kind);
  toggleQDeptUI(); toggleQRefUI(); toggleQBranchUI();
  setQRefPic({ id: q.refImg, data: q.refImg ? '' : q.refImgData });
  if ($('qDept')) { fillDeptSelect($('qDept'), q.dept || '', false); $('qDept').value = q.dept || ''; }
  if ($('qRefField') && q.refField) $('qRefField').value = q.refField;
  if ($('btnAddQ')) $('btnAddQ').textContent = '✓ Update question'; if ($('btnCancelQEdit')) $('btnCancelQEdit').style.display = 'inline-block';
  updateQTypeUI(); renderOpenQs();
  var lb = $('qLabel'); if (lb && lb.scrollIntoView) lb.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function rangeTxt(q) { if (q.min != null && q.max != null) return ' · range ' + q.min + '–' + q.max; if (q.min != null) return ' · min ' + q.min; if (q.max != null) return ' · max ' + q.max; return ''; }
/* v22 — re-order questions (dir = -1 up, +1 down). Save order is _openQs order. */
/* v42 — keep branching / merge links pointing at the same questions after a move or delete */
function remapOpenQs(mapIdx) {
  _openQs.forEach(function (q) {
    if (q.branches) Object.keys(q.branches).forEach(function (k) { var v = q.branches[k]; if (typeof v === 'number') { var nv = mapIdx(v); q.branches[k] = nv < 0 ? 'next' : nv; } });
    if (typeof q.goTo === 'number') { var g = mapIdx(q.goTo); q.goTo = g < 0 ? 'next' : g; }
    if (q.mergeWith && q.mergeWith.length) q.mergeWith = q.mergeWith.map(mapIdx).filter(function (x) { return x > -1; });
  });
}
var _editSubjHasSubs = false;
function liveSubjGuard(what) {
  if (!_editId || !_editSubjHasSubs) return true;
  return confirm('This survey already has store submissions.\n\n' + what + ' changes question numbers, so answers already saved may show under the wrong question in reports and HO issues.\n\nSafer: add new questions at the end, or Copy the survey and edit the copy.\n\nContinue anyway?');
}
function moveOpenQ(i, dir) {
  var j = i + dir;
  if (i < 0 || i >= _openQs.length || j < 0 || j >= _openQs.length) return;
  if (!liveSubjGuard('Moving a question')) return;
  var tmp = _openQs[i]; _openQs[i] = _openQs[j]; _openQs[j] = tmp;
  remapOpenQs(function (x) { return x === i ? j : (x === j ? i : x); });
  if (_editQIdx === i) _editQIdx = j; else if (_editQIdx === j) _editQIdx = i;
  renderOpenQs();
  toast('Moved to position Q' + (j + 1));
}
function deleteOpenQ(i) {
  if (!liveSubjGuard('Deleting a question')) return;
  _openQs.splice(i, 1);
  remapOpenQs(function (x) { return x === i ? -1 : (x > i ? x - 1 : x); });
  if (_editQIdx === i) clearQForm(); else if (_editQIdx > i) _editQIdx--;
  renderOpenQs();
}
function renderOpenQs() {
  var box = $('openQList'); box.innerHTML = '';
  var mergedInto = {};   // qIdx -> base qIdx that claims it (v30 merge picker)
  _openQs.forEach(function (qq, qi) { (qq.mergeWith || []).forEach(function (mi) { mergedInto[mi] = qi; }); });
  _openQs.forEach(function (q, i) {
    var hasOpts = (q.type === 'choice' || q.type === 'multi' || q.type === 'dropdown' || q.type === 'pendlines');
    var flagOn = Object.prototype.hasOwnProperty.call(q, 'flagHo') ? !!q.flagHo : qFlagHoDefault(q);
    var mergeTag = (q.mergeWith && q.mergeWith.length) ? ' · <span style="color:var(--blue);font-weight:700">merges ' + q.mergeWith.map(function (mi) { return 'Q' + (mi + 1); }).join(',') + '</span>' : '';
    if (mergedInto.hasOwnProperty(i)) mergeTag += ' · <span class="text3">(merged into Q' + (mergedInto[i] + 1) + ')</span>';
    var sub = esc(QTYPE_NAMES[q.type] || q.type) + (q.type === 'dispcheck' ? ' · ' + (q.multi ? (q.shots || []).length + ' photos' : '1 photo') + (q.match ? ' · must match sample' : '') + (q.aiItems && q.aiItems.length ? ' · AI ' + q.aiItems.length + ' items @' + (q.aiPass || 75) + '%' : '') : '') + (q.flagHo && q.hoWhen && q.hoWhen.length ? ' · <span style="color:var(--amber);font-weight:700">HO ' + esc(q.dept || '') + ' when ' + esc(q.hoWhen.join(' / ').replace('>0', 'more than 0').replace('=0', '0').replace('*', 'any answer')) + (q.hoDetail ? ' + details' : '') + '</span>' : '') + (hasOpts ? ' · ' + esc((q.options || []).join(', ')) : '') + (q.type === 'physcount' ? ' · Sys ' + esc(q.sys) : '') + (q.type === 'number' ? esc(rangeTxt(q)) : '') + (q.remarks ? ' · remarks' : '') + (q.deptOn ? ' · ' + esc(q.dept || '') : '') + (q.refOn ? ' · <span style="color:var(--green);font-weight:700">As per HO record: ' + esc(q.refField || '') + '</span>' : '') + (flagOn ? ' · <span style="color:var(--amber);font-weight:800">Flag HO</span>' : ' · <span class="text3">no HO flag</span>') + (q.branchOn ? ' · ⑂ branch' : '') + mergeTag + (q.qtyGroup ? ' · <span style="color:var(--purple);font-weight:700">' + esc(q.qtyGroup) + (q.kind ? ' ' + esc(q.kind) : '') + '</span>' : '') + ((q.eligFor && q.eligFor.length) ? ' · <span style="color:var(--purple)">eligible for ' + esc(q.eligFor.join(',')) + '</span>' : '') + (q.requiredIf === 'alt' ? ' · <span style="color:var(--red)">* if alt used</span>' : '') + (q.type === 'fileproof' ? ' · up to ' + esc(q.max || 5) + ' pages' : '') + ((q.refImg || q.refImgData) ? ' · <span style="color:#00838F;font-weight:700">ref picture</span>' : '');
    var d = document.createElement('div'); d.className = 'lrow' + (i === _editQIdx ? ' editing' : '');
    var mv = '<div class="qmove"><button type="button" data-up="' + i + '" title="Move up"' + (i === 0 ? ' disabled' : '') + '>▲</button><button type="button" data-dn="' + i + '" title="Move down"' + (i === _openQs.length - 1 ? ' disabled' : '') + '>▼</button></div>';
    d.innerHTML = '<div class="linfo"><div class="lname">Q' + (i + 1) + '. ' + esc(q.label) + (q.required ? ' <span style="color:var(--red)">*</span>' : '') + '</div><div class="lsub">' + sub + '</div></div><div class="lactions">' + mv + '<button class="btn btn-xs btn-blue" data-ed="' + i + '">Edit</button><button class="btn btn-xs btn-red" data-i="' + i + '">×</button></div>';
    box.appendChild(d);
  });
  box.querySelectorAll('button[data-ed]').forEach(function (b) { b.addEventListener('click', function () { editOpenQ(Number(this.getAttribute('data-ed'))); }); });
  box.querySelectorAll('button[data-i]').forEach(function (b) { b.addEventListener('click', function () { deleteOpenQ(Number(this.getAttribute('data-i'))); }); });
  box.querySelectorAll('button[data-up]').forEach(function (b) { b.addEventListener('click', function () { moveOpenQ(Number(this.getAttribute('data-up')), -1); }); });
  box.querySelectorAll('button[data-dn]').forEach(function (b) { b.addEventListener('click', function () { moveOpenQ(Number(this.getAttribute('data-dn')), 1); }); });
}
/* === Excel template / bulk import-export for Raw Data questions === */
var TYPE_ALIASES = { 'short answer': 'text', 'text': 'text', 'shortanswer': 'text', 'short': 'text', 'paragraph': 'para', 'para': 'para', 'long answer': 'para', 'longanswer': 'para', 'long text': 'para', 'number': 'number', 'numeric': 'number', 'email': 'email', 'phone': 'phone', 'mobile': 'phone', 'date': 'date', 'time': 'time', 'single choice': 'choice', 'single choice (radio)': 'choice', 'singlechoice': 'choice', 'choice': 'choice', 'radio': 'choice', 'multiple choice': 'multi', 'multiple choice (checkbox)': 'multi', 'multiplechoice': 'multi', 'multi': 'multi', 'checkbox': 'multi', 'dropdown': 'dropdown', 'drop down': 'dropdown', 'drop-down': 'dropdown', 'select': 'dropdown', 'rating': 'rating', 'rating (1-5 stars)': 'rating', 'physical count check': 'physcount', 'physcount': 'physcount', 'physical count': 'physcount', 'live picture': 'livepic', 'livepicture': 'livepic', 'live photo': 'livepic', 'live pic': 'livepic', 'livepic': 'livepic', 'display check': 'dispcheck', 'dispcheck': 'dispcheck', 'camera': 'livepic', 'picture': 'livepic', 'photo': 'livepic', 'article lines': 'artlines', 'pending lines': 'pendlines', 'pendlines': 'pendlines', 'pending gift lines': 'pendlines', 'pending gift': 'pendlines', 'articlelines': 'artlines', 'artlines': 'artlines', 'file upload': 'fileproof', 'fileupload': 'fileproof', 'fileproof': 'fileproof', 'signed proof': 'fileproof' };
function normType(s) { return (s == null ? '' : s).toString().trim().toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' '); }
function resolveType(raw) { var k = normType(raw); if (TYPE_ALIASES[k]) return TYPE_ALIASES[k]; var k2 = k.replace(/\s+/g, ''); for (var a in TYPE_ALIASES) { if (TYPE_ALIASES.hasOwnProperty(a) && TYPE_ALIASES[a] && a.replace(/\s+/g, '') === k2) return TYPE_ALIASES[a]; } return null; }
function dlOpenTemplate() {
  var aoa = [['Type', 'Label', 'Options (comma)', 'Required (Y/N)', 'Remarks (Y/N)', 'Min', 'Max', 'System Qty', 'Dept (Y/N)', 'Department', 'Flag to HO (Y/N)'],
    ['Short answer', 'Store Manager name', '', 'Y', 'N', '', '', '', 'N', '', 'N'],
    ['Single choice', 'Is the display set as per planogram?', 'Yes,No,Partially', 'Y', 'N', '', '', '', 'Y', 'Ops', 'Y'],
    ['Single choice', 'All Cash Counters are working', 'Yes,No', 'Y', 'N', '', '', '', 'Y', 'IT Infra / POS', 'Y'],
    ['Long answer', 'Provide all OPEN issue numbers with issue details for Cash Counters', '', 'N', 'N', '', '', '', 'Y', 'IT Infra / POS', 'N'],
    ['Multiple choice', 'Which sizes are short?', 'S,M,L,XL,XXL', 'N', 'Y', '', '', '', 'N', '', 'N'],
    ['Number', 'Rate cleanliness (1-5)', '', 'Y', 'N', '1', '5', '', 'N', '', 'N'],
    ['Long answer', 'Remarks / additional observations', '', 'N', 'N', '', '', '', 'N', '', 'N']];
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Questions'); XLSX.writeFile(wb, 'RawData_Template.xlsx');
}
function importOpenQs(file) {
  if (!file) return; loader(true, 'Reading questions…'); var r = new FileReader();
  r.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' }), rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }), added = 0, bad = 0, badTypes = {};
      if (!rows.length) { loader(false); toast('Empty file'); return; }
      var H = rows[0].map(function (x) { return (x == null ? '' : x).toString(); });
      var cType = findCol(H, [/^type$/]), cLbl = findCol(H, [/^label$/, /question/]), cOpt = findCol(H, [/option/]),
        cReq = findCol(H, [/required/]), cRem = findCol(H, [/remark/]), cMin = findCol(H, [/^min/]), cMax = findCol(H, [/^max/]), cSys = findCol(H, [/sys/]),
        cDeptOn = findCol(H, [/^dept\s*\(y\/n\)$/, /^dept\s*y/, /department\s*\(y/]), cDept = findCol(H, [/^department$/, /^dept$/]),
        cFlag = findCol(H, [/flag\s*to\s*ho/, /^flag\s*ho/, /flag\s*\(y/]),
        cGrp = findCol(H, [/qty\s*group/]), cElig = findCol(H, [/^eligible/]), cKind = findCol(H, [/^main\s*\/?\s*alt/]);
      if (cType < 0) { cType = 0; cLbl = 1; cOpt = 2; cReq = 3; cSys = 4; }  // legacy positional fallback
      function cell(row, idx) { return idx > -1 && row[idx] != null ? row[idx].toString() : ''; }
      var yes = function (v) { return /^y(es)?$|^true$|^1$/i.test((v || '').trim()); };
      for (var i = 1; i < rows.length; i++) {
        var rawT = cell(rows[i], cType).trim(); if (!rawT) continue;
        var ty = resolveType(rawT), lbl = cell(rows[i], cLbl).trim();
        if (!ty || !lbl) { bad++; if (ty === null && rawT) badTypes[rawT] = 1; continue; }
        var opts = cell(rows[i], cOpt).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        if ((ty === 'choice' || ty === 'multi' || ty === 'dropdown') && opts.length < 2) { bad++; continue; }
        var q = { type: ty, label: lbl, options: opts, sys: cell(rows[i], cSys) || 0, required: yes(cell(rows[i], cReq)), remarks: yes(cell(rows[i], cRem)) };
        if (ty === 'number') { var mn = cell(rows[i], cMin).trim(), mx = cell(rows[i], cMax).trim(); if (mn !== '' && !isNaN(Number(mn))) q.min = Number(mn); if (mx !== '' && !isNaN(Number(mx))) q.max = Number(mx); }
        if (ty === 'pendlines') { opts = opts.map(function (x) { var pp = x.split('|'); return pp[0].trim() + '|' + (pp[1] || '').trim(); }).slice(0, 20); if (!opts.length) { bad++; continue; } q.options = opts; }
        if (ty === 'fileproof') { var pmx = Number(cell(rows[i], cMax).trim()); q.max = (pmx > 0 ? Math.min(pmx, 10) : 5); }
        if (/^if\s*alt/i.test(cell(rows[i], cReq).trim())) { q.required = false; q.requiredIf = 'alt'; }
        var tGrp = cell(rows[i], cGrp).trim().toUpperCase(); if (tGrp) q.qtyGroup = tGrp;
        var tEl = cell(rows[i], cElig).split(',').map(function (x) { return x.trim().toUpperCase(); }).filter(Boolean); if (tEl.length) q.eligFor = tEl;
        var tKd = cell(rows[i], cKind).trim().toLowerCase(); if (/^main/.test(tKd)) q.kind = 'main'; else if (/^alt/.test(tKd)) q.kind = 'alt';
        q.deptOn = yes(cell(rows[i], cDeptOn)); q.dept = q.deptOn ? cell(rows[i], cDept).trim() : '';
        if (q.deptOn && !q.dept && cDept < 0) q.dept = '';
        if (cFlag > -1) q.flagHo = yes(cell(rows[i], cFlag));
        else q.flagHo = !!q.deptOn; // legacy rows without Flag column
        _openQs.push(q); added++;
      }
      var bt = Object.keys(badTypes); loader(false); renderOpenQs(); toast('Imported ' + added + ' question(s)' + (bad ? ', ' + bad + ' skipped' : '') + (bt.length ? ' — unknown type(s): ' + bt.join(', ') : ''));
    } catch (err) { loader(false); toast('Excel error: ' + err.message); }
  };
  r.readAsArrayBuffer(file);
}
function exportOpenQs() {
  if (!_openQs.length) { toast('No questions to export'); return; }
  var aoa = [['Type', 'Label', 'Options (comma)', 'Required (Y/N)', 'Remarks (Y/N)', 'Min', 'Max', 'System Qty', 'Dept (Y/N)', 'Department', 'Flag to HO (Y/N)', 'Qty Group', 'Eligible For', 'Main/Alt']];
  var tyOut = { artlines: 'Article lines', fileproof: 'File upload', pendlines: 'Pending lines' };
  _openQs.forEach(function (q) {
    var flag = Object.prototype.hasOwnProperty.call(q, 'flagHo') ? !!q.flagHo : !!q.deptOn;
    aoa.push([tyOut[q.type] || q.type, q.label, (q.options || []).join(','), q.requiredIf === 'alt' ? 'IF ALT' : (q.required ? 'Y' : 'N'), q.remarks ? 'Y' : 'N', (q.min != null ? q.min : ''), (q.max != null ? q.max : ''), q.sys || '', q.deptOn ? 'Y' : 'N', q.dept || '', flag ? 'Y' : 'N', q.qtyGroup || '', (q.eligFor || []).join(','), q.kind === 'alt' ? 'Alt' : (q.kind === 'main' ? 'Main' : '')]);
  });
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Questions'); XLSX.writeFile(wb, 'RawData_Questions.xlsx');
}
function dlSysphyTemplate() {
  var aoa = [['St Cd', 'Article', 'Description', 'MRP', 'Sys'],
    ['HH02', 'JN799', 'Mens Slim Jeans 799', '799', '120'],
    ['HH02', 'JN999', 'Mens Straight Jeans 999', '999', '80'],
    ['EB01', 'JN799', 'Mens Slim Jeans 799', '799', '60']];
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'SysPhy'); XLSX.writeFile(wb, 'SysVsPhy_Template.xlsx');
}
var _hoData = null, _hoDescLabels = null;
var _refData = null;   // v31 — { byStore: {STCODE: {Field: value}}, fields: [Field,...] }
function onRefUpload(file) {
  if (!file) return; loader(true, 'Reading HO record data…'); var r = new FileReader();
  r.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' }), rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
      if (!rows.length) { loader(false); toast('Empty sheet'); return; }
      var header = rows[0] || [];
      var fields = []; for (var h = 1; h < header.length; h++) { var fn = (header[h] || '').toString().trim(); if (fn) fields.push(fn); }
      if (!fields.length) { loader(false); toast('Add at least one reference column after St Cd'); return; }
      var byStore = {};
      for (var i = 1; i < rows.length; i++) {
        var sc = (rows[i][0] || '').toString().trim().toUpperCase(); if (!sc) continue;
        var rec = {};
        for (var c = 1; c < header.length; c++) { var fn2 = (header[c] || '').toString().trim(); if (!fn2) continue; rec[fn2] = (rows[i][c] == null ? '' : rows[i][c]).toString(); }
        byStore[sc] = rec;
      }
      _refData = { byStore: byStore, fields: fields }; loader(false);
      $('refStatus').textContent = 'Loaded ' + Object.keys(byStore).length + ' store(s) · fields: ' + fields.join(', ');
      renderQRefFieldSelect();
    } catch (err) { loader(false); toast('Excel error: ' + err.message); }
  };
  r.readAsArrayBuffer(file);
}
function onHOUpload(file) {
  if (!file) return; loader(true, 'Reading Excel…'); var r = new FileReader();
  r.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' }), rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
      if (!rows.length) { loader(false); toast('Empty sheet'); return; }
      var header = rows[0] || [], lastCol = header.length - 1;
      // locate the Sys column (header contains sys/system); else last column
      var sysIdx = -1; for (var h = 1; h < header.length; h++) { if (/sys|system/i.test((header[h] || '').toString())) { sysIdx = h; break; } }
      if (sysIdx < 0) sysIdx = lastCol < 1 ? 1 : lastCol;
      var descIdx = []; for (var c = 1; c < sysIdx && descIdx.length < 6; c++) descIdx.push(c);
      var descLabels = descIdx.map(function (c) { return (header[c] || ('Field ' + c)).toString(); });
      var map = {};
      for (var i = 1; i < rows.length; i++) {
        var sc = (rows[i][0] || '').toString().trim().toUpperCase(); if (!sc) continue;
        var descs = descIdx.map(function (c) { return (rows[i][c] == null ? '' : rows[i][c]).toString(); });
        if (!map[sc]) map[sc] = [];
        map[sc].push({ descs: descs, sys: Number(rows[i][sysIdx]) || 0 });
      }
      _hoData = map; _hoDescLabels = descLabels; loader(false);
      $('hoStatus').textContent = 'Loaded ' + Object.keys(map).length + ' store(s) · ' + descLabels.length + ' descriptor col(s): ' + (descLabels.join(', ') || '(none)') + ' · Sys col: ' + (header[sysIdx] || 'col ' + (sysIdx + 1));
    } catch (err) { loader(false); toast('Excel error: ' + err.message); }
  };
  r.readAsArrayBuffer(file);
}
function readStartAt() {
  var d = ($('newStartDate').value || '').trim(), t = ($('newStartTime').value || '').trim();
  if (!d) return '';
  var dt = new Date(d + 'T' + (t || '00:00')); return isNaN(dt.getTime()) ? '' : dt.toISOString();
}
function saveSubject() {
  var name = ($('newSubjName').value || '').trim(); if (!name) { toast('Enter the survey name'); return; }
  var type = $('newSubjType').value, doc = { name: name, type: type, active: true, createdAt: nowISO() };
  if (type === 'pic') {
    var shots = _picShots.filter(function (s) { return (s.label && s.label.trim()) || s.sample; });
    if (!shots.length) { toast('Add at least one shot'); return; }
    for (var si = 0; si < shots.length; si++) {
      if (!shots[si].sample) { toast('Shot ' + (si + 1) + ' needs a reference sample'); return; }
      if (!shots[si].label || !shots[si].label.trim()) { toast('Shot ' + (si + 1) + ' needs a guideline name'); return; }
    }
    var views = shots.map(function (s) { return { label: s.label.trim(), sample: s.sample, note: (s.note || '').trim() }; });
    var guides = ($('newGuidelines').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    doc.samples = views.map(function (v) { return v.sample; }); doc.guidelines = guides; doc.views = views; doc.picCount = views.length;
    doc.deptOn = !!( $('picDeptOn') && $('picDeptOn').checked );
    doc.dept = doc.deptOn ? (($('picDept') && $('picDept').value) || '').trim() : '';
    if (doc.deptOn && !doc.dept) { toast('Choose the department (or turn tagging off)'); return; }
  }
  else { var mode = $('newDataMode').value; doc.dataMode = mode; if (mode === 'open') { if (!_openQs.length) { toast('Add at least one question'); return; } var refQNeeds = _openQs.some(function (qq) { return qq.refOn; }); if (refQNeeds && !_refData) { toast('A question has "As per HO record" ON — upload HO Record Data (or turn it off)'); return; } doc.questions = ensureQuestionFlagDefaults(_openQs.slice()); if (_refData) doc.refData = _refData; else doc.refData = null; } else { if (!_hoData) { toast('Upload system-data Excel'); return; } doc.hoData = _hoData; doc.descLabels = _hoDescLabels || []; } }
  if ($('scopeToggle').checked) { if (!_scopeStores || !_scopeStores.length) { toast('Upload the store list, or switch to All stores'); return; } doc.scope = 'select'; doc.storeList = _scopeStores.slice(); } else { doc.scope = 'all'; }
  doc.startAt = readStartAt(); doc.dueAt = readDueAt(); if (doc.dueAt && doc.startAt && doc.dueAt <= doc.startAt) { toast('Due time must be after the go-live time'); return; }
  doc.amValidation = $('amValToggle') ? !!$('amValToggle').checked : true;   // v24
  var done = function () { loader(false); try { invalidateSubjectCaches(); } catch (e) { } toast(_editId ? 'Survey updated' : 'Survey saved. It is live for stores now'); resetSubjectForm(); renderAdminSubjects(); };
  var write = function () {
    loader(true, 'Saving…');
    if (_editId) { delete doc.active; delete doc.createdAt; doc.updatedAt = nowISO(); var sref = db.collection('subjects').doc(_editId); sref.update(doc).catch(function (e) { if (/not.?found|no document/i.test((e && e.message) || '')) return sref.set(doc, { merge: true }); throw e; }).then(done).catch(function (e) { loader(false); toast(e.message); });   /* v42 — update() replaces hoData/refData whole (set+merge kept stale stores) */ }
    else { db.collection('subjects').add(doc).then(function (ref) { if ($('newSubjAlert') && $('newSubjAlert').checked) { try { alSend({ title: 'New survey: ' + doc.name, body: 'Open the app and complete it' + (doc.startAt ? ' (opens ' + fmtWhen(doc.startAt) + ')' : '') + '.', target: doc.scope === 'select' ? { mode: 'list', roles: ['store'], stores: doc.storeList.slice(), label: doc.storeList.length + ' store(s)' } : { mode: 'all', roles: ['store'], label: 'All stores' }, urgent: false, kind: 'survey', subjectId: ref.id }); } catch (e) { } } done(); }).catch(function (e) { loader(false); toast(e.message); }); }
  };
  if (doc.questions) uploadRefImgs(doc, write); else write();   /* v41 — push reference pictures first */
}
/* Reviewers sign in with their own account, so adding or removing one here also adds or stops the account */
function renderReviewers() {
  var box = $('revListAdmin'), rv = S.config.reviewers || {}, keys = Object.keys(rv);
  box.innerHTML = keys.length ? keys.map(function (code) { return '<div class="lrow"><div class="lcode">' + esc(code) + '</div><div class="linfo"><div class="lname">' + esc(rv[code]) + '</div></div><div class="lactions"><button type="button" class="btn btn-xs btn-red" data-c="' + esc(code) + '">Remove</button></div></div>'; }).join('') + '<div style="padding:12px 16px"><button type="button" class="btn btn-outline btn-sm" id="rvAcc">Create missing sign-in accounts</button></div>' : '<div class="empty"><div class="empty-t">No reviewers yet</div></div>';
  box.querySelectorAll('[data-c]').forEach(function (b) { b.addEventListener('click', function () { var c = this.getAttribute('data-c'); if (!confirm('Remove ' + rv[c] + '? Their sign-in stops too.')) return; saveReviewer(c, rv[c], true, function () { delete S.config.reviewers[c]; saveConfig(renderReviewers); }); }); });
  on('rvAcc', 'click', function () {
    loader(true, 'Creating accounts…'); call('listStaff').then(function (r) { var has = {}; (r.staff || []).forEach(function (u) { has[u.code] = 1; }); return call('saveStaff', { people: keys.filter(function (k) { return !has[k]; }).map(function (k) { return { role: 'reviewer', code: k, name: rv[k] }; }) }); })
      .then(function (r) { loader(false); var l = r.created || []; if (!l.length) { toast('Every reviewer already has an account'); return; } xlsDownload([['Emp code', 'Name', 'Temporary password']].concat(l.map(function (x) { return [x.code, x.name, x.password]; })), 'Reviewer accounts', 'Reviewer_accounts_' + toDateStr(new Date()) + '.xlsx'); toast(l.length + ' account(s) created'); }).catch(function (e) { loader(false); toast(errText(e)); });
  });
}
function saveReviewer(c, n, off, done) { loader(true, 'Saving…'); call('saveStaff', { people: [{ role: 'reviewer', code: c, name: n, disabled: off }] }).then(function (r) { loader(false); done(); if (!off && r.created && r.created.length) showSecret(n, c, r.created[0].password); }).catch(function (e) { loader(false); toast(errText(e)); }); }
function addReviewer() {
  var c = ($('rvCode').value || '').trim(), n = ($('rvName').value || '').trim(); if (!/^\d{5,}$/.test(c)) { toast('Reviewer emp code needs at least 5 digits'); return; } if (!n) { toast('Enter the reviewer name'); return; }
  call('listStaff').then(function (r) {
    var u = (r.staff || []).filter(function (x) { return x.code === c; })[0]; if (u && u.role !== 'reviewer') { toast(c + ' already has a ' + (ROLE_NAME[u.role] || u.role) + ' account'); return; }
    saveReviewer(c, n, false, function () { S.config.reviewers[c] = n; saveConfig(function () { $('rvCode').value = ''; $('rvName').value = ''; renderReviewers(); toast('Reviewer added'); }); });
  }).catch(function (e) { toast(errText(e)); });
}
function populateEmailSubjectFilter() {
  var sel = $('emailSubjectFilter'); if (!sel) return;
  db.collection('subjects').where('active', '==', true).get().then(function (qs) {
    var cur = sel.value;
    sel.innerHTML = '<option value="">— All active surveys —</option>';
    qs.forEach(function (d) { var o = d.data(); var opt = document.createElement('option'); opt.value = d.id; opt.textContent = o.name || d.id; if (d.id === cur) opt.selected = true; sel.appendChild(opt); });
    updateEmailFilterBadge();
  }).catch(function () { });
}
function updateEmailFilterBadge() {
  var sel = $('emailSubjectFilter'), badge = $('emailFilterBadge'); if (!sel || !badge) return;
  var v = sel.value, lbl = v ? ((sel.options[sel.selectedIndex] || {}).text || '') : '';
  var zfm = !($('chkZfmCc') && !$('chkZfmCc').checked);
  badge.innerHTML = v
    ? '<b>Sending for:</b> ' + esc(lbl) + ' &nbsp;·&nbsp; CC: AM' + (zfm ? ' + ZFM' : ' only')
    : 'No survey selected — will cover <b>all active surveys</b> &nbsp;·&nbsp; CC: AM' + (zfm ? ' + ZFM' : ' only');
  badge.style.color = v ? 'var(--green)' : 'var(--amber)';
}
function rejB64(str) { return btoa(unescape(encodeURIComponent(str))); }
/* RFC 2047 encoded-word so non-ASCII chars survive the .eml Subject header */
function emlSubject(text) {
  /* Strip any stray non-ASCII just in case, then encode cleanly */
  return '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(text))) + '?=';
}
function buildEml(to, cc, subject, html) {
  var lines = ['To: ' + to]; if (cc) lines.push('Cc: ' + cc);
  lines.push('Subject: ' + emlSubject(subject)); lines.push('X-Unsent: 1'); lines.push('MIME-Version: 1.0');
  lines.push('Content-Type: text/html; charset="utf-8"'); lines.push('Content-Transfer-Encoding: base64'); lines.push('');
  lines.push(rejB64(html).replace(/.{1,76}/g, '$&\r\n'));
  return lines.join('\r\n');
}
function rejDlEml(to, cc, subject, html, fname) {
  var blob = new Blob([buildEml(to, cc, subject, html)], { type: 'message/rfc822' }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = fname; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
}
function rejTable(title, color, rows, kind) {
  if (!rows.length) return '';
  var body = rows.map(function (o, i) {
    var typeTxt = o.type === 'pic' ? 'Execution Picture' : (o.dataMode === 'sysphy' ? 'Data — Sys vs Phy' : 'Data — Raw');
    var last = kind === 'rej'
      ? '<td style="padding:9px 10px;border:1px solid #e3e8ef;color:#c0392b">' + esc(o.reviewRemark || 'Re-do required') + '</td><td style="padding:9px 10px;border:1px solid #e3e8ef;text-align:center"><span style="background:#fdecea;color:#c0392b;font-weight:700;font-size:11px;padding:3px 8px;border-radius:4px;white-space:nowrap">RE-DO REQUIRED</span></td>'
      : '<td style="padding:9px 10px;border:1px solid #e3e8ef;color:#9a6700">Not yet submitted</td><td style="padding:9px 10px;border:1px solid #e3e8ef;text-align:center"><span style="background:#fff7e6;color:#9a6700;font-weight:700;font-size:11px;padding:3px 8px;border-radius:4px;white-space:nowrap">PENDING</span></td>';
    return '<tr style="background:' + (i % 2 ? '#f7f9fc' : '#ffffff') + '">' +
      '<td style="padding:9px 10px;border:1px solid #e3e8ef;text-align:center">' + (i + 1) + '</td>' +
      '<td style="padding:9px 10px;border:1px solid #e3e8ef;font-weight:700">' + esc(o.storeCode) + '</td>' +
      '<td style="padding:9px 10px;border:1px solid #e3e8ef">' + esc(o.storeName || '') + '</td>' +
      '<td style="padding:9px 10px;border:1px solid #e3e8ef">' + esc(o.subjectName) + '</td>' +
      '<td style="padding:9px 10px;border:1px solid #e3e8ef">' + esc(typeTxt) + '</td>' + last + '</tr>';
  }).join('');
  return '<div style="font-size:14px;font-weight:800;color:' + color + ';margin:16px 0 6px">' + title + ' (' + rows.length + ')</div>' +
    '<table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr style="background:#2c3e50;color:#fff">' +
    '<th style="padding:9px 10px;border:1px solid #2c3e50">#</th><th style="padding:9px 10px;border:1px solid #2c3e50;text-align:left">Store Code</th><th style="padding:9px 10px;border:1px solid #2c3e50;text-align:left">Store Name</th><th style="padding:9px 10px;border:1px solid #2c3e50;text-align:left">Subject</th><th style="padding:9px 10px;border:1px solid #2c3e50;text-align:left">Type</th><th style="padding:9px 10px;border:1px solid #2c3e50;text-align:left">Remark</th><th style="padding:9px 10px;border:1px solid #2c3e50">Status</th>' +
    '</tr></thead><tbody>' + body + '</tbody></table>';
}
function rejectHtml(amName, rejected, pending, whenTxt, subjName) {
  var portalUrl = 'https://shubhendusinha33-gif.github.io/ExecutionCheckPortal/';
  var subjLine = subjName ? (' — <b>' + esc(subjName) + '</b>') : '';
  return '<div style="font-family:Calibri,Segoe UI,Arial,sans-serif;color:#1f2d3d;max-width:880px">' +
    '<div style="background:linear-gradient(90deg,#1e3a8a,#1d4ed8);color:#fff;padding:14px 18px;border-radius:8px 8px 0 0">' +
    '<div style="font-size:18px;font-weight:800">Execution Check &amp; Data Compiler — Action Required</div>' +
    '<div style="font-size:12px;opacity:.9;margin-top:2px">' + whenTxt + ' &middot; AM: ' + esc(amName) + subjLine + ' &middot; Re-do ' + rejected.length + ' &middot; Pending ' + pending.length + '</div></div>' +
    '<div style="border:1px solid #e3e8ef;border-top:none;padding:16px 18px;border-radius:0 0 8px 8px">' +
    '<p style="margin:0 0 10px">Dear Store Team &amp; AM,</p>' +
    '<p style="margin:0 0 10px">Please action the items below on the portal link: <a href="' + safeSrc(portalUrl) + '" style="color:#1d4ed8;font-weight:700">' + portalUrl + '</a></p>' +
    '<ul style="margin:4px 0 12px;padding-left:20px;font-size:13px;color:#445;line-height:1.9">' +
    '<li><b style="color:#c0392b">Re-do</b> the rejected ones, and</li>' +
    '<li><b style="color:#9a6700">Complete</b> the pending ones.</li>' +
    '</ul>' +
    rejTable('Re-do Required', '#c0392b', rejected, 'rej') +
    rejTable('Pending — Not Yet Submitted', '#9a6700', pending, 'pend') +
    '<p style="margin:20px 0 2px">Regards,</p>' +
    '<p style="margin:0;font-weight:700">Central Ops Team</p>' +
    '<p style="margin:14px 0 0;font-size:11px;color:#94a3b8">Designed &amp; developed by Shubhendu Sinha · VMM Central Operations &amp; BI</p>' +
    '</div></div>';
}
function subjInScope(subj, code) { return subj.scope !== 'select' || (Array.isArray(subj.storeList) && subj.storeList.indexOf(code) > -1); }
