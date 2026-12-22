/* Execution Check v1.0 — Area Manager home, survey list, message to own stores */
'use strict';
var AH = { subjects: [], fin: {}, sel: null, rows: [], f: 'all', msg: { who: 'all', pick: {} } };
var AM_ST = { none: ['Not in', 'badge-gray'], pending: ['To validate', 'badge-amber'], ok: ['Validated', 'badge-green'], edit: ['Validated, edited', 'badge-green'], redo: ['Re-do', 'badge-red'], sub: ['Submitted · no AM check', 'badge-blue'] };

function amFinals(cb) { db.collection('amvalidations').where('amCode', '==', S.empcode).get().then(function (qs) { var f = {}; qs.forEach(function (d) { f[d.data().subjectId] = 1; }); cb(f); }).catch(function () { cb({}); }); }
function renderAMHome() {
  var host = $('amHome'); if (!AH.subjects.length) host.innerHTML = '<div class="empty">Loading your area…</div>';
  amEnsureStores(function () { amActiveSubjects(null, function (a) { amFinals(function (f) { AH.fin = f; AH.subjects = a; if (!a.some(function (s) { return s.id === AH.sel; })) AH.sel = a.length ? (a.filter(function (s) { return !f[s.id]; })[0] || a[0]).id : null; amHomeLoad(); }); }); });
}
function amSel() { return AH.subjects.filter(function (s) { return s.id === AH.sel; })[0]; }
function amHomeLoad(force) {
  var s = amSel(); if (!s) { AH.rows = []; paintAMHome(); return; }
  loadSubsLight(function (subs) { var m = {}; subs.forEach(function (o) { m[o.storeCode] = o; }); AH.rows = amScopedStores(s).map(function (st) { return { store: st, sub: m[st.code] || null, st: (!amValOn(s) && m[st.code]) ? 'sub' : amStateOf(m[st.code]) }; }); paintAMHome(); }, force !== false, s.id);
}
function paintAMHome() {
  var s = amSel(), host = $('amHome'), R = AH.rows, c = { none: 0, pending: 0, ok: 0, edit: 0, redo: 0, sub: 0 }; R.forEach(function (r) { c[r.st]++; });
  var head = '<div><div class="eyebrow">' + greet() + ', ' + esc(String(S.empName || '').split(' ')[0]) + '</div><h1 class="pg-h">My area, ' + (S.amStores || []).length + ' stores</h1></div>';
  if (!s) { host.innerHTML = head + installCard() + '<div class="empty"><div class="empty-t">' + ((S.amStores || []).length ? 'No survey needs your check right now' : 'No store is mapped to your emp code yet. Ask Central Ops to add it in the store list.') + '</div></div>'; return; }
  var val = c.ok + c.edit, inn = R.length - c.none, f = AH.f, list = R.filter(function (r) { return f === 'all' || (f === 'ok' ? /ok|edit/.test(r.st) : r.st === f); });
  var ord = { pending: 0, redo: 1, none: 2, sub: 2.5, edit: 3, ok: 4 }; list.sort(function (a, b) { return ord[a.st] - ord[b.st] || a.store.code.localeCompare(b.store.code); });
  host.innerHTML = head + '<div class="chips">' + AH.subjects.map(function (x) { return '<button type="button" class="chip' + (x.id === s.id ? ' on' : '') + '" data-amsub="' + esc(x.id) + '">' + (AH.fin[x.id] ? I('check', 's') : '') + esc(x.name) + '</button>'; }).join('') + '</div>' +
    '<div class="homeg"><div class="col"><div class="hero rise">' + ringHtml(pct(val, R.length), 'validated') + '<div class="f1"><h2>' + esc(s.name) + '</h2><p>' + inn + ' of ' + R.length + ' stores have submitted' + (s.dueAt ? ' · ' + esc(dueText(s)) : '') + '</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" class="btn btn-blue btn-sm" data-amopen="">' + (c.pending ? 'Check ' + c.pending + ' store' + (c.pending > 1 ? 's' : '') : AH.fin[s.id] ? 'Open the list' : 'Open and finish') + '</button>' + (c.none ? '<button type="button" class="btn btn-outline btn-sm" data-amremind="1">' + I('bell', 's') + 'Remind ' + c.none + ' not in</button>' : '') + '</div></div></div>' +
    '<div class="chips">' + [['all', 'All', R.length], ['pending', 'To validate', c.pending], ['redo', 'Re-do', c.redo], ['none', 'Not in', c.none], ['ok', 'Validated', val]].map(function (x) { return '<button type="button" class="chip' + (f === x[0] ? ' on' : '') + '" data-amf="' + x[0] + '">' + x[1] + ' ' + x[2] + '</button>'; }).join('') + '</div>' +
    (list.length ? list.map(function (r, i) { var b = AM_ST[r.st]; return '<button type="button" class="task rise' + (r.sub ? '' : ' off') + '" style="--i:' + Math.min(i, 8) + '" data-amopen="' + esc(r.store.code) + '"><span class="f1"><b>' + esc(r.store.code + ' ' + (r.store.name || '')) + '</b><small>' + (r.sub ? esc((r.sub.designation || '') + ' ' + (r.sub.empName || '') + ' · ' + fmtWhen(r.sub.ts)) : 'Has not submitted') + '</small></span><span class="badge ' + b[1] + '">' + b[0] + '</span></button>'; }).join('') : '<div class="empty"><div class="empty-t">No store here</div></div>') + '</div>' +
    '<div class="col">' + installCard() + '<div class="card" id="amSumCard"><div class="card-head"><span class="card-title">Summary</span><div class="card-actions"><button type="button" class="btn btn-outline btn-xs" data-amxls="1">' + I('down', 's') + 'Excel</button></div></div><div class="card-body"><div class="quad" style="grid-template-columns:1fr 1fr;gap:14px"><div><b data-count="' + c.none + '"></b><span>Not in</span></div><div><b data-count="' + c.pending + '"></b><span>To validate</span></div><div><b data-count="' + c.redo + '"></b><span>Re-do</span></div><div><b data-count="' + val + '"></b><span>Validated</span></div></div></div></div>' +
    '<button type="button" class="task" data-tab="scrAMMsg"><span class="ico">' + I('send', 'l') + '</span><span class="f1"><b>Message my stores</b><small>Rings on the stores’ phones</small></span></button>' + latestAlertCard() + '</div></div>';
  countUp(host);
}
function amSurveyList() { loader(true, 'Loading surveys…'); amEnsureStores(function () { amActiveSubjects(null, function (a) { amFinals(function (f) { if (!a.length) { loader(false); $('amSubjHdr').textContent = 'Surveys'; $('amSubjectList').innerHTML = '<div class="empty"><div class="empty-t">No survey is open for your stores right now</div></div>'; showScreen('scrAMSubject'); return; } amSurveyStats(a, function (stats) { loader(false); amPaintSubjects('all', a, f, stats); }); }); }); }); }
function amRemind() {
  var s = amSel(), p = AH.rows.filter(function (r) { return r.st === 'none'; }).map(function (r) { return r.store.code; }); if (!p.length || !confirm('Remind ' + p.length + ' store(s) about "' + s.name + '"?')) return;
  amSendAlert({ title: 'Reminder: ' + s.name, body: 'Your store has not submitted this yet. Please complete it now.', kind: 'reminder', subjectId: s.id, urgent: false }, p);
}
function amSendAlert(doc, stores) {
  doc.fromAm = S.empcode; doc.by = S.empName + (S.role === 'zfm' ? ', ZFM' : ', Area Manager'); doc.byCode = S.empcode; doc.at = nowISO(); doc.expiresAt = new Date(Date.now() + 3 * 86400000).toISOString();
  doc.target = { mode: 'list', roles: ['store'], ams: [], zfms: [], stores: stores, label: stores.length + ' of my stores' }; loader(true, 'Sending…');
  return db.collection('alerts').add(doc).then(function () { loader(false); toast('Sent to ' + stores.length + ' store(s)'); return true; }).catch(function (e) { loader(false); toast(errText(e)); return false; });
}
function amXls() {
  var s = amSel(); if (!s) return;
  xlsDownload([['Survey', 'Store', 'Name', 'Status', 'Submitted by', 'Emp code', 'Submitted at', 'Remark']].concat(AH.rows.map(function (r) { var o = r.sub || {}; return [s.name, r.store.code, r.store.name || '', AM_ST[r.st][0], o.empName || '', o.empcode || '', o.ts ? fmtWhen(o.ts) : '', o.amRemark || o.reviewRemark || '']; })), 'My stores', 'My_stores_' + String(s.name).replace(/[^\w]+/g, '_').slice(0, 30) + '_' + toDateStr(new Date()) + '.xlsx');
}

