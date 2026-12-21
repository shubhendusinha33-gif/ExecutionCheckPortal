/* Execution Check v1.0 — forms */
'use strict';
/* === DATA FORM (MS-Forms style) === */
function openDataSubject(subj) {
  loader(true, 'Checking…');
  db.collection('submissions').doc(subDocId(subj.id)).get().then(function (d) {
    loader(false);
    if (d.exists && d.data().reviewStatus !== 'rejected') { var w = d.data(); toast('Already filled by ' + (w.designation || '') + ' ' + (w.empName || '') + ' — open “My Submissions”.'); return; }
    if (d.exists) toast('Re-do requested — please re-fill.');
    S.currentSubject = subj; $('dataSubjName').textContent = subj.name; if ($('dataHdrStore')) { var dc = $('dataHdrStore'); dc.textContent = (S.gps ? '' : '') + (S.storeCode || '') + (S.storeName ? ' · ' + S.storeName : ''); dc.title = S.gps ? ('GPS ' + S.gps) : ''; }
    var host = freshHost();
    if (subj.dataMode === 'sysphy') renderSysPhy(subj, host); else renderOpenForm(subj, host);
    stepStart(subj, host);
    showScreen('scrDataForm');
  }).catch(function (e) { loader(false); toast(e.message); });
}
function renderSysPhy(subj, host) {
  var rows = (subj.hoData && subj.hoData[S.storeCode]) ? subj.hoData[S.storeCode] : [], labels = subj.descLabels || [];
  if (!rows.length) { host.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No system data for ' + esc(S.storeCode) + '</div></div>'; return; }
  rows.forEach(function (r, i) {
    // backward-compat: old data used r.desc; new data uses r.descs[]
    var descArr = r.descs || (r.desc != null ? [r.desc] : []);
    var descHtml = descArr.map(function (v, k) { return '<div class="sp-d"><span class="sp-dl">' + esc(labels[k] || ('Field ' + (k + 1))) + ':</span> ' + esc(v) + '</div>'; }).join('');
    var card = document.createElement('div'); card.className = 'q-card';
    card.innerHTML = '<div class="q-card-head"><div class="q-no">' + (i + 1) + '</div><div class="q-q"><div class="q-q-title">' + (descArr.length ? esc(descArr[0]) : 'Item ' + (i + 1)) + '</div>' + (descArr.length > 1 ? '<div class="q-q-sub">' + descHtml + '</div>' : '') + '</div></div>' +
      '<div class="fd-box"><div class="fd-g"><div><div class="fd-l">System</div><div class="fd-ro">' + esc(r.sys) + '</div></div>' +
      '<div><div class="fd-l">Physical</div><input class="fd-i phy" inputmode="numeric" data-i="' + i + '"></div>' +
      '<div><div class="fd-l">Diff</div><div class="fd-ro" id="diff' + i + '">–</div></div>' +
      '<div><div class="fd-l">Diff %</div><div class="fd-ro" id="shr' + i + '">–</div></div></div></div>';
    host.appendChild(card);
  });
  var ins = host.querySelectorAll('.phy');
  for (var k = 0; k < ins.length; k++) ins[k].addEventListener('input', function () {
    var i = this.getAttribute('data-i'), sys = Number(rows[i].sys), phy = Number(this.value);
    if (this.value === '' || isNaN(phy)) { $('diff' + i).textContent = '–'; $('shr' + i).textContent = '–'; return; }
    var diff = sys - phy, shr = sys === 0 ? 0 : (diff / sys) * 100;
    $('diff' + i).textContent = diff; $('shr' + i).textContent = shr.toFixed(1) + '%'; $('shr' + i).style.color = diff !== 0 ? 'var(--red)' : 'var(--green)';
  });
}
/* --- live picture (question level): camera only, auto-compress to ~64KB --- */
var _qCamIdx = -1, _qCamHost = null;
function compressToKB(videoId, targetKB) {
  var sizes = [1280, 1024, 800, 640, 512];
  for (var s = 0; s < sizes.length; s++) {
    var u = grabFrame(videoId, sizes[s], targetKB, true);
    if (dataURLbytes(u) / 1024 <= targetKB) return u;
    if (s === sizes.length - 1) return u;
  }
  return null;
}
function openQCam(i, host, label) {
  _qCamIdx = i; _qCamHost = host;
  $('qCamTitle').textContent = label || 'Capture photo';
  $('ovQCam').classList.add('show');
  if (S.role === 'am') { $('qCamGeo').textContent = 'Camera only — no location captured for AM'; }   // v25
  else {
  $('qCamGeo').textContent = S.gps ? ('' + S.gps) : 'locating…';
  if (!S.gps) getGPS(function (gps, err, coords) { if (gps) { S.gps = gps; S.coords = coords; } $('qCamGeo').textContent = gps ? ('' + gps) : ('' + (err || 'no GPS')); });
  }
  startCam('qCamVid', 'environment', function (ok, msg) { if (!ok) toast(msg || 'Camera error'); });
}
function closeQCam() { stopCam(); $('ovQCam').classList.remove('show'); _qCamIdx = -1; _qCamHost = null; }
function shootQCam() {
  if (!camStream) { toast('Camera not ready'); return; }
  var host = _qCamHost, i = _qCamIdx;
  var dispEl = host ? host.querySelector('.q-disp[data-i="' + i + '"]') : null;   /* v42 — display check: sharper photo for review / AI */
  var u = dispEl ? grabFrame('qCamVid', 1200, 170, true) : compressToKB('qCamVid', 64);
  if (!u) { toast('Capture failed — try again'); return; }
  if (dispEl) { stopCam(); $('ovQCam').classList.remove('show'); _qCamIdx = -1; _qCamHost = null; dispTake(dispEl, u); return; }
  stopCam(); $('ovQCam').classList.remove('show');
  var proofEl = host ? host.querySelector('.q-proof[data-i="' + i + '"]') : null;   /* v36 — signed proof page */
  if (proofEl) { proofAdd(proofEl, u); try { host.dispatchEvent(new Event('input')); } catch (e) { } _qCamIdx = -1; _qCamHost = null; return; }
  var slot = host ? host.querySelector('.q-pic[data-i="' + i + '"]') : null;
  if (slot) {
    slot.setAttribute('data-val', u);
    slot.innerHTML = '<img src="' + safeSrc(u) + '" style="width:100%;max-width:260px;border-radius:8px;display:block;margin:6px 0"><div class="small text3">✓ Captured · ' + Math.round(dataURLbytes(u) / 1024) + ' KB</div>';
  }
  _qCamIdx = -1; _qCamHost = null;
}
/* === v26 — branching helpers (MS Forms style; no-op when branchOn unset) === */
function resolveBranchTarget(q, answerVal) {
  if (!q || !q.branchOn) return 'next';
  var hasOpts = (q.type === 'choice' || q.type === 'dropdown' || q.type === 'multi');
  if (hasOpts && q.branches) {
    var key = answerVal;
    if (q.type === 'multi' && answerVal) {
      // first matching selected option that has a branch (prefer non-next)
      var parts = String(answerVal).split(',').map(function (s) { return s.trim(); });
      for (var i = 0; i < parts.length; i++) { if (q.branches.hasOwnProperty(parts[i])) { key = parts[i]; break; } }
    }
    if (q.branches.hasOwnProperty(key)) return q.branches[key];
    return 'next';
  }
  return (q.goTo != null ? q.goTo : 'next');
}
function computeVisiblePath(qs, getAnswer) {
  // Returns ordered list of visible question indices following branch rules
  var vis = [], seen = {}, i = 0, guard = 0;
  if (!qs || !qs.length) return vis;
  while (i >= 0 && i < qs.length && guard++ < qs.length + 5) {
    if (seen[i]) break;
    seen[i] = 1; vis.push(i);
    var q = qs[i], ans = getAnswer(i, q);
    var tgt = resolveBranchTarget(q, ans);
    if (tgt === 'end') break;
    if (tgt === 'next' || tgt == null || tgt === '') { i = i + 1; continue; }
    var ni = Number(tgt);
    if (isNaN(ni) || ni < 0 || ni >= qs.length) { i = i + 1; continue; }
    i = ni;
  }
  return vis;
}
function readOpenAnswer(host, k, q) {
  if (!host || !q) return '';
  if (q.type === 'choice') { var rsel = host.querySelector('input[name="q' + k + '"]:checked'); return rsel ? rsel.value : ''; }
  if (q.type === 'multi') { var cks = host.querySelectorAll('input[type="checkbox"][data-i="' + k + '"]:checked'), vals = []; for (var m = 0; m < cks.length; m++) vals.push(cks[m].value); return vals.join(', '); }
  if (q.type === 'rating') { var hin = host.querySelector('.ms-stars[data-i="' + k + '"] input'); return hin ? hin.value : ''; }
  if (q.type === 'livepic') { var ps = host.querySelector('.q-pic[data-i="' + k + '"]'); return ps && ps.getAttribute('data-val') ? 'photo' : ''; }
  if (q.type === 'artlines') return String(artRead(host, k).total);
  if (q.type === 'pendlines') { var pyn = host.querySelector('input[name="q' + k + '"]:checked'); return pyn ? pyn.value : ''; }
  if (q.type === 'fileproof') { var pn = proofPages(host, k).length; return pn ? String(pn) : ''; }
  if (q.type === 'dispcheck') { var de = host.querySelector('.q-disp[data-i="' + k + '"]'), dn = de ? (de._shots || []).filter(Boolean).length : 0; return dn ? String(dn) : ''; }
  var gin = host.querySelector('.q-inp[data-i="' + k + '"]'); return gin ? gin.value : '';
}
function applyBranchVisibility(subj, host) {
  var qs = subj.questions || [];
  if (!qs.some(function (q) { return q && q.branchOn; })) {
    // no branching — show all (legacy)
    host.querySelectorAll('.ms-q[data-qi]').forEach(function (el) { el.style.display = ''; });
    return;
  }
  var vis = computeVisiblePath(qs, function (i, q) { return readOpenAnswer(host, i, q); });
  var set = {}; vis.forEach(function (i) { set[i] = 1; });
  host.querySelectorAll('.ms-q[data-qi]').forEach(function (el) {
    var i = Number(el.getAttribute('data-qi'));
    el.style.display = set[i] ? '' : 'none';
  });
}
/* ===== v36 — tracker helpers: article lines, proof pages, group checks ===== */
function trkKind(q) { var k = String((q && q.kind) || '').toLowerCase(); return k.indexOf('alt') === 0 ? 'alt' : (k.indexOf('main') === 0 ? 'main' : ''); }
function trkCfg(subj) {
  var qs = (subj && subj.questions) || [], g = {}, order = [];
  qs.forEach(function (q, i) {
    var k = q && q.qtyGroup ? String(q.qtyGroup).trim().toUpperCase() : ''; if (!k) return;
    if (!g[k]) { g[k] = { key: k, items: [], elig: [], last: i, dept: '', name: (String(q.label || k).split(' - ')[0] || k).trim() }; order.push(k); }
    g[k].items.push(i); g[k].last = i;
    if (!g[k].dept && q.deptOn && q.dept) g[k].dept = q.dept;
  });
  qs.forEach(function (q, i) { (q && q.eligFor || []).forEach(function (k) { k = String(k).trim().toUpperCase(); if (g[k]) g[k].elig.push(i); }); });
  return { groups: g, order: order, any: order.length > 0 };
}
/* qtyOf(i, q) → number. Returns { P1:{qty,elig,alt,diff,name}, …, _altUsed:bool } */
function grpCompute(subj, qtyOf) {
  var cfg = trkCfg(subj), qs = subj.questions || [], out = { _altUsed: false };
  cfg.order.forEach(function (k) {
    var gr = cfg.groups[k], qty = 0, alt = 0, elig = 0;
    gr.items.forEach(function (i) { var n = Number(qtyOf(i, qs[i])) || 0; qty += n; if (trkKind(qs[i]) === 'alt') alt += n; });
    gr.elig.forEach(function (i) { elig += Number(qtyOf(i, qs[i])) || 0; });
    if (alt > 0) out._altUsed = true;
    out[k] = { name: gr.name, qty: qty, elig: elig, alt: alt, diff: qty - elig };
  });
  /* an alt row outside any group still counts as "alt used" */
  qs.forEach(function (q, i) { if (!q.qtyGroup && trkKind(q) === 'alt' && (Number(qtyOf(i, q)) || 0) > 0) out._altUsed = true; });
  return out;
}
/* ===== v40 — Pending gift lines: Yes/No gate → 10 bill lines (line 1 mandatory), + add more ===== */
var PL_COLS = [['date', 'Bill date'], ['bill', 'Complete bill no'], ['mobile', 'Mobile no'], ['article', 'Article'], ['qty', 'Qty']];
function plReq(q, c) { return !(q && q.pcols && q.pcols[c] === false); }
function plArts(q) { return (q.options || []).map(function (x) { var pp = String(x).split('|'); return { code: (pp[0] || '').trim(), desc: (pp[1] || '').trim() }; }).filter(function (a) { return a.code; }); }
function plRowHtml(q, n, l) {
  l = l || {};
  var today = new Date(), mx = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
  var arts = plArts(q), cur = l.code || '';
  var opts = '<option value="">— Article —</option>' + arts.map(function (a) { return '<option value="' + esc(a.code) + '" data-d="' + esc(a.desc) + '"' + (a.code === cur ? ' selected' : '') + '>' + esc(a.code + (a.desc ? ' — ' + a.desc : '')) + '</option>'; }).join('');
  if (cur && !arts.some(function (a) { return a.code === cur; })) opts += '<option value="' + esc(cur) + '" data-d="' + esc(l.desc || '') + '" selected>' + esc(cur + (l.desc ? ' — ' + l.desc : '')) + '</option>';
  return '<div class="pl-row"><div class="pl-n">' + (n === 1 ? '<b>' + n + ' *</b>' : n) + '</div>' +
    '<input class="ms-in pl-date" type="date" max="' + mx + '" title="Pending / Bill date" value="' + esc(l.date || '') + '">' +
    '<input class="ms-in pl-bill" placeholder="Complete bill no" maxlength="40" value="' + esc(l.bill || '') + '">' +
    '<input class="ms-in pl-mob" type="tel" inputmode="numeric" maxlength="10" placeholder="Mobile (10 digits)" value="' + esc(l.mobile || '') + '">' +
    '<select class="ms-sel pl-art">' + opts + '</select>' +
    '<input class="ms-in pl-qty" inputmode="numeric" placeholder="Qty" value="' + esc(l.qty != null && l.qty !== '' ? l.qty : '') + '">' +
    (n === 1 ? '<span></span>' : '<button type="button" class="art-x pl-x" title="Remove line">×</button>') + '</div>';
}
function plBodyHtml(q, i) {
  var th = PL_COLS.map(function (c) { return '<span>' + c[1] + (plReq(q, c[0]) ? ' <b style="color:var(--red)">*</b>' : '') + (c[0] === 'bill' ? '<small>Mandatory — do not write a few digits</small>' : '') + '</span>'; }).join('');
  var rows = ''; for (var n = 1; n <= 10; n++) rows += plRowHtml(q, n);
  return '<div class="pl-yn"><label class="ms-opt"><input type="radio" name="q' + i + '" class="q-inp" data-i="' + i + '" value="No"> No — nothing pending</label><label class="ms-opt"><input type="radio" name="q' + i + '" class="q-inp" data-i="' + i + '" value="Yes"> Yes — gift(s) pending</label></div>' +
    '<div class="q-pend" data-i="' + i + '" style="display:none"><div class="small text2" style="margin-bottom:4px">Line 1 is mandatory · lines 2–10 optional (a line you start must be complete) · tap “+ Add Another Line” for more</div>' +
    '<div class="pl-scroll"><div class="pl-hd"><span>#</span>' + th + '<span></span></div><div class="pl-rows" data-i="' + i + '">' + rows + '</div></div>' +
    '<button type="button" class="btn btn-outline btn-sm q-artadd pl-add" style="margin-top:4px">+ Add Another Line</button><div class="pl-sum"></div></div>';
}
function plRenumber(box) { var rs = box.querySelectorAll('.pl-row'); for (var n = 0; n < rs.length; n++) { var el = rs[n].querySelector('.pl-n'); el.innerHTML = n === 0 ? '<b>1 *</b>' : String(n + 1); } }
function pendWire(card, host, q, k) {
  var wrap = card.querySelector('.q-pend'), box = card.querySelector('.pl-rows'), sum = card.querySelector('.pl-sum');
  var sync = function () { var yn = card.querySelector('input[name="q' + k + '"]:checked'); wrap.style.display = (yn && yn.value === 'Yes') ? 'block' : 'none'; };
  var recalc = function () { var r = pendRead(host, k, q, true); sum.textContent = r.lines.length + ' line(s) filled · total qty ' + r.total; };
  card.addEventListener('change', function () { sync(); recalc(); });
  card.querySelector('.pl-add').addEventListener('click', function () { box.insertAdjacentHTML('beforeend', plRowHtml(q, box.querySelectorAll('.pl-row').length + 1)); recalc(); });
  box.addEventListener('click', function (e) { if (e.target.classList.contains('pl-x')) { var row = e.target.closest('.pl-row'); if (row) row.remove(); plRenumber(box); recalc(); try { host.dispatchEvent(new Event('input')); } catch (e2) { } } });
  box.addEventListener('input', function (e) { var t = e.target; if (t.classList.contains('pl-mob') || t.classList.contains('pl-qty')) { var v = String(t.value).replace(/\D/g, ''); if (t.classList.contains('pl-mob')) v = v.slice(0, 10); if (v !== t.value) t.value = v; } recalc(); });
  card._plSync = sync; sync(); recalc();
}
/* quiet=true → never builds error text (used for the live summary) */
function pendRead(host, k, q, quiet) {
  var yn = host.querySelector('input[name="q' + k + '"]:checked'), ans = yn ? yn.value : '', out = { value: ans, lines: [], total: 0, bad: '' };
  if (ans !== 'Yes') return out;
  var box = host.querySelector('.pl-rows[data-i="' + k + '"]'); if (!box) return out;
  var rs = box.querySelectorAll('.pl-row');
  for (var n = 0; n < rs.length; n++) {
    var r = rs[n], sel = r.querySelector('.pl-art'), so = sel.options[sel.selectedIndex];
    var l = { date: (r.querySelector('.pl-date').value || '').trim(), bill: (r.querySelector('.pl-bill').value || '').trim(), mobile: (r.querySelector('.pl-mob').value || '').trim(), code: sel.value || '', desc: (sel.value && so) ? (so.getAttribute('data-d') || '') : '', qty: (r.querySelector('.pl-qty').value || '').trim() };
    var started = !!(l.date || l.bill || l.mobile || l.code || l.qty);
    if (!started) { if (n === 0 && !quiet) out.bad = out.bad || 'Line 1 is mandatory — enter at least one pending bill'; continue; }
    if (!quiet) {
      var miss = [];
      if (plReq(q, 'date') && !l.date) miss.push('Bill date'); if (plReq(q, 'bill') && !l.bill) miss.push('Complete bill no'); if (plReq(q, 'mobile') && !l.mobile) miss.push('Mobile no'); if (plReq(q, 'article') && !l.code) miss.push('Article'); if (plReq(q, 'qty') && !l.qty) miss.push('Qty');
      if (miss.length) out.bad = out.bad || ('Line ' + (n + 1) + ': ' + miss.join(', ') + ' required');
      else if (l.mobile && !/^\d{10}$/.test(l.mobile)) out.bad = out.bad || ('Line ' + (n + 1) + ': mobile no must be exactly 10 digits');
      else if (l.qty && !(/^\d+$/.test(l.qty) && Number(l.qty) >= 1)) out.bad = out.bad || ('Line ' + (n + 1) + ': qty must be a whole number, 1 or more');
    }
    l.qty = l.qty === '' ? '' : Number(l.qty) || 0; out.lines.push(l); out.total += Number(l.qty) || 0;
  }
  return out;
}
function pendSummary(lines) { return (lines || []).map(function (l, i) { return (i + 1) + ') ' + [l.date, 'Bill ' + (l.bill || '—'), l.mobile, (l.code || '') + (l.desc ? ' ' + l.desc : ''), '×' + (l.qty === '' || l.qty == null ? '—' : l.qty)].filter(Boolean).join(' · '); }).join('  |  '); }
function pendPrefill(card, host, q, k, a) {
  var r = host.querySelector('input[name="q' + k + '"][value="' + String(a.value || '').replace(/"/g, '') + '"]'); if (r) r.checked = true;
  var box = card.querySelector('.pl-rows'), ls = a.lines || []; if (!box) return;
  var rows = ''; for (var n = 0; n < Math.max(10, ls.length); n++) rows += plRowHtml(q, n + 1, ls[n]);
  box.innerHTML = rows; if (card._plSync) card._plSync(); try { box.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { }
}
function artRowHtml(l) {
  l = l || {};
  return '<div class="art-row"><input class="ms-in art-code" inputmode="numeric" placeholder="Article code" value="' + esc(l.code || '') + '"><input class="ms-in art-desc" placeholder="Article description" value="' + esc(l.desc || '') + '"><input class="ms-in art-qty" inputmode="numeric" placeholder="Qty" value="' + esc(l.qty != null && l.qty !== '' ? l.qty : '') + '"><button type="button" class="art-x" title="Remove line">×</button></div>';
}
function artRead(host, k) {
  var box = host.querySelector('.q-art[data-i="' + k + '"]'), lines = [], total = 0, bad = '';
  if (!box) return { lines: lines, total: 0, bad: '' };
  box.querySelectorAll('.art-row').forEach(function (r) {
    var c = (r.querySelector('.art-code').value || '').trim(), d = (r.querySelector('.art-desc').value || '').trim(), qv = (r.querySelector('.art-qty').value || '').trim();
    if (!c && !d && !qv) return;
    var n = Number(qv);
    if (qv === '' || isNaN(n) || n < 0) { bad = bad || 'Enter a valid qty for article ' + (c || d); return; }
    if (!c || !d) { bad = bad || 'Each article line needs Article Code and Description'; }
    lines.push({ code: c, desc: d, qty: n }); total += n;
  });
  return { lines: lines, total: total, bad: bad };
}
function artWire(card, host) {
  var box = card.querySelector('.q-art'), tot = card.querySelector('.q-arttot');
  var recalc = function () { var k = box.getAttribute('data-i'), r = artRead(host, k); if (tot) tot.textContent = 'Total qty: ' + r.total + ' · ' + r.lines.length + ' article line(s)'; };
  card.querySelector('.q-artadd').addEventListener('click', function () { box.insertAdjacentHTML('beforeend', artRowHtml()); recalc(); try { host.dispatchEvent(new Event('input')); } catch (e) { } });
  box.addEventListener('click', function (e) { if (e.target.classList.contains('art-x')) { var row = e.target.closest('.art-row'); if (row) row.remove(); if (!box.querySelector('.art-row')) box.insertAdjacentHTML('beforeend', artRowHtml()); recalc(); try { host.dispatchEvent(new Event('input')); } catch (e2) { } } });
  box.addEventListener('input', recalc);
  card._artRecalc = recalc; recalc();
}
function proofPages(host, k) { var el = host.querySelector('.q-proof[data-i="' + k + '"]'); return (el && el._pages) ? el._pages.slice() : []; }
function proofPaint(el) {
  var pg = el._pages || [], max = Number(el.getAttribute('data-max')) || 5;
  el.innerHTML = '<div class="proof-grid">' + pg.map(function (u, i) { return '<div class="proof-th"><img src="' + safeSrc(u) + '"><button type="button" data-pi="' + i + '" title="Remove page">×</button><div class="small text3">Page ' + (i + 1) + '</div></div>'; }).join('') + '</div>' + (pg.length ? '' : '<div class="small text3">No page captured yet</div>');
  var btn = el.parentNode && el.parentNode.querySelector('.q-proofbtn');
  if (btn) { btn.disabled = pg.length >= max; btn.textContent = pg.length >= max ? 'Max ' + max + ' pages captured' : 'Capture page ' + (pg.length + 1); }
}
function proofAdd(el, u) { el._pages = (el._pages || []).concat([u]); proofPaint(el); }
/* Group check boxes — inserted after the last question of each group */
function grpInsertBoxes(subj, host) {
  var cfg = trkCfg(subj); if (!cfg.any) return;
  cfg.order.forEach(function (k) {
    var gr = cfg.groups[k], els = host.querySelectorAll('.ms-q[data-qi="' + gr.last + '"]'), after = els[els.length - 1]; if (!after) return;
    var b = document.createElement('div'); b.className = 'ms-q grp-box'; b.setAttribute('data-g', k);
    b.innerHTML = '<div class="grp-st">' + esc(gr.name) + '</div><div class="small text2 grp-sub"></div><textarea class="ms-in grp-reason" data-g="' + esc(k) + '" placeholder="Reason for mismatch (required to submit)" style="display:none;margin-top:6px"></textarea>';
    after.parentNode.insertBefore(b, after.nextSibling);
  });
}
function domQtyOf(host) { return function (i, q) { if (q && q.type === 'artlines') return artRead(host, i).total; var el = host.querySelector('.q-inp[data-i="' + i + '"]'); var n = el ? Number(el.value) : 0; return isNaN(n) ? 0 : n; }; }
function grpPaint(subj, host) {
  var cfg = trkCfg(subj); if (!cfg.any) return null;
  var G = grpCompute(subj, domQtyOf(host));
  cfg.order.forEach(function (k) {
    var b = host.querySelector('.grp-box[data-g="' + k + '"]'); if (!b) return;
    var g = G[k], ok = g.diff === 0, ta = b.querySelector('.grp-reason');
    b.className = 'ms-q grp-box ' + (ok ? 'ok' : 'bad');
    b.querySelector('.grp-st').innerHTML = esc(g.name) + ' — total <b>' + g.qty + '</b> vs eligible <b>' + g.elig + '</b> · ' + (ok ? '<span style="color:var(--green)">✓ matches</span>' : '<span style="color:var(--red)">' + (g.diff < 0 ? 'short ' + (-g.diff) : 'excess ' + g.diff) + ' — must match to submit</span>');
    b.querySelector('.grp-sub').textContent = g.alt ? ('Alternate qty ' + g.alt + ' — flagged to HO; reason + approval ref required') : '';
    if (ta) ta.style.display = 'none';   /* v37 — no reason override; totals must match */
  });
  return G;
}
function grpReasons(host) { var r = {}; host.querySelectorAll('.grp-reason').forEach(function (t) { r[t.getAttribute('data-g')] = (t.value || '').trim(); }); return r; }
/* Build grpChk for the submission doc; returns { chk, err } */
function grpCheckForSave(subj, host) {
  var cfg = trkCfg(subj); if (!cfg.any) return { chk: null, err: '', altUsed: false };
  var G = grpCompute(subj, domQtyOf(host)), R = grpReasons(host), chk = {}, err = '';
  cfg.order.forEach(function (k) {
    var g = G[k]; chk[k] = { name: g.name, qty: g.qty, elig: g.elig, alt: g.alt, diff: g.diff, reason: g.diff ? (R[k] || '') : '' };
    if (g.diff && !err) err = g.name + ': total ' + g.qty + ' vs eligible ' + g.elig + ' (' + (g.diff < 0 ? 'short ' + (-g.diff) : 'excess ' + g.diff) + ') — quantities must match to submit';   /* v37 — hard block */
  });
  return { chk: chk, err: err, altUsed: G._altUsed };
}
function grpSummaryHtml(o) {
  var g = o && o.grpChk; if (!g) return '';
  var ks = Object.keys(g); if (!ks.length) return '';
  return '<div class="rem-lbl">Quantity check</div>' + ks.map(function (k) { var x = g[k], ok = !x.diff; return '<div class="ms-q grp-box ' + (ok ? 'ok' : 'bad') + '" style="margin-bottom:6px"><div class="grp-st">' + esc(x.name || k) + ' — total <b>' + esc(x.qty) + '</b> vs eligible <b>' + esc(x.elig) + '</b> · ' + (ok ? '<span style="color:var(--green)">✓ matches</span>' : '<span style="color:var(--red)">' + (x.diff < 0 ? 'short ' + (-x.diff) : 'excess ' + x.diff) + '</span>') + (x.alt ? ' · <span style="color:var(--amber)">alt ' + esc(x.alt) + '</span>' : '') + '</div>' + (x.reason ? '<div class="small" style="margin-top:3px">Reason: ' + esc(x.reason) + '</div>' : '') + '</div>'; }).join('');
}
function subIdOf(o) { return o._id || ((o.subjectId || '') + '__' + (o.storeCode || '')); }
var _proofReg = {}, _dispCaps = {};   /* inline-fallback proofs, keyed by submission id */
/* Extra answer renderers for the new types; returns '' for every other type */
function ansExtraHtml(a, o) {
  if (!a) return '';
  if (a.type === 'artlines') {
    var ls = a.lines || [];
    return '<div>Total qty <b>' + esc(a.value != null && a.value !== '' ? a.value : 0) + '</b></div>' + (ls.length ? '<table class="art-tbl"><tr><th>Code</th><th>Description</th><th>Qty</th></tr>' + ls.map(function (l) { return '<tr><td>' + esc(l.code) + '</td><td>' + esc(l.desc) + '</td><td>' + esc(l.qty) + '</td></tr>'; }).join('') + '</table>' : '<div class="small text3">No article lines</div>');
  }
  if (a.type === 'pendlines') {
    var pls = a.lines || [];
    if (String(a.value) !== 'Yes') return esc(a.value || '—');
    return '<div><b style="color:var(--red)">Yes — pending</b> · ' + pls.length + ' bill line(s) · total qty <b>' + esc(a.total != null ? a.total : '') + '</b></div>' + (pls.length ? '<div class="tbl-wrap"><table class="art-tbl"><tr><th>#</th><th>Bill date</th><th>Bill no</th><th>Mobile</th><th>Article</th><th>Qty</th></tr>' + pls.map(function (l, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(l.date) + '</td><td>' + esc(l.bill) + '</td><td>' + esc(l.mobile) + '</td><td>' + esc((l.code || '') + (l.desc ? ' — ' + l.desc : '')) + '</td><td>' + esc(l.qty) + '</td></tr>'; }).join('') + '</table></div>' : '');
  }
  if (a.type === 'dispcheck') {   /* v42 */
    if (!a.photos) return '—';
    var dsid = subIdOf(o || {}), dk = 'q' + a.qIdx, m = a.match || [], lb = a.shotLabels || [];
    if (o && o.proofInline) _proofReg[dsid] = o.proofInline;
    _dispCaps[dsid + '|' + dk] = m.map(function (x, i) { return (lb[i] || ('Photo ' + (i + 1))) + (x && x.score != null ? ' · match ' + x.score + '%' : '') + (x && x.flagged ? ' · flagged' : ''); });
    var aiTxt = a.ai ? '<div class="small" style="margin-top:4px">' + aiBadgeHtml(a.ai) + '</div>' : '';
    return '<div>' + esc(a.photos) + ' photo(s)' + (a.flagged ? ' · <b style="color:var(--red)">flagged</b>' : '') + '</div>' + aiTxt + '<div class="proof-view" data-sub="' + esc(dsid) + '" data-q="' + esc(dk) + '" data-kind="disp"><button type="button" class="btn btn-outline btn-sm js-proof-load">View display photo(s)</button></div>';
  }
  if (a.type === 'fileproof') {
    if (!a.pages) return '—';
    var sid = subIdOf(o || {});
    if (o && o.proofInline) _proofReg[sid] = o.proofInline;
    return '<div class="proof-view" data-sub="' + esc(sid) + '" data-q="q' + esc(a.qIdx) + '"><button type="button" class="btn btn-outline btn-sm js-proof-load">View signed proof — ' + esc(a.pages) + ' page(s)</button></div>';
  }
  return '';
}
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('.js-proof-load') : null; if (!b) return;
  e.preventDefault();
  var box = b.parentNode, sid = box.getAttribute('data-sub'), qk = box.getAttribute('data-q');
  var show = function (files) {
    var pg = (files && files[qk]) || [];
    if (box.getAttribute('data-kind') === 'disp') { var caps = _dispCaps[sid + '|' + qk] || []; box.innerHTML = pg.length ? pg.map(function (u, i) { return '<img class="js-zoom" data-title="' + esc(caps[i] || ('Photo ' + (i + 1))) + '" src="' + safeSrc(u) + '" style="width:100%;max-width:320px;border-radius:8px;margin:4px 0;display:block"><div class="small text3">' + esc(caps[i] || ('Photo ' + (i + 1))) + ' · tap to zoom</div>'; }).join('') : '<div class="small text3">Photos not found</div>'; return; }
    box.innerHTML = pg.length ? pg.map(function (u, i) { return '<a href="' + safeSrc(u) + '" download="' + esc(sid.split('__').pop() + '_proof_p' + (i + 1)) + '.jpg"><img src="' + safeSrc(u) + '" style="width:100%;max-width:320px;border-radius:8px;margin:4px 0;display:block"></a><div class="small text3">Page ' + (i + 1) + ' · tap to download</div>'; }).join('') : '<div class="small text3">Proof not found</div>';
  };
  if (_proofReg[sid]) { show(_proofReg[sid]); return; }
  b.disabled = true; b.textContent = 'Loading…';
  db.collection('subfiles').doc(sid).get().then(function (d) { show(d.exists ? (d.data().files || {}) : {}); })
    .catch(function (err) { b.disabled = false; b.textContent = 'Retry'; toast(err.message); });
});
/* ==========================================================================
   v41 — QUESTION REFERENCE PICTURE
   Admin attaches one picture per question (drag / paste / upload). It is
   compressed once, stored as its own doc in qrefimgs/{id} so the subject doc
   stays light, and the question keeps only refImg = id. If Firestore rules
   block qrefimgs, the picture is kept inline as refImgData (fallback).
   ========================================================================== */
var REFIMG_COLL = 'qrefimgs';
var REFIMG_MAX_KB = 200;          // upper size per picture
var REFIMG_SMALL_PX = 500;        // warn below this — would look soft when zoomed
var _refImgCache = {}, _refImgWait = {};
function refImgCompress(img) {
  var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, best = null;
  var sizes = [1400, 1200, 1024, 900];
  for (var si = 0; si < sizes.length; si++) {
    var sc = Math.min(1, sizes[si] / Math.max(w, h)), cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, cw, ch);          // transparent PNG -> white, not black
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, cw, ch);
    for (var q = 0.9; q >= 0.66; q -= 0.06) {               // quality floor keeps labels readable
      var u = c.toDataURL('image/jpeg', q); best = u;
      if (dataURLbytes(u) <= REFIMG_MAX_KB * 1024) return u;
    }
  }
  return best;
}
function refImgGet(id, cb) {
  if (!id) { cb(''); return; }
  if (_refImgCache[id]) { cb(_refImgCache[id]); return; }
  if (_refImgWait[id]) { _refImgWait[id].push(cb); return; }
  _refImgWait[id] = [cb];
  var fin = function (u) { var l = _refImgWait[id] || []; delete _refImgWait[id]; l.forEach(function (f) { f(u); }); };
  db.collection(REFIMG_COLL).doc(id).get().then(function (d) {
    var u = d.exists ? ((d.data() || {}).data || '') : '';
    if (u) _refImgCache[id] = u;
    fin(u);
  }).catch(function (e) { console.warn('[v41] ref picture load failed', e && e.message); fin(''); });
}
function refImgHtml(q, i) {
  if (!q || (!q.refImg && !q.refImgData)) return '';
  var src = q.refImgData || _refImgCache[q.refImg] || '';
  var ttl = 'Q' + (i + 1) + ' · ' + (q.label || '');
  return '<div class="qref-wrap' + (src ? '' : ' loading') + '"><img class="qref-img js-zoom" alt="Reference picture" data-title="' + esc(ttl) + '"' +
    (!src ? ' data-refid="' + esc(q.refImg) + '"' : ' src="' + safeSrc(src) + '"') + '><div class="qref-cap">Tap the picture to zoom</div></div>';
}
function paintRefImgs(root) {
  var ims = (root || document).querySelectorAll('img[data-refid]');
  Array.prototype.forEach.call(ims, function (im) {
    if (im.getAttribute('src')) return;
    refImgGet(im.getAttribute('data-refid'), function (u) {
      var wrap = im.parentNode;
      if (u) { im.src = u; if (wrap) wrap.classList.remove('loading'); }
      else if (wrap) { wrap.classList.remove('loading'); wrap.innerHTML = '<div class="small text3" style="padding:10px">Reference picture not available</div>'; }
    });
  });
}
/* save-time: push pending inline pictures to qrefimgs, then continue */
function uploadRefImgs(doc, next) {
  /* v42 — also uploads per-photo samples of Display check questions (q.shots[]) */
  var qs = doc.questions || [], pend = [], blocked = false, k = 0;
  var consider = function (o, mirror, label) { if (!o) return; if (o.refImgData && !o.refImg) pend.push({ o: o, m: mirror, label: label }); else if (o.refImg && o.refImgData) delete o.refImgData; };
  qs.forEach(function (q, i) {
    consider(q, _openQs[i], q.label);
    (q.shots || []).forEach(function (sh, si) { consider(sh, _openQs[i] && _openQs[i].shots && _openQs[i].shots[si], (q.label || '') + ' — ' + (sh.label || '')); });
  });
  var checkSize = function () {
    if (JSON.stringify(doc).length > 1000000) {
      loader(false);
      toast('Survey too large to save with pictures inside it — ask to allow the "' + REFIMG_COLL + '" collection in Firestore rules, or use fewer pictures');
      return;
    }
    if (blocked) toast('Pictures kept inside the survey (Firestore rules block "' + REFIMG_COLL + '") — works, but keep picture count low');
    next();
  };
  if (!pend.length) { checkSize(); return; }
  loader(true, 'Uploading ' + pend.length + ' picture(s)…');
  (function step() {
    if (k >= pend.length) { checkSize(); return; }
    var it = pend[k];
    if (blocked) { k++; step(); return; }
    db.collection(REFIMG_COLL).add({ data: it.o.refImgData, label: it.label || '', subjectName: doc.name || '', ts: nowISO(), by: S.empcode || '' }).then(function (ref) {
      _refImgCache[ref.id] = it.o.refImgData;
      it.o.refImg = ref.id; delete it.o.refImgData;
      if (it.m && it.m !== it.o) { it.m.refImg = ref.id; delete it.m.refImgData; }   // retry-safe: no duplicate upload
      k++; step();
    }).catch(function (e) {
      if (/permission|insufficient/i.test((e && e.message) || '')) { console.warn('[v41] ' + REFIMG_COLL + ' write blocked by rules — keeping pictures inline', e.message); blocked = true; k++; step(); }
      else { loader(false); toast('Picture upload failed: ' + e.message); }
    });
  })();
}

