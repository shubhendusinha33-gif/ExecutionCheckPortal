/* Execution Check v1.0 — store home, history, one-question-at-a-time forms, finished page */
'use strict';
var _home = { subjects: [], subs: {}, at: 0 }, ST = null, _dirty = false, _errAt = -1, _histF = 'all';

/* ---------- status of one survey for this store ---------- */
function subState(o) {
  if (!o) return 'todo';
  if (o.reviewStatus === 'rejected' || o.amStatus === 'redo') return 'redo';
  if (o.reviewStatus === 'approved' || o.amStatus === 'validated') return 'ok';
  return 'sent';
}
function stateBadge(st, o) {
  if (st === 'redo') return '<span class="badge badge-red">Re-do</span>'; if (st === 'ok') return '<span class="badge badge-green">' + (o && o.reviewStatus === 'approved' ? 'Approved' : 'Validated') + '</span>';
  if (st === 'sent') return '<span class="badge badge-blue">Submitted</span>'; return '<span class="badge badge-amber">To do</span>';
}
function dueText(s) {
  if (!s.dueAt) return ''; var d = new Date(s.dueAt), left = d - Date.now(), h = Math.floor(left / 3600000);
  if (left < 0) return 'Overdue since ' + fmtWhen(s.dueAt); if (h < 1) return 'Due in ' + Math.max(1, Math.round(left / 60000)) + ' min'; if (h < 12) return 'Due in ' + h + ' h'; return 'Due ' + fmtWhen(s.dueAt);
}
function surveyKind(s) {
  if (s.type === 'pic') return { ic: 'cam', t: subjViews(s).length + ' photo' + (subjViews(s).length > 1 ? 's' : '') }; if (s.dataMode === 'sysphy') return { ic: 'box', t: 'Stock count' };
  var n = (s.questions || []).length; return { ic: 'clip', t: n + ' question' + (n === 1 ? '' : 's') };
}
function loadHome(cb) {
  Promise.all([db.collection('subjects').where('active', '==', true).get(), db.collection('submissions').where('storeCode', '==', S.storeCode).get()]).then(function (r) {
    var a = [], m = {}; r[0].forEach(function (d) { var o = d.data(); o.id = d.id; if (inScope(o)) a.push(o); });
    r[1].forEach(function (d) { var o = d.data(); o._id = d.id; if (o.subjectId) m[o.subjectId] = o; });
    a.sort(function (x, y) { return String(x.dueAt || '9').localeCompare(String(y.dueAt || '9')) || String(x.name).localeCompare(String(y.name)); });
    _home = { subjects: a, subs: m, at: Date.now() }; cb();
  }).catch(function (e) { toast(errText(e)); cb(e); });
}
function renderStoreHome() {
  var host = $('storeHome'); if (!host) return; if (!_home.at) host.innerHTML = '<div class="empty">Loading your surveys…</div>';
  loadHome(function (err) { if (err && !_home.at) { host.innerHTML = '<div class="empty"><div class="empty-t">Your surveys could not load. Check the internet, then try again.</div><button type="button" class="btn btn-blue" style="margin-top:14px" data-tab="scrStore">Try again</button></div>'; return; } paintStoreHome(); });
}
function paintStoreHome() {
  var live = _home.subjects.filter(startReached), later = _home.subjects.filter(function (s) { return !startReached(s); });
  var st = function (s) { return subState(_home.subs[s.id]); }, todo = live.filter(function (s) { return /todo|redo/.test(st(s)); }), done = live.length - todo.length, p = live.length ? pct(done, live.length) : 100;
  todo.sort(function (a, b) { return (st(b) === 'redo') - (st(a) === 'redo'); });
  var card = function (s, i) {
    var k = surveyKind(s), x = st(s), o = _home.subs[s.id], why = x === 'redo' ? (o.reviewRemark || o.amRemark || '') : '';
    return '<button type="button" class="task rise ' + (x === 'sent' || x === 'ok' ? 'tk-sub' : 'tk-new') + '" style="--i:' + i + '" data-open="' + esc(s.id) + '"><span class="ico">' + I(k.ic, 'l') + '</span><span class="f1"><b>' + esc(s.name) + '</b><small>' + esc([k.t, x === 'todo' || x === 'redo' ? dueText(s) : 'Sent ' + fmtWhen(o.ts)].filter(Boolean).join(' · ')) + '</small>' + (why ? '<small style="color:var(--bad);font-weight:700">Reason: ' + esc(why) + '</small>' : '') + '</span>' + stateBadge(x, o) + '</button>';
  };
  var head = !live.length ? 'No survey is open right now' : todo.length ? todo.length + ' survey' + (todo.length > 1 ? 's' : '') + ' to finish' : 'All surveys are done';
  var recent = Object.keys(_home.subs).map(function (k) { return _home.subs[k]; }).sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); }).slice(0, 4);
  $('storeHome').innerHTML = '<div><div class="eyebrow">' + greet() + ', ' + esc(String(S.empName || '').split(' ')[0]) + '</div><h1 class="pg-h">' + esc(S.storeCode + ' ' + (S.storeName || '')) + '</h1></div>' +
    '<div class="homeg"><div class="col"><div class="hero rise">' + ringHtml(p, live.length ? done + ' of ' + live.length : 'done') + '<div class="f1"><h2>' + head + '</h2><p>' + (todo.length ? 'Finish these before you leave the floor.' : 'New surveys show here and ring as an alert.') + '</p>' + (todo.length ? '<button type="button" class="btn btn-blue" style="margin-top:12px" data-open="' + esc(todo[0].id) + '">Start ' + esc(todo[0].name.length > 26 ? 'the first one' : todo[0].name) + '</button>' : '') + '</div></div>' +
    (todo.length ? '<div class="eyebrow" style="margin-top:4px">To do</div>' + todo.map(card).join('') : '') +
    (later.length ? '<div class="eyebrow" style="margin-top:4px">Opens later</div>' + later.map(function (s) { return '<div class="task off"><span class="ico">' + I('clock', 'l') + '</span><span class="f1"><b>' + esc(s.name) + '</b><small>Opens ' + esc(fmtWhen(s.startAt)) + '</small></span></div>'; }).join('') : '') +
    (done ? '<div class="eyebrow" style="margin-top:4px">Done</div>' + live.filter(function (s) { return /ok|sent/.test(st(s)); }).map(card).join('') : '') + '</div>' +
    '<div class="col">' + installCard() + latestAlertCard() + '<div class="card"><div class="card-head"><span class="card-title">Recent submissions</span><button type="button" class="btn btn-outline btn-xs" data-tab="scrStoreLog">See all</button></div><div class="card-body">' +
    (recent.length ? recent.map(function (o) { return '<div class="feedr"><b style="flex:1;overflow:hidden;text-overflow:ellipsis">' + esc(o.subjectName) + '</b>' + stateBadge(subState(o), o) + '<span>' + esc(fmtWhen(o.ts)) + '</span></div>'; }).join('') : '<div class="small text2">Nothing sent yet. Your first survey will show here.</div>') + '</div></div></div></div>';
  countUp($('storeHome'));
}
function latestAlertCard() { var a = _alRows[0]; return a ? '<div id="homeAlert">' + alertCardHtml(a, !alSeen()[a.id]) + '</div>' : ''; }
function openSurveyById(id) {
  var go = function () {
    var s = _home.subjects.filter(function (x) { return x.id === id; })[0]; if (!s) { toast('This survey is closed or not for your store.'); return; }
    if (!startReached(s)) { toast('This survey opens ' + fmtWhen(s.startAt)); return; }
    var o = _home.subs[id]; if (/ok|sent/.test(subState(o)) && o) { showStoreSubDetail(o); return; }
    if (s.type === 'pic') openPicSubject(s); else openDataSubject(s);
  };
  if (_home.at) go(); else loadHome(go);
}