/* ---------- message ---------- */
function openAMMessage() { showScreen('scrAMMsg'); amEnsureStores(function () { if (!AH.subjects.length) amActiveSubjects(null, function (a) { AH.subjects = a; paintAMMessage(); }); else paintAMMessage(); }); }
function paintAMMessage() {
  var M = AH.msg, st = S.amStores || [], keep = { t: $('amMT') ? $('amMT').value : '', b: $('amMB') ? $('amMB').value : '', s: $('amMS') ? $('amMS').value : '' };
  $('amMsgHost').innerHTML = '<h1 class="pg-h">Message my stores</h1><div class="card"><div class="card-body"><div class="form-group"><label class="form-label" for="amMT">Title</label><input class="form-control" id="amMT" maxlength="70"></div><div class="form-group"><label class="form-label" for="amMB">Message</label><textarea class="form-control" id="amMB" rows="3" maxlength="400"></textarea></div>' +
    '<div class="form-group"><label class="form-label" for="amMS">Link a survey (optional)</label><select class="form-control" id="amMS"><option value="">None</option>' + AH.subjects.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></div>' +
    '<div class="form-label">Send to</div><div class="chips" style="margin-bottom:12px">' + [['all', 'All my stores (' + st.length + ')'], ['pick', 'Choose stores']].map(function (x) { return '<button type="button" class="chip' + (M.who === x[0] ? ' on' : '') + '" data-amwho="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    (M.who === 'pick' ? '<div class="chips" style="margin-bottom:12px">' + st.map(function (x) { return '<button type="button" class="chip' + (M.pick[x.code] ? ' on' : '') + '" data-ampick="' + esc(x.code) + '">' + esc(x.code + ' ' + (x.name || '')) + '</button>'; }).join('') + '</div>' : '') +
    '<label class="flex center gap" style="margin-bottom:16px"><span class="tgl"><input type="checkbox" id="amMU"><span class="tgl-sl"></span></span><span class="small"><b>Urgent</b>: full screen with sound until the store taps</span></label><button type="button" class="btn btn-blue btn-lg btn-full" id="amMGo">' + I('send') + 'Send</button></div></div>';
  $('amMT').value = keep.t; $('amMB').value = keep.b; $('amMS').value = keep.s;
  $('amMGo').onclick = function () {
    var t = $('amMT').value.trim(), to = M.who === 'all' ? amStoreCodes() : amStoreCodes().filter(function (c) { return M.pick[c]; }); if (!t) { toast('Add a title'); $('amMT').focus(); return; } if (!to.length) { toast('Choose at least one store'); return; }
    if (!confirm('Send "' + t + '" to ' + to.length + ' store(s)?')) return;
    amSendAlert({ title: t, body: $('amMB').value.trim(), kind: 'message', subjectId: $('amMS').value || '', urgent: $('amMU').checked }, to).then(function (ok) { if (ok) { $('amMT').value = ''; $('amMB').value = ''; M.pick = {}; M.who = 'all'; paintAMMessage(); } });
  };
}
document.addEventListener('click', function (e) {
  var b, t = e.target; if (!t.closest || !isMgr()) return;
  if ((b = t.closest('[data-amsub]'))) { AH.sel = b.getAttribute('data-amsub'); AH.f = 'all'; amHomeLoad(); }
  else if ((b = t.closest('[data-amf]'))) { AH.f = b.getAttribute('data-amf'); paintAMHome(); }
  else if ((b = t.closest('[data-amopen]'))) { var c = b.getAttribute('data-amopen'), r = AH.rows.filter(function (x) { return x.store.code === c; })[0]; if (c && (!r || !r.sub)) { toast(c + ' has not submitted yet'); return; } openAMSubject(amSel(), c); }
  else if (t.closest('[data-amremind]')) amRemind(); else if (t.closest('[data-amxls]')) amXls();
  else if ((b = t.closest('[data-amwho]'))) { AH.msg.who = b.getAttribute('data-amwho'); paintAMMessage(); }
  else if ((b = t.closest('[data-ampick]'))) { var k = b.getAttribute('data-ampick'); AH.msg.pick[k] = !AH.msg.pick[k]; b.classList.toggle('on', AH.msg.pick[k]); }
});
function doneMsgAM(m) { $('successText').textContent = m; $('doneRows').innerHTML = ''; showScreen('scrDone'); confetti(); }