/* --- full-screen zoom viewer --- */
var _zm = { z: 1, nw: 0, nh: 0 };
function openZoom(src, title) {
  var ov = $('ovZoom'), im = $('zoomImg'); if (!ov || !im || !src) return;
  $('zoomTitle').textContent = title || 'Picture';
  _zm.z = 1; _zm.nw = 0; _zm.nh = 0;
  im.onload = function () { _zm.nw = im.naturalWidth; _zm.nh = im.naturalHeight; zoomApply(); };
  ov.classList.add('show');
  im.src = src;
  if (im.complete && im.naturalWidth) im.onload();
}
function closeZoom() { var ov = $('ovZoom'); if (ov) ov.classList.remove('show'); var im = $('zoomImg'); if (im) im.removeAttribute('src'); }
function zoomFit() { var st = $('zoomStage'); return Math.min((st.clientWidth - 16) / _zm.nw, (st.clientHeight - 16) / _zm.nh); }
function zoomApply(cx, cy) {
  var st = $('zoomStage'), im = $('zoomImg'); if (!_zm.nw || !st) return;
  var ax = null, ay = null;
  if (cx != null && im.offsetWidth) { ax = (st.scrollLeft + cx - im.offsetLeft) / im.offsetWidth; ay = (st.scrollTop + cy - im.offsetTop) / (im.offsetHeight || 1); }
  im.style.width = Math.max(40, Math.round(_zm.nw * zoomFit() * _zm.z)) + 'px';
  $('zoomPct').textContent = Math.round(_zm.z * 100) + '%';
  if (ax != null) { st.scrollLeft = im.offsetLeft + ax * im.offsetWidth - cx; st.scrollTop = im.offsetTop + ay * im.offsetHeight - cy; }
}
function zoomSet(z, cx, cy) {
  var st = $('zoomStage');
  _zm.z = Math.max(1, Math.min(6, z));
  if (cx == null) { cx = st.clientWidth / 2; cy = st.clientHeight / 2; }
  zoomApply(cx, cy);
}
function wireZoom() {
  var st = $('zoomStage'); if (!st) return;
  var pinch = null, lastTap = 0, drag = null;
  var rel = function (x, y) { var r = st.getBoundingClientRect(); return { x: x - r.left, y: y - r.top }; };
  var dist = function (a, b) { return Math.sqrt(Math.pow(a.clientX - b.clientX, 2) + Math.pow(a.clientY - b.clientY, 2)); };
  st.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2) { var a = e.touches[0], b = e.touches[1]; pinch = { d: dist(a, b) || 1, z: _zm.z, c: rel((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2) }; }
  }, { passive: true });
  st.addEventListener('touchmove', function (e) {
    if (pinch && e.touches.length === 2) { e.preventDefault(); zoomSet(pinch.z * dist(e.touches[0], e.touches[1]) / pinch.d, pinch.c.x, pinch.c.y); }
  }, { passive: false });
  st.addEventListener('touchend', function (e) {
    if (pinch) { if (e.touches.length < 2) { pinch = null; lastTap = 0; } return; }
    if (e.touches.length === 0 && e.changedTouches.length === 1) {
      var now = Date.now();
      if (now - lastTap < 300) { var t = e.changedTouches[0], p = rel(t.clientX, t.clientY); zoomSet(_zm.z > 1.05 ? 1 : 2.5, p.x, p.y); lastTap = 0; e.preventDefault(); }
      else lastTap = now;
    }
  }, { passive: false });
  st.addEventListener('dblclick', function (e) { var p = rel(e.clientX, e.clientY); zoomSet(_zm.z > 1.05 ? 1 : 2.5, p.x, p.y); });
  st.addEventListener('wheel', function (e) { e.preventDefault(); var p = rel(e.clientX, e.clientY); zoomSet(_zm.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), p.x, p.y); }, { passive: false });
  st.addEventListener('mousedown', function (e) { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, l: st.scrollLeft, t: st.scrollTop }; st.classList.add('grab'); e.preventDefault(); });
  window.addEventListener('mousemove', function (e) { if (!drag) return; st.scrollLeft = drag.l - (e.clientX - drag.x); st.scrollTop = drag.t - (e.clientY - drag.y); });
  window.addEventListener('mouseup', function () { drag = null; st.classList.remove('grab'); });
  window.addEventListener('resize', function () { if ($('ovZoom').classList.contains('show')) zoomApply(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('ovZoom').classList.contains('show')) closeZoom(); });
  on('btnZoomIn', 'click', function () { zoomSet(_zm.z * 1.5); });
  on('btnZoomOut', 'click', function () { zoomSet(_zm.z / 1.5); });
  on('btnZoomFit', 'click', function () { zoomSet(1); });
  on('btnZoomClose', 'click', closeZoom);
  document.addEventListener('click', function (e) {
    var im = e.target && e.target.closest ? e.target.closest('img.js-zoom') : null;
    if (!im || !im.getAttribute('src')) return;
    e.preventDefault(); e.stopPropagation();
    openZoom(im.src, im.getAttribute('data-title') || 'Picture');
  }, true);
}