/* ---------- history ---------- */
function openStoreLog() { if (_scr !== 'scrStoreLog') showScreen('scrStoreLog'); if (!_home.at) $('storeLogList').innerHTML = '<div class="empty">Loading…</div>'; loadHome(paintHistory); }
function paintHistory() {
  var wk = Date.now() - 7 * 86400000, all = Object.keys(_home.subs).map(function (k) { return _home.subs[k]; }).sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); });
  var f = { all: all, week: all.filter(function (o) { return new Date(o.ts) > wk; }), redo: all.filter(function (o) { return subState(o) === 'redo'; }) }, rows = f[_histF];
  $('storeLogList').innerHTML = '<div class="chips">' + [['all', 'All'], ['week', 'Last 7 days'], ['redo', 'Re-do']].map(function (x) { return '<button type="button" class="chip' + (_histF === x[0] ? ' on' : '') + '" data-hist="' + x[0] + '">' + x[1] + ' ' + f[x[0]].length + '</button>'; }).join('') + '</div>' +
    (rows.length ? rows.map(function (o, i) { var x = subState(o); return '<button type="button" class="task rise" style="--i:' + Math.min(i, 8) + '" data-log="' + esc(o._id) + '"><span class="ico">' + I(o.type === 'pic' ? 'cam' : o.rows ? 'box' : 'clip', 'l') + '</span><span class="f1"><b>' + esc(o.subjectName) + '</b><small>' + esc((o.designation || '') + ' ' + (o.empName || '') + ' · ' + fmtWhen(o.ts)) + '</small>' + (x === 'redo' ? '<small style="color:var(--bad);font-weight:700">Reason: ' + esc(o.reviewRemark || o.amRemark || 'Please do it again') + '</small>' : '') + '</span>' + stateBadge(x, o) + '</button>'; }).join('') : '<div class="empty"><div class="empty-t">' + (_histF === 'redo' ? 'Nothing was sent back' : 'No submissions yet') + '</div></div>');
}

