/* Execution Check v1.0 — ai */
'use strict';
/* ==========================================================================
   v42 — AI (admin only). Key lives in this browser's localStorage, never in
   Firestore config (v41 kept it in config/app, readable by every store phone).
   Photo check: admin runs it after photos arrive; results saved on the answer
   as a.ai = { score, pass, found[], notes[], missing[], summary, at, model }.
   ========================================================================== */
var AI_LS = 'ecp_ai_dev_v42', AI_DEF_MODEL = { openai: 'gpt-4o-mini', gemini: 'gemini-2.5-flash' };
function aiCfg() { try { return JSON.parse(lsGet(AI_LS) || '{}') || {}; } catch (e) { return {}; } }
function aiSetCfg(c) { lsSet(AI_LS, JSON.stringify(c || {})); }
function aiMigrateKey() {   /* move a v41 shared key to this device and wipe it from the cloud */
  if (S.role !== 'admin' || !S.config || !S.config.aiApiKey) return;
  var c = aiCfg(); if (!c.key) { c.key = String(S.config.aiApiKey).trim(); c.provider = S.config.aiProvider === 'gemini' ? 'gemini' : 'openai'; aiSetCfg(c); }
  var del = (firebase.firestore.FieldValue && firebase.firestore.FieldValue.delete) ? firebase.firestore.FieldValue.delete() : '';
  db.collection('config').doc('app').set({ aiApiKey: del }, { merge: true }).then(function () { delete S.config.aiApiKey; toast('AI key moved off the cloud to this device'); }).catch(function () { });
}
function aiReady() { var c = aiCfg(); return !!(c.key && c.key.trim()); }
function aiCall(o) {   /* o = { system, text, images:[dataURL], json:bool } → Promise<string> */
  var c = aiCfg(), key = (c.key || '').trim(), prov = c.provider || 'openai', model = (c.model || '').trim() || AI_DEF_MODEL[prov];
  if (!key) return Promise.reject(new Error('Set the AI key on the AI page first'));
  var imgs = o.images || [];
  var chk = function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j.error && j.error.message) || r.statusText); return j; }); };
  if (prov === 'gemini') {
    var parts = [{ text: (o.system ? o.system + '\n\n' : '') + o.text }].concat(imgs.map(function (u) { var m = /^data:([^;]+);base64,(.*)$/.exec(u) || []; return { inline_data: { mime_type: m[1] || 'image/jpeg', data: m[2] || '' } }; }));
    var body = { contents: [{ parts: parts }], generationConfig: { temperature: 0.1 } }; if (o.json) body.generationConfig.responseMimeType = 'application/json';
    return fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) })
      .then(chk).then(function (j) { var t = ((((j.candidates || [])[0] || {}).content || {}).parts || [])[0]; return (t && t.text) || ''; });
  }
  var content = [{ type: 'text', text: o.text }].concat(imgs.map(function (u) { return { type: 'image_url', image_url: { url: u, detail: 'high' } }; }));
  var req = { model: model, temperature: 0.1, messages: [{ role: 'system', content: o.system || '' }, { role: 'user', content: imgs.length ? content : o.text }] }; if (o.json) req.response_format = { type: 'json_object' };
  return fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key }, body: JSON.stringify(req) })
    .then(chk).then(function (j) { return (((j.choices || [])[0] || {}).message || {}).content || ''; });
}
function aiParseJson(t) { t = String(t || '').replace(/^```(json)?/i, '').replace(/```\s*$/, '').trim(); var i = t.indexOf('{'), k = t.lastIndexOf('}'); return JSON.parse(i > -1 ? t.slice(i, k + 1) : t); }
function aiBadgeHtml(ai) {
  if (!ai) return '';
  if (ai.err) return '<span class="ai-pill ai-err">AI error</span>';
  return '<span class="ai-pill ' + (ai.pass ? 'ai-ok' : 'ai-bad') + '">' + ai.score + '% ' + (ai.pass ? '✓ pass' : '✗ fail') + '</span>' + (ai.missing && ai.missing.length ? ' <span class="small text2">missing: ' + esc(ai.missing.join(', ')) + '</span>' : '');
}
/* --- page --- */
var _aiSubjects = [], _aiRows = [], _aiStop = false, _aiBusy = false;
function renderAiPage() {
  aiMigrateKey();
  var c = aiCfg();
  $('aiProv').value = c.provider || 'openai'; $('aiModel').value = c.model || ''; $('aiModel').placeholder = 'default: ' + AI_DEF_MODEL[$('aiProv').value];
  $('aiKey').value = c.key ? '••••••••' + String(c.key).slice(-4) : '';
  $('aiKeyBadge').textContent = c.key ? 'saved on this device' : 'not set'; $('aiKeyBadge').className = 'badge ' + (c.key ? 'badge-green' : 'badge-gray');
  db.collection('subjects').get().then(function (qs) {
    _aiSubjects = []; qs.forEach(function (d) { var o = d.data(); o.id = d.id; if ((o.questions || []).some(function (q) { return q.type === 'dispcheck' && q.aiItems && q.aiItems.length; })) _aiSubjects.push(o); });
    _aiSubjects.sort(function (x, y) { return String(y.createdAt || '').localeCompare(String(x.createdAt || '')); });
    var sel = $('aiSubj'), cur = sel.value;
    sel.innerHTML = '<option value="">— Pick a survey with an AI checklist —</option>' + _aiSubjects.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + (o.active === false ? ' (closed)' : '') + '</option>'; }).join('');
    if (cur) sel.value = cur;
    if (!_aiSubjects.length) $('aiResults').innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No survey has an AI checklist yet</div><div class="small text3">Add a <b>Display check</b> question and switch on <b>AI checklist</b>.</div></div>';
  });
  if (!$('aiChatLog').children.length) aiChatAppend('ai', aiReady() ? 'Ask me anything about the portal data.' : 'Save your AI key above to start.');
}
function aiSaveKey() {
  var c = aiCfg(), raw = ($('aiKey').value || '').trim();
  if (raw && raw.indexOf('••••') !== 0) c.key = raw; if (!raw) delete c.key;
  c.provider = $('aiProv').value; c.model = ($('aiModel').value || '').trim();
  aiSetCfg(c); renderAiPage(); toast(c.key ? 'AI key saved on this device only' : 'AI key removed');
}
function aiSubjNow() { var id = $('aiSubj') && $('aiSubj').value; return _aiSubjects.filter(function (o) { return o.id === id; })[0] || null; }
function aiLoadSubs(subj, cb) {
  db.collection('submissions').where('subjectId', '==', subj.id).get().then(function (qs) { var a = []; qs.forEach(function (d) { var o = d.data(); o._id = d.id; a.push(o); }); cb(a); }).catch(function (e) { toast(e.message); cb([]); });
}
function aiShowResults() {
  var subj = aiSubjNow(); if (!subj) { $('aiResults').innerHTML = ''; $('aiKpis').innerHTML = ''; _aiRows = []; return; }
  loader(true, 'Loading submissions…');
  loadStoreCache(function (stores) {
    aiLoadSubs(subj, function (subs) {
      loader(false);
      var qsI = []; (subj.questions || []).forEach(function (q, i) { if (q.type === 'dispcheck' && q.aiItems && q.aiItems.length) qsI.push(i); });
      _aiRows = [];
      subs.forEach(function (o) {
        var st = storeFromCache(stores, o.storeCode), am = ansMapFromSub(o);
        qsI.forEach(function (qi) { var a = am[qi]; if (!a || !a.photos) return; _aiRows.push({ o: o, st: st, qi: qi, q: subj.questions[qi], a: a }); });
      });
      var done = _aiRows.filter(function (r) { return r.a.ai && !r.a.ai.err; }), pass = done.filter(function (r) { return r.a.ai.pass; }).length;
      $('aiKpis').innerHTML = [['Photo sets', _aiRows.length, 'var(--blue)'], ['Checked', done.length, 'var(--text)'], ['Not checked', _aiRows.length - done.length, 'var(--amber)'], ['Pass', pass, 'var(--green)'], ['Fail', done.length - pass, 'var(--red)']].map(function (k) { return '<div class="kpi-card"><div class="kpi-v" style="color:' + k[2] + '">' + k[1] + '</div><div class="kpi-l">' + k[0] + '</div></div>'; }).join('');
      $('aiAnMeta').textContent = subs.length + ' submission(s)';
      if (!_aiRows.length) { $('aiResults').innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">No display photos received yet</div></div>'; return; }
      _aiRows.sort(function (x, y) { var ax = x.a.ai ? (x.a.ai.pass ? 2 : 1) : 0, ay = y.a.ai ? (y.a.ai.pass ? 2 : 1) : 0; return ax - ay || String(x.o.storeCode).localeCompare(String(y.o.storeCode)); });
      $('aiResults').innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Store</th><th>ZM</th><th>AM</th><th>Question</th><th>AI result</th><th>Missing / note</th><th>Photos</th></tr></thead><tbody>' + _aiRows.map(function (r) {
        var ai = r.a.ai;
        var photosBtn = ansExtraHtml(Object.assign({}, r.a, { ai: null, flagged: false }), r.o);
        return '<tr><td><b>' + esc(r.o.storeCode) + '</b><div class="small text3">' + esc(r.o.storeName || r.st.name || '') + '</div></td><td>' + esc(storeZfmDisplay(r.st, r.o.zfmName)) + '</td><td>' + esc(r.st.amName || r.o.amName || '') + '</td><td class="small">' + esc(r.q.label) + '</td><td>' + (ai ? aiBadgeHtml(Object.assign({}, ai, { missing: [] })) : '<span class="badge badge-gray">not checked</span>') + '</td><td class="small">' + (ai ? esc((ai.missing || []).join(', ') || '—') + (ai.summary ? '<div class="text3">' + esc(ai.summary) + '</div>' : '') + (ai.err ? '<div style="color:var(--red)">' + esc(ai.err) + '</div>' : '') : '') + '</td><td>' + photosBtn + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    });
  });
}
function aiGetPhotos(o, qi, cb) {
  var k = 'q' + qi;
  if (o.proofInline && o.proofInline[k]) { cb(o.proofInline[k]); return; }
  db.collection('subfiles').doc(o._id).get().then(function (d) { cb(d.exists ? ((d.data().files || {})[k] || []) : []); }).catch(function () { cb([]); });
}
function aiCheckOne(r, cb) {
  var items = r.q.aiItems || [], passMark = Number(r.q.aiPass) || 75;
  aiGetPhotos(r.o, r.qi, function (photos) {
    if (!photos.length) { cb({ err: 'photos not found', at: nowISO() }); return; }
    var lb = r.a.shotLabels || [];
    var text = 'You audit retail store display photos for Vishal Mega Mart (India).\nQuestion: ' + r.q.label + '\n' + (photos.length > 1 ? 'There are ' + photos.length + ' photos (' + photos.map(function (_, i) { return (i + 1) + '=' + (lb[i] || 'photo ' + (i + 1)); }).join(', ') + '). Judge the items across all photos together.\n' : '') +
      'For EACH checklist item decide if it is clearly visible in the photo(s). If unsure or not visible, answer false.\nChecklist:\n' + items.map(function (it, i) { return (i + 1) + '. ' + it.t; }).join('\n') +
      '\nReply ONLY with JSON: {"items":[{"n":1,"found":true,"note":"short reason"}],"summary":"one short sentence"}';
    aiCall({ system: 'You are a strict, factual visual merchandising auditor. Never guess.', text: text, images: photos, json: true }).then(function (t) {
      var j = aiParseJson(t), pick = function (i) { return (j.items || []).filter(function (y) { return Number(y.n) === i + 1; })[0] || (j.items || [])[i] || {}; };
      var found = items.map(function (_, i) { var x = pick(i); return x.found === true || x.found === 'true'; });
      var notes = items.map(function (_, i) { return String(pick(i).note || '').slice(0, 160); });
      var score = items.length ? Math.round(found.filter(Boolean).length * 100 / items.length) : 0;
      var mustMiss = items.some(function (it, i) { return it.must && !found[i]; });
      var c = aiCfg();
      cb({ score: score, pass: score >= passMark && !mustMiss, passMark: passMark, found: found, notes: notes, missing: items.filter(function (_, i) { return !found[i]; }).map(function (it) { return it.t; }), summary: String(j.summary || '').slice(0, 300), at: nowISO(), model: (c.model || AI_DEF_MODEL[c.provider || 'openai']) });
    }).catch(function (e) { cb({ err: String((e && e.message) || 'AI error').slice(0, 200), at: nowISO() }); });
  });
}
function aiRun(all) {
  var subj = aiSubjNow(); if (!subj) { toast('Pick a survey first'); return; }
  if (!aiReady()) { toast('Save your AI key first (top of this page)'); return; }
  if (_aiBusy) return;
  var todo = _aiRows.filter(function (r) { return all || !r.a.ai || r.a.ai.err; });
  if (!todo.length) { toast('Nothing new to analyze'); return; }
  if (!confirm('Send ' + todo.length + ' photo set(s) to ' + ((aiCfg().provider || 'openai') === 'gemini' ? 'Google Gemini' : 'OpenAI') + ' for checking?\n\nThe AI provider charges per photo on your key.')) return;
  _aiBusy = true; _aiStop = false; $('btnAiStop').style.display = 'inline-flex'; $('aiProg').style.display = 'block';
  var i = 0, ok = 0, bad = 0, running = 0, N = todo.length, PAR = 2;
  var paint = function () { $('aiProgBar').style.width = Math.round((ok + bad) * 100 / N) + '%'; $('aiProgTxt').textContent = (ok + bad) + ' of ' + N + ' checked' + (bad ? ' · ' + bad + ' error(s)' : '') + (_aiStop ? ' · stopping…' : ''); };
  var finish = function () { if (running) return; _aiBusy = false; $('btnAiStop').style.display = 'none'; paint(); toast('AI check finished — ' + ok + ' done' + (bad ? ', ' + bad + ' error(s)' : '')); aiShowResults(); };
  var next = function () {
    if (_aiStop || i >= N) { finish(); return; }
    var r = todo[i++]; running++;
    aiCheckOne(r, function (res) {
      var answers = (r.o.answers || []).map(function (a, ai) { return ((a.qIdx != null ? a.qIdx : ai) === r.qi) ? Object.assign({}, a, { ai: res }) : a; });
      r.o.answers = answers; r.a.ai = res;
      db.collection('submissions').doc(r.o._id).update({ answers: answers, aiAt: nowISO() }).then(function () { if (res.err) bad++; else ok++; }).catch(function (e) { bad++; console.warn('[AI save]', e); }).then(function () { running--; paint(); next(); });
    });
  };
  paint(); for (var p = 0; p < PAR; p++) next();
}
function aiExportXls() {
  var subj = aiSubjNow(); if (!subj || !_aiRows.length) { toast('Nothing to export'); return; }
  var maxItems = 0; _aiRows.forEach(function (r) { maxItems = Math.max(maxItems, (r.q.aiItems || []).length); });
  var head = ['Store Code', 'Store Name', 'ZM', 'AM', 'Question', 'Photos', 'Phone match', 'AI Score %', 'Pass mark %', 'AI Result', 'Missing items', 'AI summary', 'Checked at'];
  for (var m = 0; m < maxItems; m++) head.push('Item ' + (m + 1));
  var rows = [head].concat(_aiRows.map(function (r) {
    var ai = r.a.ai || {}, items = r.q.aiItems || [];
    var row = [r.o.storeCode, r.o.storeName || r.st.name || '', storeZfmDisplay(r.st, r.o.zfmName), r.st.amName || r.o.amName || '', r.q.label, r.a.photos || 0, (r.a.match || []).map(function (x) { return x && x.score != null ? x.score + '%' + (x.flagged ? ' (flagged)' : '') : '—'; }).join(' / '), ai.err ? '' : (ai.score != null ? ai.score : ''), ai.passMark || r.q.aiPass || 75, ai.err ? 'Error: ' + ai.err : (ai.score == null ? 'Not checked' : (ai.pass ? 'Pass' : 'Fail')), (ai.missing || []).join(', '), ai.summary || '', ai.at || ''];
    for (var m2 = 0; m2 < maxItems; m2++) row.push(items[m2] ? (items[m2].t + ': ' + (ai.found ? (ai.found[m2] ? 'Yes' : 'No') : '—')) : '');
    return row;
  }));
  xlsDownload(rows, 'AI photo check', expSafe(subj.name) + '_AI_photo_check.xlsx');
}
function expSafe(n) { return String(n || 'export').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, '_').slice(0, 60); }
function xlsDownload(aoa, sheet, fname) {
  var wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = (aoa[0] || []).map(function (_, c) { var w = 8; aoa.slice(0, 200).forEach(function (r) { var l = String(r[c] == null ? '' : r[c]).length; if (l > w) w = l; }); return { wch: Math.min(w + 2, 60) }; });
  XLSX.utils.book_append_sheet(wb, ws, String(sheet || 'Sheet1').slice(0, 31));
  xlsxBytes(wb).then(function (u8) { downloadBlob(new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fname); toast('Excel downloaded'); });
}
/* --- data chat --- */
function aiChatAppend(role, text) {
  var log = $('aiChatLog'); if (!log) return;
  var d = document.createElement('div'); d.className = 'ai-msg ' + (role === 'you' ? 'you' : 'bot');
  d.innerHTML = '<b>' + (role === 'you' ? 'You' : 'AI') + '</b><div>' + esc(text).replace(/\n/g, '<br>') + '</div>';
  log.appendChild(d); log.scrollTop = log.scrollHeight;
}
function buildAiDataBrief(cb) {
  loadStoreCache(function (stores) {
    loadSubsLight(function (subs) {
      db.collection('subjects').get().then(function (qs) {
        var subj = []; qs.forEach(function (d) { var o = d.data(); subj.push({ id: d.id, name: o.name, type: o.type, active: o.active !== false, createdAt: o.createdAt || '', scope: o.scope, storeList: o.storeList }); });
        var codes = Object.keys(stores).filter(isStoreCode);
        var brief = { today: toDateStr(new Date()), totalStores: codes.length, surveys: [], hoIssues: { total: _admHoIssues.length, byDeptOpen: {}, open: [] } };
        subj.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 12).forEach(function (sj) {
          var scope = sj.scope === 'select' && sj.storeList ? sj.storeList : codes, got = {}, redo = 0, amVal = 0;
          subs.forEach(function (o) { if (o.subjectId !== sj.id) return; got[o.storeCode] = o; if (o.amAction === 'redo' || o.amStatus === 'redo') redo++; if (o.amStatus === 'validated' || o.amAction === 'ok') amVal++; });
          var byAm = {}, byZm = {};
          scope.forEach(function (c) { var st = storeFromCache(stores, c), am = st.amName || '—', zm = storeZfmDisplay(st, '—'); byAm[am] = byAm[am] || { stores: 0, received: 0, pending: [] }; byZm[zm] = byZm[zm] || { stores: 0, received: 0 }; byAm[am].stores++; byZm[zm].stores++; if (got[c]) { byAm[am].received++; byZm[zm].received++; } else byAm[am].pending.push(c); });
          Object.keys(byAm).forEach(function (k) { byAm[k].pending = byAm[k].pending.slice(0, 25); });
          brief.surveys.push({ name: sj.name, type: sj.type, active: sj.active, created: String(sj.createdAt).slice(0, 10), applicableStores: scope.length, received: Object.keys(got).length, pending: scope.length - Object.keys(got).length, amRedo: redo, amValidated: amVal, byZM: byZm, byAM: byAm });
        });
        _admHoIssues.forEach(function (x) { if (x.status === 'done') return; brief.hoIssues.byDeptOpen[x.dept] = (brief.hoIssues.byDeptOpen[x.dept] || 0) + 1; });
        brief.hoIssues.open = _admHoIssues.filter(function (x) { return x.status !== 'done'; }).slice(0, 60).map(function (x) { return { store: x.storeCode, dept: x.dept, q: x.qLabel, answer: x.answer, status: x.status, am: x.amName, zm: x.zfmName }; });
        if (!_admHoIssues.length) brief.hoIssues.note = 'HO issues not loaded — open the HO Issues page once for issue data.';
        if (_aiRows.length) brief.aiPhotoCheck = { survey: (aiSubjNow() || {}).name, rows: _aiRows.slice(0, 200).map(function (r) { return { store: r.o.storeCode, am: r.st.amName || '', result: r.a.ai ? (r.a.ai.err ? 'error' : (r.a.ai.pass ? 'pass ' : 'fail ') + r.a.ai.score + '%') : 'not checked', missing: r.a.ai && r.a.ai.missing }; }) };
        cb(brief);
      }).catch(function () { cb({ note: 'could not load surveys' }); });
    });
  });
}
function sendAiChat() {
  if (!aiReady()) { toast('Save your AI key first'); return; }
  var q = ($('aiChatInput').value || '').trim(); if (!q) return;
  aiChatAppend('you', q); $('aiChatInput').value = '';
  var wait = document.createElement('div'); wait.className = 'ai-msg bot'; wait.textContent = 'thinking…'; $('aiChatLog').appendChild(wait);
  buildAiDataBrief(function (brief) {
    aiCall({ system: 'You are the data assistant of the VMM Execution Check Portal (retail stores in India). Answer ONLY from the JSON data given. Be short and specific: use numbers, names and store codes; use simple bullet lines when listing. If the data does not contain the answer, say so plainly.', text: 'DATA:\n' + JSON.stringify(brief).slice(0, 150000) + '\n\nQUESTION: ' + q })
      .then(function (t) { wait.remove(); aiChatAppend('ai', t || '(no reply)'); })
      .catch(function (e) { wait.remove(); aiChatAppend('ai', 'AI error: ' + e.message); });
  });
}
function wireAi() {
  on('btnAiKeySave', 'click', aiSaveKey);
  on('btnAiKeyForget', 'click', function () { if (!confirm('Forget the AI key on this device?')) return; var c = aiCfg(); delete c.key; aiSetCfg(c); renderAiPage(); toast('AI key removed from this device'); });
  on('btnAiKeyTest', 'click', function () { loader(true, 'Testing AI…'); aiCall({ text: 'Reply with the single word OK.' }).then(function (t) { loader(false); toast('AI works ✓ — replied: ' + String(t).slice(0, 40)); }).catch(function (e) { loader(false); toast('AI test failed: ' + e.message); }); });
  on('aiProv', 'change', function () { $('aiModel').placeholder = 'default: ' + AI_DEF_MODEL[this.value]; });
  on('aiSubj', 'change', aiShowResults);
  on('btnAiRun', 'click', function () { aiRun(false); });
  on('btnAiRerun', 'click', function () { aiRun(true); });
  on('btnAiStop', 'click', function () { _aiStop = true; });
  on('btnAiXls', 'click', aiExportXls);
  on('btnAiChatSend', 'click', sendAiChat);
  on('aiChatInput', 'keydown', function (e) { if (e.key === 'Enter') sendAiChat(); });
}