/* --- admin: question builder picture box --- */
var _qRefPic = { id: '', data: '' };
function setQRefPic(p) { _qRefPic = { id: (p && p.id) || '', data: (p && p.data) || '' }; paintQRefPic(); }
function paintQRefPic() {
  try { qedPreview(); } catch (e) { }
  var empty = $('qRefDropEmpty'), has = $('qRefDropHas'), im = $('qRefPrev'), info = $('qRefInfo');
  if (!empty || !has || !im) return;
  var any = !!(_qRefPic.id || _qRefPic.data);
  empty.style.display = any ? 'none' : 'block'; has.style.display = any ? 'flex' : 'none';
  if (!any) { im.removeAttribute('src'); im.onload = null; return; }
  im.onload = function () { if (info) info.textContent = im.naturalWidth + ' × ' + im.naturalHeight + ' px · ' + Math.round(dataURLbytes(im.src) / 1024) + ' KB' + (_qRefPic.data ? ' · saves with the survey' : ' · saved'); };
  if (_qRefPic.data) { im.src = _qRefPic.data; return; }
  im.removeAttribute('src'); if (info) info.textContent = 'Loading saved picture…';
  var wantId = _qRefPic.id;
  refImgGet(wantId, function (u) { if (_qRefPic.id !== wantId) return; if (u) im.src = u; else if (info) info.textContent = 'Saved picture could not be loaded — Replace it'; });
}
function handleQRefFile(file) {
  if (!file || !/^image\//.test(file.type || '')) { toast('Please use an image file (JPG / PNG)'); return; }
  loader(true, 'Preparing picture…');
  blobToImg(file, function (im, url) {
    if (!im) { loader(false); toast('Could not read that image'); return; }
    var u = refImgCompress(im); try { URL.revokeObjectURL(url); } catch (e) { }
    loader(false);
    if (!u) { toast('Could not process that image'); return; }
    setQRefPic({ data: u });
    var side = Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height);
    toast(side < REFIMG_SMALL_PX ? 'Picture is small (' + side + ' px) — may look blurry when zoomed; use a bigger one if you can' : 'Picture attached (' + Math.round(dataURLbytes(u) / 1024) + ' KB) — click Add / Update question');
  });
}