/* ---------- one question at a time ----------
   The engine still renders every question; this layer only hides all but one,
   so every question type, check and export works exactly as before. */
function formDirty() { return (_scr === 'scrDataForm' && _dirty) || (_scr === 'scrPicCap' && (S.viewShots || []).some(Boolean)); }
function leaveOk() { if (!formDirty()) { if (_scr === 'scrPicCap') stopCam(); return true; } if (!confirm('Leave this survey? What you filled will be lost.')) return false; _dirty = false; S.viewShots = []; stopCam(); return true; }
function freshHost() { var h = $('dataFormHost'), n = h.cloneNode(false); h.parentNode.replaceChild(n, h); return n; }
function stepStart(subj, host) {
  _dirty = false; ST = null; host.addEventListener('input', function () { _dirty = true; }); host.addEventListener('change', function () { _dirty = true; });
  slideOver('btnSubmitData', 'Slide to submit');
  var wrap = $('btnSubmitData').parentNode, nav = $('stepNav'); if (!nav) { nav = document.createElement('div'); nav.id = 'stepNav'; nav.className = 'stepnav'; wrap.parentNode.insertBefore(nav, wrap); }
  nav.innerHTML = '<button type="button" class="btn btn-outline" id="stBack">Back</button><button type="button" class="btn btn-blue" id="stNext">Next</button>';
  var qs = subj.questions || [];
  if (subj.dataMode === 'sysphy' || !qs.length) { nav.style.display = 'none'; wrap.style.display = 'block'; host.classList.remove('stepping'); $('btnSubmitData').style.display = subj.dataMode === 'sysphy' && !host.querySelector('.phy') ? 'none' : ''; return; }
  $('btnSubmitData').style.display = '';
  ST = { subj: subj, host: host, qs: qs, cur: 0, review: false, ret: false, last: {} }; trkCfg(subj).order.forEach(function (k) { ST.last[k] = trkCfg(subj).groups[k].last; });
  host.classList.add('stepping'); host.insertAdjacentHTML('afterbegin', '<div class="stepbar" id="stepBar"></div>'); host.insertAdjacentHTML('beforeend', '<div class="lg-err" id="stepErr" role="alert"></div><div class="card st-off" id="stepReview"></div>');
  qa('.ms-q[data-qi]', host).forEach(function (c) { var q = qs[Number(c.getAttribute('data-qi'))], o = (q && q.options) || []; if (q && q.type === 'choice' && o.length === 2 && o.every(function (x) { return String(x).length < 13; }) && c.querySelector('.ms-opt')) c.classList.add('yn'); });
  $('stBack').onclick = function () { stepMove(-1); }; $('stNext').onclick = function () { stepMove(1); };
  /* a tap on a plain single answer moves on by itself; keyboard users press Next */
  var tap = 0; host.addEventListener('pointerup', function () { tap = Date.now(); });
  host.addEventListener('change', function (e) {
    var q = ST && qs[ST.cur]; if (!q || ST.review || e.target.type !== 'radio' || Date.now() - tap > 700 || q.type !== 'choice' || q.remarks || q.hoDetail && hoTriggered(q, e.target.value)) return;
    var at = ST.cur; setTimeout(function () { if (ST && ST.cur === at && !ST.review && _scr === 'scrDataForm') stepMove(1); }, 280);
  });
  stepPaint();
}
function stepPath() { return computeVisiblePath(ST.qs, function (i, q) { return readOpenAnswer(ST.host, i, q); }); }
function stepMove(d) {
  if (!ST) return; var err = $('stepErr'); err.textContent = '';
  if (d < 0) { if (ST.review) { ST.review = false; ST.cur = stepPath().slice(-1)[0]; } else { var p0 = stepPath(), i0 = p0.indexOf(ST.cur); if (i0 < 1) { goTab('scrStore'); return; } ST.cur = p0[i0 - 1]; } ST.ret = false; stepPaint(); return; }
  var r = collectOpenAnswers(ST.subj, ST.host, 'store', ST.cur); if (r.err) { err.textContent = r.err; haptic([40, 40, 40]); return; }
  var p = stepPath(), i = p.indexOf(ST.cur); if (ST.ret || i === p.length - 1) { ST.review = true; ST.ret = false; } else ST.cur = p[i + 1];
  haptic(); stepPaint();
}
function stepGo(k) { if (!ST || k == null || k < 0) return; ST.review = false; ST.cur = k; ST.ret = true; stepPaint(); }
function stepPaint() {
  var p = stepPath(), i = p.indexOf(ST.cur); if (i < 0) { ST.cur = p[0]; i = 0; }
  qa('.ms-q', ST.host).forEach(function (c) { var qi = c.getAttribute('data-qi'), g = c.getAttribute('data-g'); var k = qi != null ? Number(qi) : ST.last[g]; c.classList.toggle('st-off', ST.review || k !== ST.cur); });
  var n = ST.review ? p.length : i; $('stepBar').innerHTML = '<div><span>' + (ST.review ? 'Check your answers' : 'Question ' + (i + 1) + ' of ' + p.length) + '</span><span>' + pct(n, p.length) + '%</span></div><p>' + p.map(function (_, j) { return '<i class="' + (j < n ? 'd' : '') + '"></i>'; }).join('') + '</p>';
  var rv = $('stepReview'); rv.classList.toggle('st-off', !ST.review);
  if (ST.review) rv.innerHTML = '<div class="card-body" style="padding-top:4px;padding-bottom:4px">' + p.map(function (k) { return '<button type="button" class="revrow" data-stepgo="' + k + '"><span>' + (k + 1) + '. ' + esc(ST.qs[k].label) + '</span><b>' + esc(stepAnswer(k)) + '</b></button>'; }).join('') + '</div>';
  $('stNext').style.display = ST.review ? 'none' : ''; $('stNext').textContent = ST.ret || i === p.length - 1 ? 'Review answers' : 'Next'; $('btnSubmitData').parentNode.style.display = ST.review ? 'block' : 'none';
  $('stepErr').textContent = ''; $('dataFormHost').scrollTop = 0;
}
function stepAnswer(k) {
  var q = ST.qs[k], v = readOpenAnswer(ST.host, k, q); if (v === '' || v == null) return 'No answer';
  if (q.type === 'livepic') return 'Photo taken'; if (q.type === 'fileproof') return v + ' page(s)'; if (q.type === 'dispcheck') return v + ' photo(s)'; if (q.type === 'artlines') return 'Total qty ' + v; if (q.type === 'rating') return v + ' of 5';
  if (q.type === 'pendlines' && v === 'Yes') { var r = pendRead(ST.host, k, q, true); return 'Yes, ' + r.lines.length + ' bill(s), qty ' + r.total; } return v;
}

