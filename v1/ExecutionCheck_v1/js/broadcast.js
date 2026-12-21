/* Execution Check v1.0 — Broadcast (admin): message / urgent / survey / reminder, with or without a picture */
'use strict';
var BC = { type: 'message', title: '', body: '', sub: '', to: 'all', zms: {}, ams: {}, list: '', roles: { store: 1, am: 1 }, img: '', pend: null }, BD = { stores: {}, subs: [] }, _alHist = [];
var BC_T = [['message', 'mega', 'Message'], ['urgent', 'alert', 'Urgent'], ['survey', 'clip', 'New survey'], ['reminder', 'clock', 'Reminder']];

function renderAlertsPage() {
  $('bcHost').innerHTML = '<div class="empty">Loading…</div>';
  Promise.all([new Promise(function (r) { loadStoreCache(r); }), db.collection('subjects').where('active', '==', true).get()]).then(function (x) {
    BD.stores = {}; Object.keys(x[0] || {}).filter(isStoreCode).forEach(function (c) { if (x[0][c].active !== false) BD.stores[c] = x[0][c]; });
    BD.subs = []; x[1].forEach(function (d) { var o = d.data(); o.id = d.id; BD.subs.push(o); }); paintBroadcast(); alLoadHist();
  }).catch(function (e) { $('bcHost').innerHTML = '<div class="empty"><div class="empty-t">' + esc(errText(e)) + '</div></div>'; });
}
function bcGroups() {
  var z = {}, a = {}; Object.keys(BD.stores).forEach(function (c) { var s = BD.stores[c], zk = storeZfmDisplay(s, '') || 'No ZM'; (z[zk] = z[zk] || []).push(c); if (s.amCode) { var k = String(s.amCode); a[k] = a[k] || { name: s.amName || k, st: [] }; a[k].st.push(c); } }); return { z: z, a: a };
}
function bcStores() {
  var all = Object.keys(BD.stores), g = bcGroups();
  if (BC.type === 'reminder') return BC.pend || [];
  var sj = BC.sub && BC.type === 'survey' ? BD.subs.filter(function (s) { return s.id === BC.sub; })[0] : null, inS = function (c) { return !sj || sj.scope !== 'select' || (sj.storeList || []).indexOf(c) > -1; };
  if (BC.to === 'zm') all = [].concat.apply([], Object.keys(g.z).filter(function (k) { return BC.zms[k]; }).map(function (k) { return g.z[k]; }));
  else if (BC.to === 'am') all = [].concat.apply([], Object.keys(g.a).filter(function (k) { return BC.ams[k]; }).map(function (k) { return g.a[k].st; }));
  else if (BC.to === 'list') all = uniq(BC.list.toUpperCase().split(/[\s,;]+/)).filter(function (c) { return BD.stores[c]; });
  return all.filter(inS);
}
function bcTarget() {
  var roles = BC.type === 'reminder' ? ['store'] : Object.keys(BC.roles).filter(function (r) { return BC.roles[r]; }), st = bcStores(), ams = uniq(st.map(function (c) { return String(BD.stores[c].amCode || ''); })), g = bcGroups();
  var whole = BC.type !== 'reminder' && BC.to === 'all' && !(BC.type === 'survey' && st.length < Object.keys(BD.stores).length);
  var lbl = BC.type === 'reminder' ? st.length + ' pending store(s)' : whole ? 'Everyone' : BC.to === 'zm' ? 'ZM ' + Object.keys(BC.zms).filter(function (k) { return BC.zms[k]; }).join(', ') : BC.to === 'am' ? 'AM ' + Object.keys(BC.ams).filter(function (k) { return BC.ams[k]; }).map(function (k) { return (g.a[k] || {}).name; }).join(', ') : st.length + ' store(s)';
  return whole ? { mode: 'all', roles: roles, label: lbl, count: st.length } : { mode: 'list', roles: roles, stores: st, ams: roles.indexOf('am') > -1 ? ams : [], label: lbl, count: st.length };
}
function bcReach() {
  var t = bcTarget(), st = bcStores(), n = [], r = t.roles; if (r.indexOf('store') > -1) n.push(st.length + ' store' + (st.length === 1 ? '' : 's')); if (r.indexOf('am') > -1) { var k = uniq(st.map(function (c) { return String(BD.stores[c].amCode || ''); })).length; n.push(k + (k === 1 ? ' AM' : ' AMs')); }
  if (r.indexOf('hosupport') > -1) n.push('HO teams'); if (r.indexOf('reviewer') > -1) n.push('reviewers'); return n.join(', ') || 'no one yet';
}
function bcOpt(attr, v, on, html) { return '<button type="button" class="opt' + (on ? ' on' : '') + '" aria-pressed="' + !!on + '" data-' + attr + '="' + esc(v) + '">' + html + '</button>'; }
function paintBroadcast() {
  var g = bcGroups(), rem = BC.type === 'reminder', needSub = rem || BC.type === 'survey';
  $('bcHost').innerHTML = '<div class="two"><div class="card"><div class="card-body">' +
    '<div class="fg"><div class="form-label">What are you sending?</div><div class="optg">' + BC_T.map(function (t) { return bcOpt('bct', t[0], BC.type === t[0], I(t[1]) + t[2]); }).join('') + '</div>' + (BC.type === 'urgent' ? '<p class="small text2" style="margin-top:8px">Fills the phone screen with sound until the person slides to confirm.</p>' : '') + '</div>' +
    '<div class="fg"><label class="form-label" for="bcSub">' + (needSub ? 'Which survey?' : 'Link a survey (optional)') + '</label><select class="form-control" id="bcSub"><option value="">' + (needSub ? 'Choose a survey' : 'None') + '</option>' + BD.subs.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === BC.sub ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' + (rem ? '<p class="small text2" style="margin-top:8px" id="bcPend">' + (BC.sub ? (BC.pend ? BC.pend.length + ' store(s) have not submitted' : 'Checking which stores are pending…') : 'Only the stores that have not submitted will get it.') + '</p>' : '') + '</div>' +
    '<div class="fg"><label class="form-label" for="bcTitle">Title</label><input class="form-control" id="bcTitle" maxlength="70" value="' + esc(BC.title) + '"></div><div class="fg"><label class="form-label" for="bcBody">Message</label><textarea class="form-control" id="bcBody" rows="3" maxlength="600">' + esc(BC.body) + '</textarea></div>' +
    '<div class="fg"><div class="form-label">Picture (optional)</div><div class="drop" id="bcDrop" tabindex="0" role="button">' + (BC.img ? '<img src="' + safeSrc(BC.img) + '" alt=""><div class="f1"><b>Picture added</b><div style="margin-top:6px"><button type="button" class="btn btn-outline btn-xs" id="bcImgX">Remove</button></div></div>' : '<span class="ico">' + I('image', 'l') + '</span><div class="f1"><b>Add a picture</b><div class="small text2">Click, drop a file, or paste with Ctrl+V</div></div>') + '</div><input type="file" id="bcFile" accept="image/*" style="display:none"></div>' +
    (rem ? '' : '<div class="fg"><div class="form-label">Send to</div><div class="optg">' + [['all', 'Everyone'], ['zm', 'By ZM'], ['am', 'By AM'], ['list', 'Store list']].map(function (t) { return bcOpt('bcto', t[0], BC.to === t[0], t[1]); }).join('') + '</div>' +
      (BC.to === 'zm' ? '<div class="chips" style="margin-top:10px">' + Object.keys(g.z).sort().map(function (k) { return '<button type="button" class="chip' + (BC.zms[k] ? ' on' : '') + '" data-bczm="' + esc(k) + '">' + esc(k) + ' (' + g.z[k].length + ')</button>'; }).join('') + '</div>' : '') +
      (BC.to === 'am' ? '<div class="chips" style="margin-top:10px;max-height:190px;overflow:auto">' + Object.keys(g.a).sort(function (x, y) { return g.a[x].name.localeCompare(g.a[y].name); }).map(function (k) { return '<button type="button" class="chip' + (BC.ams[k] ? ' on' : '') + '" data-bcam="' + esc(k) + '">' + esc(g.a[k].name) + ' (' + g.a[k].st.length + ')</button>'; }).join('') + '</div>' : '') +
      (BC.to === 'list' ? '<textarea class="form-control" id="bcList" rows="2" style="margin-top:10px" placeholder="HH01, HH02" aria-label="Store codes">' + esc(BC.list) + '</textarea>' : '') + '</div>' +
      '<div class="fg"><div class="form-label">Who should get it</div><div class="chips">' + [['store', 'Stores'], ['am', 'Area Managers'], ['hosupport', 'HO teams'], ['reviewer', 'Reviewers']].map(function (r) { return '<button type="button" class="chip' + (BC.roles[r[0]] ? ' on' : '') + '" data-bcrole="' + r[0] + '">' + (BC.roles[r[0]] ? I('check', 's') : '') + r[1] + '</button>'; }).join('') + '</div></div>') +
    '<div class="bcfoot"><div><div class="small text2">This goes to</div><div class="serif" id="bcReach"></div></div><button type="button" class="btn btn-blue btn-lg" id="bcSend">' + I('send') + 'Send now</button></div></div></div>' +
    '<div><div class="form-label">On the phone</div><div class="phone" id="bcPrev"></div></div></div>' +
    '<div class="card" style="margin-top:18px"><div class="card-head"><span class="card-title">Sent in the last 30 days</span><div class="card-actions"><button type="button" class="btn btn-outline btn-sm" id="btnAlXls">' + I('down', 's') + 'Excel</button></div></div><div class="card-body" id="alHist"><div class="small text2">Loading…</div></div></div>';
  bcLive();
  on('bcTitle', 'input', function () { BC.title = this.value; bcLive(); }); on('bcBody', 'input', function () { BC.body = this.value; bcLive(); }); on('bcList', 'input', function () { BC.list = this.value; bcLive(); });
  on('bcSub', 'change', function () { BC.sub = this.value; bcPickSub(); }); on('bcSend', 'click', bcSend); on('btnAlXls', 'click', alExportXls);
  var d = $('bcDrop'); d.onclick = function (e) { if (e.target.id === 'bcImgX') { BC.img = ''; paintBroadcast(); paintHist(); return; } $('bcFile').click(); }; d.onkeydown = function (e) { if (e.key === 'Enter' && e.target === d) $('bcFile').click(); };
  d.ondragover = function (e) { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = function () { d.classList.remove('over'); }; d.ondrop = function (e) { e.preventDefault(); d.classList.remove('over'); bcPic(e.dataTransfer.files[0]); };
  on('bcFile', 'change', function () { bcPic(this.files[0]); });
}
function bcLive() {
  $('bcReach').textContent = bcReach(); var a = { id: '', title: BC.title || 'Your title', body: BC.body || 'Your message shows here', imgData: BC.img, urgent: BC.type === 'urgent', kind: BC.type, at: nowISO(), by: 'Central Ops' };
  $('bcPrev').innerHTML = '<h4>Alerts</h4>' + alertCardHtml(a, true) + (BC.sub ? '<div class="btn btn-blue btn-sm">Open the survey</div>' : '');
}
function bcPic(f) { if (!f || !/^image\//.test(f.type)) { toast('Choose an image file (JPG or PNG)'); return; } blobToImg(f, function (im) { if (!im) { toast('That picture could not be read'); return; } BC.img = refImgCompress(im); paintBroadcast(); paintHist(); }); }
function bcPickSub() {
  var s = BD.subs.filter(function (x) { return x.id === BC.sub; })[0]; BC.pend = null;
  if (s && BC.type === 'survey' && !BC.title) { BC.title = 'New survey: ' + s.name; BC.body = BC.body || 'Open the app and complete it today.'; } if (s && BC.type === 'reminder') { BC.title = 'Reminder: ' + s.name; BC.body = BC.body || 'Your store has not submitted this yet. Please complete it now.'; }
  paintBroadcast(); paintHist(); if (!s || BC.type !== 'reminder') return;
  loadSubsLight(function (subs) { var got = {}; subs.forEach(function (o) { if (subState(o) !== 'redo') got[o.storeCode] = 1; }); BC.pend = Object.keys(BD.stores).filter(function (c) { return !got[c] && (s.scope !== 'select' || (s.storeList || []).indexOf(c) > -1); }); paintBroadcast(); paintHist(); }, true, s.id);
}
function bcSend() {
  var t = BC.title.trim(), tg = bcTarget(); if (!t) { toast('Add a title'); $('bcTitle').focus(); return; } if ((BC.type === 'survey' || BC.type === 'reminder') && !BC.sub) { toast('Choose the survey'); return; }
  if (!tg.roles.length) { toast('Choose who should get it'); return; } if (tg.mode === 'list' && !tg.stores.length) { toast(BC.type === 'reminder' ? 'No store is pending' : 'No store matches this choice'); return; }
  if (!confirm('Send "' + t + '" to ' + bcReach() + '?')) return;
  var go = function (img) { alSend({ title: t, body: BC.body.trim(), target: tg, urgent: BC.type === 'urgent', kind: BC.type, subjectId: BC.sub || '', img: img || '' }).then(function (ok) { if (!ok) return; BC.title = BC.body = BC.img = BC.sub = ''; BC.pend = null; BC.type = 'message'; paintBroadcast(); alLoadHist(); }); };
  if (!BC.img) { go(''); return; }
  loader(true, 'Uploading the picture…'); db.collection(REFIMG_COLL).add({ data: BC.img, label: 'Broadcast', subjectName: t, ts: nowISO(), by: S.empcode || '' }).then(function (r) { go(r.id); }).catch(function (e) { loader(false); toast('The picture did not upload: ' + errText(e)); });
}
/* shared sender (also used by the survey builder and the dashboard) */
function alSend(doc) {
  doc.by = 'Central Ops'; doc.byCode = S.empcode || ''; doc.byName = S.empName || ''; doc.at = nowISO(); doc.expiresAt = new Date(Date.now() + 3 * 86400000).toISOString(); loader(true, 'Sending…');
  return db.collection('alerts').add(doc).then(function () { loader(false); toast('Sent to ' + (doc.target.label || 'everyone')); return true; }).catch(function (e) { loader(false); toast('Not sent: ' + errText(e)); return false; });
}

/* ---------- history and read receipts ---------- */
function alLoadHist() {
  db.collection('alerts').where('at', '>=', new Date(Date.now() - 30 * 86400000).toISOString()).get().then(function (qs) {
    _alHist = []; qs.forEach(function (d) { var o = d.data(); o.id = d.id; _alHist.push(o); }); _alHist.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }); paintHist();
    _alHist.slice(0, 40).forEach(function (a) { db.collection('alertreads').where('alertId', '==', a.id).get().then(function (r) { a._rd = {}; r.forEach(function (d) { a._rd[d.data().who] = d.data().at; }); a._reads = Object.keys(a._rd).length; var el = document.querySelector('[data-rd="' + a.id + '"]'); if (el) el.innerHTML = readsHtml(a); }).catch(function () { }); });
  }).catch(function (e) { if ($('alHist')) $('alHist').textContent = errText(e); });
}
function histStores(a) { var t = a.target || {}; return (t.roles || ['store']).indexOf('store') < 0 ? [] : t.mode === 'all' ? Object.keys(BD.stores) : (t.stores || []); }
function unreadStores(a) { return histStores(a).filter(function (c) { return !(a._rd || {})[c]; }); }
function readsHtml(a) { if (!a._rd) return '…'; var st = histStores(a), n = st.filter(function (c) { return a._rd[c]; }).length; return st.length ? '<div style="min-width:120px"><b>' + n + '</b> of ' + st.length + ' stores<div class="pbar" style="height:6px;margin-top:5px"><i style="width:' + pct(n, st.length) + '%"></i></div></div>' : '<b>' + a._reads + '</b>'; }
function paintHist() {
  var b = $('alHist'); if (!b) return; if (!_alHist.length) { b.innerHTML = '<div class="small text2">Nothing sent yet.</div>'; return; }
  b.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sent</th><th>Title</th><th>To</th><th>Type</th><th>Read</th><th></th></tr></thead><tbody>' + _alHist.map(function (a) { return '<tr><td class="small">' + esc(fmtWhen(a.at)) + '</td><td><b>' + esc(a.title) + '</b>' + (a.img ? ' ' + I('image', 's') : '') + '<div class="small text2">' + esc((a.body || '').slice(0, 90)) + '</div></td><td class="small">' + esc((a.target || {}).label || 'Everyone') + '<div class="text2">' + esc(a.byName || a.by || '') + '</div></td><td>' + (a.urgent ? '<span class="badge badge-red">Urgent</span>' : '<span class="badge badge-gray">' + esc(a.kind || 'message') + '</span>') + '</td><td data-rd="' + esc(a.id) + '">' + readsHtml(a) + '</td><td>' + (histStores(a).length ? '<button type="button" class="btn btn-outline btn-xs" data-bcun="' + esc(a.id) + '">Not read yet</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
}
function bcUnread(id) {
  var a = _alHist.filter(function (x) { return x.id === id; })[0], u = unreadStores(a); if (!u.length) { toast('Every store has read it'); return; }
  var o = sheet('Not read yet: ' + u.length + ' store' + (u.length > 1 ? 's' : ''), '<p class="small text2" style="margin-bottom:10px">' + esc(a.title) + '</p><div class="chips" style="max-height:240px;overflow:auto;margin-bottom:16px">' + u.map(function (c) { return '<span class="chip">' + esc(c + ' ' + ((BD.stores[c] || {}).name || '')) + '</span>'; }).join('') + '</div><button type="button" class="btn btn-blue btn-lg btn-full" id="bcAgain">Send again to these stores</button>');
  $('bcAgain').onclick = function () { o.remove(); alSend({ title: a.title, body: a.body || '', target: { mode: 'list', roles: ['store'], stores: u, ams: [], label: u.length + ' store(s) that had not read it' }, urgent: !!a.urgent, kind: a.kind || 'message', subjectId: a.subjectId || '', img: a.img || '' }).then(function (ok) { if (ok) alLoadHist(); }); };
}
function alExportXls() {
  if (!_alHist.length) { toast('Nothing to export'); return; }
  xlsDownload([['Sent at', 'Title', 'Message', 'To', 'Type', 'Stores targeted', 'Stores read', 'Stores not read', 'Total reads', 'Sent by']].concat(_alHist.map(function (a) { var st = histStores(a), u = unreadStores(a); return [fmtWhen(a.at), a.title, a.body || '', (a.target || {}).label || '', a.urgent ? 'urgent' : a.kind || 'message', st.length, a._rd ? st.length - u.length : '', a._rd ? u.join(', ').slice(0, 30000) : '', a._reads != null ? a._reads : '', a.byName || a.by || '']; })), 'Broadcasts', 'Broadcasts_' + toDateStr(new Date()) + '.xlsx');
}
function wireBroadcast() {
  document.addEventListener('click', function (e) {
    var b, t = e.target, again = function () { paintBroadcast(); paintHist(); }; if (!t.closest || S.role !== 'admin') return;
    if ((b = t.closest('[data-bct]'))) { BC.type = b.getAttribute('data-bct'); BC.pend = null; if (BC.sub) bcPickSub(); else again(); }
    else if ((b = t.closest('[data-bcto]'))) { BC.to = b.getAttribute('data-bcto'); again(); }
    else if ((b = t.closest('[data-bczm]'))) { var z = b.getAttribute('data-bczm'); BC.zms[z] = !BC.zms[z]; again(); }
    else if ((b = t.closest('[data-bcam]'))) { var k = b.getAttribute('data-bcam'); BC.ams[k] = !BC.ams[k]; b.classList.toggle('on', BC.ams[k]); bcLive(); }
    else if ((b = t.closest('[data-bcrole]'))) { var r = b.getAttribute('data-bcrole'); BC.roles[r] = !BC.roles[r]; again(); }
    else if ((b = t.closest('[data-bcun]'))) bcUnread(b.getAttribute('data-bcun'));
  });
  document.addEventListener('paste', function (e) { var pg = $('pg-alerts'); if (S.role !== 'admin' || !pg || pg.style.display === 'none') return; var it = (e.clipboardData || {}).items || []; for (var i = 0; i < it.length; i++) if (/^image/.test(it[i].type)) { e.preventDefault(); bcPic(it[i].getAsFile()); return; } });
}