/* ==========================================================================
   v42 — DISPLAY CHECK question (type 'dispcheck')
   Single or multiple live photos. Each shot can carry its own reference
   picture; with q.match ON the photo is checked against that reference by
   runGate (pass mark from Settings, 4 failed tries → send flagged).
   q.aiItems / q.aiPass are only used later by Admin → AI → Analyze photos.
   Photos go to subfiles/{sid}.files['q'+k] (inline fallback) like signed proofs.
   ========================================================================== */
function dispShots(q) {
  if (q && q.multi && q.shots && q.shots.length) return q.shots;
  return [{ label: (q && q.shotLabel) || 'Photo', refImg: q && q.refImg, refImgData: q && q.refImgData, _q: true }];
}
function dispRefUrl(shot, cb) {
  if (!shot) { cb(''); return; }
  if (shot.refImgData) { cb(shot.refImgData); return; }
  if (shot.refImg) refImgGet(shot.refImg, function (d) { cb(d || ''); }); else cb('');
}
function dispBodyHtml(q, i) {
  var sh = dispShots(q), multi = sh.length > 1;
  var h = '<div class="q-disp" data-i="' + i + '">';
  sh.forEach(function (s, si) {
    var ref = multi && (s.refImg || s.refImgData) ? '<img class="disp-ref js-zoom" data-title="' + esc(s.label || ('Photo ' + (si + 1))) + ' — reference"' + (s.refImgData ? ' src="' + safeSrc(s.refImgData) + '"' : ' data-refid="' + esc(s.refImg) + '"') + '>' : '';
    h += '<div class="disp-row" data-s="' + si + '">' + (multi ? '<div class="disp-lbl"><b>' + (si + 1) + '.</b> ' + esc(s.label || ('Photo ' + (si + 1))) + '</div>' : '') +
      '<div class="disp-pair">' + (ref ? '<div class="disp-cell"><div class="disp-cap">Sample</div>' + ref + '</div>' : '') +
      '<div class="disp-cell"><div class="disp-cap">Your photo</div><div class="disp-shot"><span>Not taken yet</span></div></div></div>' +
      '<div class="disp-msg"></div><button type="button" class="btn btn-blue btn-sm disp-btn" data-s="' + si + '">Take photo</button></div>';
  });
  return h + '</div><div class="small text3" style="margin-top:4px">Live camera only' + (q.match ? ' · photo is checked against the sample' : '') + '</div>';
}
function dispWire(card, host, q, i) {
  var el = card.querySelector('.q-disp'); if (!el) return;
  el._q = q; el._shots = []; el._fails = [];
  paintRefImgs(card);
  el.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.disp-btn') : null; if (!b) return;
    if (b.getAttribute('data-ov')) { dispAccept(el, Number(b.getAttribute('data-s')), el._pending, true); return; }
    el._cur = Number(b.getAttribute('data-s'));
    var sh = dispShots(q)[el._cur] || {};
    openQCam(i, host, (sh.label && sh.label !== 'Photo' ? sh.label + ' — ' : '') + q.label);
  });
}
function dispRow(el, si) { return el.querySelector('.disp-row[data-s="' + si + '"]'); }
function dispAccept(el, si, pend, flagged) {
  if (!pend) return;
  el._shots[si] = { u: pend.u, score: pend.score, flagged: !!flagged };
  el._pending = null;
  var row = dispRow(el, si); if (!row) return;
  row.querySelector('.disp-shot').innerHTML = '<img class="js-zoom" data-title="Your photo" src="' + safeSrc(pend.u) + '">';
  var msg = row.querySelector('.disp-msg');
  msg.className = 'disp-msg ' + (flagged ? 'bad' : 'ok');
  msg.innerHTML = flagged ? 'Sent at ' + pend.score + '% — flagged for review' : ('✓ ' + (pend.score != null ? 'Good match — ' + pend.score + '%' : 'Photo saved'));
  var rr = row.querySelector('.disp-re'); if (rr) rr.remove();
  var b = row.querySelector('.disp-btn'); b.removeAttribute('data-ov'); b.className = 'btn btn-outline btn-sm disp-btn'; b.textContent = 'Retake';
  var host = el.closest('#dataFormHost') || el.parentNode; try { host.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { }
}
function dispTake(el, u) {
  var q = el._q, si = el._cur || 0, sh = dispShots(q)[si] || {}, row = dispRow(el, si);
  if (!row) return;
  var msg = row.querySelector('.disp-msg');
  row.querySelector('.disp-shot').innerHTML = '<img class="js-zoom" data-title="Your photo" src="' + safeSrc(u) + '">';
  if (!q.match) { dispAccept(el, si, { u: u, score: null }, false); return; }
  loader(true, 'Checking photo…');
  dispRefUrl(sh, function (ref) {
    runGate(u, ref ? [ref] : [], function (res) {
      loader(false);
      var b = row.querySelector('.disp-btn');
      if (res.pass) { dispAccept(el, si, { u: u, score: ref ? res.score : null }, false); return; }
      el._shots[si] = null;
      if (res.belowMatch) {
        el._fails[si] = (el._fails[si] || 0) + 1;
        msg.className = 'disp-msg bad';
        if (el._fails[si] < 4) { msg.innerHTML = '✗ ' + res.score + '% — doesn\'t match the sample yet (need ' + cfgThr() + '%). Retake (try ' + el._fails[si] + ' of 4)'; b.textContent = 'Retake'; b.removeAttribute('data-ov'); }
        else { el._pending = { u: u, score: res.score }; msg.innerHTML = 'Still ' + res.score + '% after ' + el._fails[si] + ' tries. Retake, or send this photo flagged for review.'; b.textContent = 'Send anyway (flagged)'; b.setAttribute('data-ov', '1'); b.className = 'btn btn-red btn-sm disp-btn'; dispAddRetake(row, si); }
        return;
      }
      msg.className = 'disp-msg bad'; msg.innerHTML = '✗ Retake needed: ' + (res.reasons || ['Retake']).map(esc).join(' · '); b.textContent = 'Retake'; b.removeAttribute('data-ov');
    });
  });
}
function dispAddRetake(row, si) {
  if (row.querySelector('.disp-re')) return;
  var r = document.createElement('button'); r.type = 'button'; r.className = 'btn btn-outline btn-sm disp-btn disp-re'; r.setAttribute('data-s', si); r.textContent = 'Retake'; r.style.marginLeft = '6px';
  row.appendChild(r);
}
function dispRead(host, k, q) {
  var el = host.querySelector('.q-disp[data-i="' + k + '"]'); var n = dispShots(q).length;
  var got = el ? (el._shots || []) : [], urls = [], match = [], labels = [], taken = 0;
  for (var i = 0; i < n; i++) if (got[i]) taken++;
  if (taken && taken < n) return { bad: 'take all ' + n + ' photos (' + taken + ' done)', urls: [], match: [], labels: [] };
  for (var j = 0; j < n; j++) if (got[j]) { urls.push(got[j].u); match.push({ score: got[j].score, flagged: !!got[j].flagged }); labels.push(dispShots(q)[j].label || ('Photo ' + (j + 1))); }
  return { urls: urls, match: match, labels: labels };
}
/* v42 — "Raise to HO when the answer is …" (q.hoWhen) + "ask for details" (q.hoDetail) */
function hoTriggered(q, val) {
  var w = (q && q.hoWhen) || [];
  if (!w.length) return isHoIssueAnswer(Object.assign({}, q, { hoWhen: null }), val);
  var v = String(val == null ? '' : val).trim();
  if (q.type === 'number') { if (v === '' || isNaN(Number(v))) return false; var n = Number(v); return w.some(function (c) { return c === '>0' ? n > 0 : (c === '=0' ? n === 0 : false); }); }
  if (q.type === 'multi') { var parts = v.split(',').map(function (x) { return x.trim().toLowerCase(); }); return w.some(function (c) { return parts.indexOf(String(c).toLowerCase()) > -1; }); }
  if (w.indexOf('*') > -1) return v !== '';
  return w.some(function (c) { return String(c).toLowerCase() === v.toLowerCase(); });
}
function hoDetailPaint(subj, host) {
  (subj.questions || []).forEach(function (q, k) {
    if (!q.hoDetail) return;
    var box = host.querySelector('.q-hodet-wrap[data-i="' + k + '"]'); if (!box) return;
    box.style.display = hoTriggered(q, readOpenAnswer(host, k, q)) ? 'block' : 'none';
  });
}
function renderOpenForm(subj, host) {
  (subj.questions || []).forEach(function (q, i) {
    var card = document.createElement('div'); card.className = 'ms-q'; card.setAttribute('data-qi', i);
    var qNo = i + 1;
    var deptChip = (q.deptOn && q.dept) ? '<span class="dept-chip">' + esc(q.dept) + '</span>' : '';
    var title = '<div class="ms-q-t"><span class="qn-chip">Q' + qNo + '</span><span class="qn-txt">' + esc(q.label) + (q.required ? '<span class="ms-req">*</span>' : '') + deptChip + '</span></div>';
    var body = '';
    if (q.type === 'text') body = '<input class="ms-in q-inp" data-i="' + i + '" placeholder="Your answer">';
    else if (q.type === 'para') body = '<textarea class="ms-in q-inp" data-i="' + i + '" placeholder="Your answer"></textarea>';
    else if (q.type === 'number') { var rng = (q.min != null && q.max != null) ? ' (' + q.min + '–' + q.max + ')' : (q.min != null ? ' (min ' + q.min + ')' : (q.max != null ? ' (max ' + q.max + ')' : '')); body = '<input class="ms-in q-inp" inputmode="decimal" data-i="' + i + '"' + (q.min != null ? ' data-min="' + q.min + '"' : '') + (q.max != null ? ' data-max="' + q.max + '"' : '') + ' placeholder="Enter a number' + rng + '"><div class="ms-rangeerr small" style="color:var(--red);display:none;margin-top:4px"></div>'; }
    else if (q.type === 'email') body = '<input class="ms-in q-inp" type="email" inputmode="email" data-i="' + i + '" placeholder="name@vishalretail.co.in">';
    else if (q.type === 'phone') body = '<input class="ms-in q-inp" type="tel" inputmode="tel" data-i="' + i + '" placeholder="Phone number">';
    else if (q.type === 'date') body = '<input class="ms-in q-inp" type="date" data-i="' + i + '">';
    else if (q.type === 'time') body = '<input class="ms-in q-inp" type="time" data-i="' + i + '">';
    else if (q.type === 'livepic') body = '<div class="q-pic" data-i="' + i + '" data-val=""></div><button type="button" class="btn btn-blue btn-sm q-picbtn" data-i="' + i + '">Open camera</button><div class="small text3" style="margin-top:4px">Live camera only — no gallery upload.</div>';
    else if (q.type === 'artlines') body = '<div class="art-hd"><span>Article code</span><span>Description</span><span>Qty</span><span></span></div><div class="q-art" data-i="' + i + '">' + artRowHtml() + '</div><button type="button" class="btn btn-outline btn-sm q-artadd" data-i="' + i + '">+ Add Another Article</button><div class="small text3 q-arttot" style="margin-top:4px"></div>';
    else if (q.type === 'pendlines') body = plBodyHtml(q, i);
    else if (q.type === 'fileproof') body = '<div class="q-proof" data-i="' + i + '" data-max="' + (Number(q.max) || 5) + '"></div><button type="button" class="btn btn-blue btn-sm q-proofbtn" data-i="' + i + '">Capture page 1</button><div class="small text3" style="margin-top:4px">Live camera only · up to ' + (Number(q.max) || 5) + ' pages · photograph each signed sheet</div>';
    else if (q.type === 'dispcheck') body = dispBodyHtml(q, i);
    else if (q.type === 'dropdown') body = '<select class="ms-sel q-inp" data-i="' + i + '"><option value="">— Select —</option>' + (q.options || []).map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>';
    else if (q.type === 'choice') body = (q.options || []).map(function (o) { return '<label class="ms-opt"><input type="radio" name="q' + i + '" class="q-inp" data-i="' + i + '" value="' + esc(o) + '"> ' + esc(o) + '</label>'; }).join('');
    else if (q.type === 'multi') body = (q.options || []).map(function (o) { return '<label class="ms-opt"><input type="checkbox" class="q-inp" data-i="' + i + '" value="' + esc(o) + '"> ' + esc(o) + '</label>'; }).join('');
    else if (q.type === 'rating') { body = '<div class="ms-stars" data-i="' + i + '"><input type="hidden" class="q-inp" data-i="' + i + '" value="">'; for (var s = 1; s <= 5; s++) body += '<span class="ms-star" data-v="' + s + '">★</span>'; body += '</div>'; }
    else if (q.type === 'physcount') body = '<div class="fd-box" style="margin:0"><div class="fd-g"><div><div class="fd-l">System</div><div class="fd-ro">' + esc(q.sys) + '</div></div><div><div class="fd-l">Physical</div><input class="fd-i q-inp" inputmode="numeric" data-i="' + i + '" data-sys="' + esc(q.sys) + '"></div></div><div class="fd-l" style="margin-top:7px" id="pcres' + i + '">Diff – · Diff% –</div></div>';
    // v31/v32 — As per HO record: show this store's uploaded HO record value inline.
    // Reads only from subj.refData already held in memory — no extra Firestore call, never blocks the form.
    var refBox = '';
    if (q.refOn && q.refField && subj.refData && subj.refData.byStore) {
      var refRec = subj.refData.byStore[(S.storeCode || '').toString().trim().toUpperCase()];
      var refVal = (refRec && refRec[q.refField] != null) ? refRec[q.refField] : '';
      if (refVal !== '') refBox = '<div class="small" style="margin:4px 0 8px;padding:6px 10px;background:var(--green-bg);border:1px solid var(--border);border-radius:8px"><b>As per HO record — ' + esc(q.refField) + ':</b> ' + esc(refVal) + '</div>';
    }
    var hoDet = q.hoDetail ? '<div class="q-hodet-wrap" data-i="' + i + '" style="display:none;margin-top:10px"><div class="small" style="font-weight:700;color:var(--amber);margin-bottom:4px">Please give details *</div><textarea class="ms-in q-hodet" data-i="' + i + '" placeholder="What is the problem? (goes to HO)"></textarea></div>' : '';
    card.innerHTML = title + refImgHtml(q, i) + refBox + body + hoDet; host.appendChild(card); paintRefImgs(card);
    if (q.type === 'dispcheck') dispWire(card, host, q, i);
    if (q.remarks) { var rc = document.createElement('div'); rc.className = 'ms-q'; rc.setAttribute('data-qi', i); rc.innerHTML = '<div class="ms-q-t small text2"><span class="qn-chip rem">Q' + qNo + '</span><span class="qn-txt">Remarks — ' + esc(q.label) + '</span></div><textarea class="ms-in q-rem" data-i="' + i + '" placeholder="Add remarks (optional)"></textarea>'; host.appendChild(rc); }
    if (q.type === 'livepic') { var pb = card.querySelector('.q-picbtn'); if (pb) pb.addEventListener('click', function () { openQCam(Number(this.getAttribute('data-i')), host, q.label); }); }
    if (q.type === 'artlines') artWire(card, host);
    if (q.type === 'pendlines') pendWire(card, host, q, i);
    if (q.type === 'fileproof') { var pfe = card.querySelector('.q-proof'); pfe._pages = []; proofPaint(pfe); pfe.addEventListener('click', function (e) { var pi = e.target.getAttribute && e.target.getAttribute('data-pi'); if (pi == null) return; this._pages.splice(Number(pi), 1); proofPaint(this); try { host.dispatchEvent(new Event('input')); } catch (e2) { } }); card.querySelector('.q-proofbtn').addEventListener('click', function () { var n = (pfe._pages || []).length; openQCam(Number(this.getAttribute('data-i')), host, 'Signed proof — page ' + (n + 1)); }); }
    if (q.type === 'number') { var ninp = card.querySelector('.q-inp'), nerr = card.querySelector('.ms-rangeerr'); if (ninp) ninp.addEventListener('input', function () { var mn = this.getAttribute('data-min'), mx = this.getAttribute('data-max'), v = this.value, num = Number(v); var bad = v !== '' && (isNaN(num) || (mn != null && num < Number(mn)) || (mx != null && num > Number(mx))); if (nerr) { nerr.style.display = bad ? 'block' : 'none'; nerr.textContent = bad ? ('Enter a number' + (mn != null && mx != null ? ' between ' + mn + ' and ' + mx : (mn != null ? ' ≥ ' + mn : ' ≤ ' + mx))) : ''; } this.style.borderColor = bad ? 'var(--red)' : ''; }); }
    if (q.type === 'physcount') { var inp = card.querySelector('.q-inp'); inp.addEventListener('input', function () { var sys = Number(this.getAttribute('data-sys')), phy = Number(this.value); var r = $('pcres' + i); if (this.value === '' || isNaN(phy)) { r.textContent = 'Diff – · Diff% –'; return; } var diff = sys - phy, shr = sys === 0 ? 0 : (diff / sys) * 100; r.textContent = 'Diff ' + diff + ' · Diff% ' + shr.toFixed(1) + '%'; }); }
    if (q.type === 'rating') { var wrap = card.querySelector('.ms-stars'), hid = wrap.querySelector('input'); var stars = wrap.querySelectorAll('.ms-star'); for (var t = 0; t < stars.length; t++) stars[t].addEventListener('click', function () { var v = Number(this.getAttribute('data-v')); hid.value = v; for (var u = 0; u < stars.length; u++) stars[u].classList.toggle('on', Number(stars[u].getAttribute('data-v')) <= v); applyBranchVisibility(subj, host); }); }
  });
  // v36 — tracker group checks (no-op for subjects without Qty Group)
  if (trkCfg(subj).any) { grpInsertBoxes(subj, host); host.addEventListener('input', function () { grpPaint(subj, host); }); grpPaint(subj, host); }
  // branch re-eval on any answer change
  host.addEventListener('change', function () { applyBranchVisibility(subj, host); hoDetailPaint(subj, host); });
  host.addEventListener('input', function () { applyBranchVisibility(subj, host); hoDetailPaint(subj, host); });
  applyBranchVisibility(subj, host); hoDetailPaint(subj, host);
}
/* v42 — ONE answer collector for store submit and AM re-edit (was two copies that drifted:
   the AM copy dropped "As per HO record" values). mode = 'store' | 'am'. */
function collectOpenAnswers(subj, host, mode, only) {   /* only = check just this question (step mode) */
  var ans = [], files = {}, qs = subj.questions || [], GC = grpCheckForSave(subj, host), orig = {}, isAM = mode === 'am';
  var origSub = (isAM && _amRec && _amRec.sub) || null;
  ((origSub && origSub.answers) || []).forEach(function (a, ai) { orig[a.qIdx != null ? a.qIdx : ai] = a; });
  var stCode = ((origSub ? origSub.storeCode : S.storeCode) || '').toString().trim().toUpperCase();
  var hasBranch = qs.some(function (q) { return q && q.branchOn; });
  var visIdx = hasBranch ? computeVisiblePath(qs, function (i, q) { return readOpenAnswer(host, i, q); }) : qs.map(function (_, i) { return i; });
  var visSet = {}; visIdx.forEach(function (i) { visSet[i] = 1; });
  for (var k = 0; k < qs.length; k++) {
    if (!visSet[k] || (only != null && k !== only)) continue;
    _errAt = k;
    var q = qs[k], oa = orig[k] || {}, entry = { label: q.label, type: q.type, required: !!q.required, qIdx: k }, val = '';
    if (q.deptOn) { entry.deptOn = true; entry.dept = q.dept || ''; }
    if (q.refOn && q.refField) { entry.refOn = true; entry.refField = q.refField; var rrec = (subj.refData && subj.refData.byStore && subj.refData.byStore[stCode]) || null; entry.refValue = (oa.refValue != null && oa.refValue !== '') ? oa.refValue : ((rrec && rrec[q.refField] != null) ? rrec[q.refField] : ''); }
    entry.flagHo = qFlagHo(q);
    if (q.type === 'choice') { var rsel = host.querySelector('input[name="q' + k + '"]:checked'); val = rsel ? rsel.value : ''; entry.value = val; }
    else if (q.type === 'multi') { var cks = host.querySelectorAll('input[type="checkbox"][data-i="' + k + '"]:checked'), vals = []; for (var m = 0; m < cks.length; m++) vals.push(cks[m].value); entry.values = vals; entry.value = vals.join(', '); val = vals.length ? 'x' : ''; }
    else if (q.type === 'rating') { var hin = host.querySelector('.ms-stars[data-i="' + k + '"] input'); val = hin ? hin.value : ''; entry.value = val; }
    else if (q.type === 'physcount') { var pin = host.querySelector('.q-inp[data-i="' + k + '"]'); val = pin ? pin.value : ''; var s2 = Number(q.sys), p2 = Number(val || 0); entry.value = val; entry.sys = s2; entry.diff = s2 - p2; entry.diffPct = s2 === 0 ? 0 : Number((((s2 - p2) / s2) * 100).toFixed(2)); entry.shrinkPct = entry.diffPct; }
    else if (q.type === 'livepic') { var ps = host.querySelector('.q-pic[data-i="' + k + '"]'); val = ps ? (ps.getAttribute('data-val') || '') : ''; entry.value = val ? 'photo' : ''; entry.photo = val; }
    else if (q.type === 'pendlines') { var pr = pendRead(host, k, q); if (pr.bad) return { err: q.label + ' — ' + pr.bad }; entry.value = pr.value; entry.lines = pr.lines; entry.total = pr.total; val = pr.value; }
    else if (q.type === 'artlines') { var ar = artRead(host, k); if (ar.bad) return { err: q.label + ' — ' + ar.bad }; entry.lines = ar.lines; entry.value = String(ar.total); val = entry.value; }
    else if (q.type === 'fileproof') {
      if (isAM) { entry.pages = oa.pages || 0; entry.value = oa.value || ''; val = entry.pages ? 'x' : ''; }
      else { var pgs = proofPages(host, k); entry.pages = pgs.length; entry.value = pgs.length ? pgs.length + ' page(s)' : ''; val = pgs.length ? 'x' : ''; if (pgs.length) files['q' + k] = pgs; }
    }
    else if (q.type === 'dispcheck') {
      if (isAM) { entry.photos = oa.photos || 0; entry.match = oa.match || []; entry.value = oa.value || ''; if (oa.ai) entry.ai = oa.ai; val = entry.photos ? 'x' : ''; }
      else {
        var dr = dispRead(host, k, q); if (dr.bad) return { err: q.label + ' — ' + dr.bad };
        entry.photos = dr.urls.length; entry.match = dr.match; entry.shotLabels = dr.labels; entry.value = dr.urls.length ? dr.urls.length + ' photo(s)' : ''; val = dr.urls.length ? 'x' : '';
        if (dr.urls.length) { files['q' + k] = dr.urls; if (dr.match.some(function (m) { return m && m.flagged; })) entry.flagged = true; }
      }
    }
    else { var gin = host.querySelector('.q-inp[data-i="' + k + '"]'); val = gin ? gin.value : ''; entry.value = val; }
    if (q.qtyGroup) entry.qtyGroup = String(q.qtyGroup).toUpperCase();
    if (trkKind(q)) entry.kind = trkKind(q);
    if (q.remarks) { var rem = host.querySelector('.q-rem[data-i="' + k + '"]'); entry.remark = rem ? (rem.value || '').trim() : ''; }
    if (q.hoDetail) { var hd = host.querySelector('.q-hodet[data-i="' + k + '"]'); var hOn = hd && hoTriggered(q, entry.value), hv = hOn ? (hd.value || '').trim() : ''; if (hv) entry.hoDetail = hv; else if (hOn) return { err: 'Please give details: ' + q.label }; }
    if (q.type === 'number' && val !== '' && val != null) { var nv = Number(val); if (isNaN(nv) || (q.min != null && nv < q.min) || (q.max != null && nv > q.max)) return { err: 'Out of allowed range: ' + q.label + (q.min != null && q.max != null ? ' (must be ' + q.min + '–' + q.max + ')' : (q.min != null ? ' (min ' + q.min + ')' : ' (max ' + q.max + ')')) }; }
    if ((q.required || (q.requiredIf === 'alt' && GC.altUsed)) && (val === '' || val == null)) return { err: 'Please answer (required): ' + q.label + (q.requiredIf === 'alt' ? ' (needed because an alternate article was used)' : '') };
    ans.push(entry);
  }
  _errAt = -1;
  if (GC.err && only == null) { var gcf = trkCfg(subj); gcf.order.some(function (g) { if (GC.chk[g] && GC.chk[g].diff) { _errAt = gcf.groups[g].last; return true; } }); return { err: GC.err }; }
  return { ans: ans, files: files, GC: GC };
}
function submitData() {
  var subj = S.currentSubject, st = requireMasterStore('Data submit'), payload, host = $('dataFormHost'), proofFiles = {};
  if (!st) return;
  if (subj.dataMode === 'sysphy') {
    var rows = (subj.hoData && subj.hoData[S.storeCode]) || [], labels = subj.descLabels || [], out = [], miss = false, phys = host.querySelectorAll('.phy');
    for (var i = 0; i < phys.length; i++) { var v = phys[i].value; if (v === '') { miss = true; break; } var r = rows[i], descArr = r.descs || (r.desc != null ? [r.desc] : []); var sys = Number(r.sys), phy = Number(v), diff = sys - phy, shr = sys === 0 ? 0 : (diff / sys) * 100; out.push({ desc: descArr.join(' · '), descs: descArr, sys: sys, phy: phy, diff: diff, diffPct: Number(shr.toFixed(2)), shrinkPct: Number(shr.toFixed(2)) }); }
    if (miss) { toast('Fill all physical counts'); return; } payload = { rows: out, descLabels: labels };
  } else {
    var CR = collectOpenAnswers(subj, host, 'store');
    if (CR.err) { toast(CR.err); stepGo(_errAt); if (ST) $('stepErr').textContent = CR.err; return; }
    proofFiles = CR.files; var GC = CR.GC, ans = CR.ans;
    payload = { answers: ans };
    if (GC.chk) { payload.grpChk = GC.chk; payload.altUsed = !!GC.altUsed; payload.qtyMismatch = Object.keys(GC.chk).some(function (g) { return GC.chk[g].diff !== 0; }); }
  }
  loader(true, 'Submitting…');
  var doc = { type: 'data', subjectId: subj.id, subjectName: subj.name, dataMode: subj.dataMode, storeCode: S.storeCode, storeName: S.storeName, smEmail: st.smEmail || '', amEmail: st.amEmail || '', zfmEmail: st.zfmEmail || '', amName: st.amName || '', zfmName: storeZfmDisplay(st, ''), zfmCode: storeZfmCode(st), designation: S.designation, empcode: S.empcode, empName: S.empName, selfie: S.selfie, gps: S.gps, ts: nowISO() };
  if (payload.rows) { doc.rows = payload.rows; doc.descLabels = payload.descLabels || []; } else doc.answers = payload.answers;
  if (payload.grpChk) { doc.grpChk = payload.grpChk; doc.altUsed = payload.altUsed; doc.qtyMismatch = payload.qtyMismatch; }
  if ((doc.answers || []).some(function (a) { return a.type === 'dispcheck' && a.flagged; })) doc.dispFlagged = true;   /* v42 */
  var sid = subDocId(subj.id), okDone = function () { loader(false); doneMsg('Data submitted successfully.'); };
  if (!Object.keys(proofFiles).length) {
    db.collection('submissions').doc(sid).set(doc).then(okDone).catch(function (e) { loader(false); toast(e.message); });
    return;
  }
  /* v36 — proof pages live in subfiles/{sid} so the submission doc stays light (lists never pull images) */
  var bt = db.batch();
  bt.set(db.collection('submissions').doc(sid), doc);
  bt.set(db.collection('subfiles').doc(sid), { subjectId: subj.id, storeCode: S.storeCode, ts: doc.ts, files: proofFiles });
  bt.commit().then(okDone).catch(function (e) {
    if (/permission|insufficient/i.test((e && e.message) || '')) {
      console.warn('[v36] subfiles write blocked by rules — storing proof inline', e.message);
      doc.proofInline = proofFiles;
      db.collection('submissions').doc(sid).set(doc).then(okDone).catch(function (e2) { loader(false); toast(e2.message); });
    } else { loader(false); toast(e.message); }
  });
}
function showStoreSubDetail(o) {
  $('ovDetailTitle').textContent = (o.subjectName || '') + ' · ' + (o.storeCode || '');
  var status = o.reviewStatus ? o.reviewStatus : (o.type === 'pic' ? 'pending' : 'submitted');
  var h = '<div class="small text2" style="margin-bottom:10px">' + esc((o.type || '').toUpperCase()) + ' · ' + esc(o.designation || '') + ' ' + esc(o.empName || '') + ' · ' + (o.ts ? new Date(o.ts).toLocaleString() : '') + ' · ' + esc(o.gps || '–') + ' · <b>' + status + '</b>' + (o.reviewRemark ? '<br><span style="color:var(--red)">Remark: ' + esc(o.reviewRemark) + '</span>' : '') + '</div>';
  if (o.selfie) h += '<div style="margin-bottom:12px"><div class="rem-lbl">Store selfie</div><img src="' + safeSrc(o.selfie) + '" style="width:110px;border-radius:8px"></div>';
  if (o.type === 'pic') {
    var pics = (o.pics && o.pics.length) ? o.pics : (o.pic ? [o.pic] : []);
    h += '<div class="rem-lbl">Photo(s) submitted — ' + pics.length + '</div>';
    h += pics.map(function (p, i) { return '<div style="margin-bottom:10px"><img src="' + safeSrc(p) + '" style="width:100%;border-radius:8px"><div class="small text3">Photo #' + (i + 1) + '</div></div>'; }).join('');
  } else if (o.rows) {
    var labels = o.descLabels || [];
    h += '<div class="rem-lbl">System vs Physical</div><div class="tbl-wrap"><table class="tbl"><thead><tr>' + labels.map(function (l) { return '<th>' + esc(l) + '</th>'; }).join('') + '<th>Sys</th><th>Phy</th><th>Diff</th><th>Diff %</th></tr></thead><tbody>';
    h += o.rows.map(function (r) { var ds = r.descs || (r.desc != null ? [r.desc] : []); return '<tr>' + ds.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '<td>' + esc(r.sys) + '</td><td>' + esc(r.phy) + '</td><td>' + esc(r.diff) + '</td><td>' + esc(r.diffPct != null ? r.diffPct : r.shrinkPct) + '%</td></tr>'; }).join('');
    h += '</tbody></table></div>';
  } else if (o.answers) {
    h += grpSummaryHtml(o);
    h += '<div class="rem-lbl">Your answers</div>';
    h += o.answers.map(function (a) {
      var val = a.value;
      if (a.type === 'physcount') val = 'Phy ' + a.value + ' · Diff ' + a.diff + ' · ' + (a.diffPct != null ? a.diffPct : a.shrinkPct) + '%';
      var vHtml = ansExtraHtml(a, o) || ((a.type === 'livepic' && a.photo) ? '<img src="' + safeSrc(a.photo) + '" style="width:100%;max-width:260px;border-radius:8px;margin-top:6px">' : esc(val || '—'));
      return '<div class="ms-q" style="margin-bottom:8px"><div class="ms-q-t">' + esc(a.label) + '</div>' + (a.refOn ? '<div class="small" style="color:var(--green);margin-bottom:4px">As per HO record (' + esc(a.refField || '') + '): ' + esc(a.refValue || '—') + '</div>' : '') + '<div>' + vHtml + '</div>' + (a.hoDetail ? '<div class="small" style="color:var(--bad);margin-top:4px"><b>Details for HO:</b> ' + esc(a.hoDetail) + '</div>' : '') + (a.remark ? '<div class="small" style="color:var(--blue);margin-top:4px">' + esc(a.remark) + '</div>' : '') + '</div>';
    }).join('');
  }
  $('ovDetailBody').innerHTML = h;
  $('ovDetail').classList.add('show');
}