/* ---------- finished ---------- */
function doneMsg(m) {
  _dirty = false; S.viewShots = []; ST = null; _home.at = 0; $('successText').textContent = m; var s = S.currentSubject || {};
  $('doneRows').innerHTML = '<div class="card" style="text-align:left"><div class="card-body" style="padding-top:2px;padding-bottom:2px">' + [['Survey', s.name], ['Store', S.storeCode + ' ' + (S.storeName || '')], ['Filled by', (S.designation || '') + ' ' + (S.empName || '')], ['Time', fmtWhen(nowISO())]].map(function (r) { return '<div class="feedr"><span style="color:var(--text2)">' + r[0] + '</span><b style="margin-left:auto;text-align:right">' + esc(r[1]) + '</b></div>'; }).join('') + '</div></div>';
  showScreen('scrDone'); haptic([30, 40, 60]); confetti();
}
document.addEventListener('click', function (e) {
  var b, t = e.target; if (!t.closest) return;
  if ((b = t.closest('[data-open]'))) openSurveyById(b.getAttribute('data-open'));
  else if ((b = t.closest('[data-hist]'))) { _histF = b.getAttribute('data-hist'); paintHistory(); }
  else if ((b = t.closest('[data-stepgo]'))) stepGo(Number(b.getAttribute('data-stepgo')));
  else if ((b = t.closest('[data-log]'))) { var o = null; for (var k in _home.subs) if (_home.subs[k]._id === b.getAttribute('data-log')) o = _home.subs[k]; if (!o) return; var live = _home.subjects.some(function (x) { return x.id === o.subjectId && startReached(x); }); if (subState(o) === 'redo' && live) openSurveyById(o.subjectId); else showStoreSubDetail(o); }
});
