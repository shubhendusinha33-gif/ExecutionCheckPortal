/* Execution Check v1.0 — App adoption: who opens the installed app and who has alerts on.
   Each signed-in person keeps one small record in appusers/. A phone counts as installed once it opens the app from
   its home screen, so an install that was never opened does not count. */
'use strict';
var AD = { view: 'store', f: 'all', q: '', zm: '', am: '', stores: null, logins: [], at: 0 }, AD_DAYS = 60;

/* ---------- on the phone: say once a day (or when something changes) how the app is opened ---------- */
function adoptId() { return S.role === 'store' ? S.storeCode + '_' + S.empcode : ({ am: 'AM', hosupport: 'HO', reviewer: 'RV' })[S.role] + '_' + S.empcode; }
function pingAdoption() {
  if (!db || !S.empcode || !S.role || S.role === 'admin') return;
  var inst = isInstalled(), al = notifState() === 'granted', id = adoptId(), key = [id, inst ? 1 : 0, al ? 1 : 0, toDateStr(new Date())].join('|');
  if (lsGet('ec_adopt') === key) return;
  var dev = { al: al, pf: platformOf(), at: nowISO() }; if (inst) dev.app = nowISO();   /* once installed, a visit from the browser does not undo it */
  var doc = { role: S.role, code: String(S.empcode), name: S.empName || '', designation: S.designation || '', dept: S.dept || '', store: S.role === 'store' ? S.storeCode : '', seen: nowISO(), dev: {} };
  doc.dev[deviceId().replace(/[^\w-]/g, '_')] = dev;
  db.collection('appusers').doc(id).set(doc, { merge: true }).then(function () { lsSet('ec_adopt', key); }).catch(function (e) { console.warn('[adoption]', e && e.message); });
}

/* ---------- admin page ---------- */
function renderAdoption(force) {
  if (!force && AD.stores && Date.now() - AD.at < 300000) { paintAdoption(); return; }
  if (!AD.stores) $('adHost').innerHTML = '<div class="empty">Loading…</div>'; else loader(true, 'Refreshing…');
  Promise.all([db.collection('stores').get(), db.collection('appusers').get()]).then(function (r) {
    loader(false); var st = {}, cut = new Date(Date.now() - AD_DAYS * 86400000).toISOString();
    r[0].forEach(function (d) { var o = d.data() || {}; if (STORE_CODE_RX.test(d.id) && o.active !== false) { o.code = d.id; st[d.id] = o; } });
    AD.stores = st; AD.logins = []; AD.at = Date.now();
    r[1].forEach(function (d) {
      var o = d.data() || {}; if (!o.role || String(o.seen || '') < cut) return;
      var D = Object.keys(o.dev || {}).map(function (k) { return o.dev[k] || {}; });
      o.inst = D.some(function (x) { return !!x.app; }); o.al = D.some(function (x) { return !!x.al; }); o.pf = uniq(D.map(function (x) { return x.pf; })).join(', '); AD.logins.push(o);
    });
    paintAdoption();
  }).catch(function (e) { loader(false); $('adHost').innerHTML = '<div class="warn-box">App adoption could not load. ' + esc(errText(e)) + '</div>'; });
}
/* one row per store / AM / ZFM */
function adRows() {
  var by = {}, amL = {}, S_ = [], A = {}, Z = {};
  AD.logins.forEach(function (l) { if (l.role === 'store') (by[l.store] = by[l.store] || []).push(l); else if (l.role === 'am') amL[l.code] = l; });
  Object.keys(AD.stores).sort().forEach(function (c) {
    var s = AD.stores[c], L = by[c] || [], r = { code: c, name: s.name || '', am: s.amName || '', amCode: String(s.amCode || ''), zm: storeZfmDisplay(s, '') || 'No ZFM', logins: L, n: L.length, inst: L.filter(function (x) { return x.inst; }).length, al: L.filter(function (x) { return x.al; }).length, seen: L.map(function (x) { return x.seen; }).sort().pop() || '' };
    S_.push(r);
    var ak = r.amCode || 'none', a = A[ak] = A[ak] || { code: r.amCode, name: r.am || 'No AM', zm: r.zm, me: amL[ak] || null, n: 0, inst: 0, al: 0 }, z = Z[r.zm] = Z[r.zm] || { name: r.zm, n: 0, inst: 0, al: 0, ams: {} };
    [a, z].forEach(function (g) { g.n++; if (r.inst) g.inst++; if (r.al) g.al++; }); if (r.amCode) z.ams[r.amCode] = 1;
  });
  return { store: S_, am: Object.keys(A).map(function (k) { return A[k]; }), zfm: Object.keys(Z).map(function (k) { return Z[k]; }) };
}
function adCell(a, n) { if (!n) return '<td class="num text2">none</td>'; var p = pct(a, n); return '<td class="num"><b>' + a + '</b> of ' + n + ' <span class="badge ' + (p >= 80 ? 'badge-green' : p >= 40 ? 'badge-amber' : 'badge-red') + '">' + p + '%</span></td>'; }
function adYes(on, known) { return '<td class="num"><span class="badge ' + (on ? 'badge-green">Yes' : known ? 'badge-red">No' : 'badge-gray">Not signed in') + '</span></td>'; }
function adFilter(R) {
  var q = AD.q, v = AD.view, l = R[v];
  if (AD.zm && v !== 'zfm') l = l.filter(function (r) { return r.zm === AD.zm; });
  if (AD.am && v === 'store') l = l.filter(function (r) { return r.amCode === AD.am; });
  if (q) l = l.filter(function (r) { return [r.code, r.name, r.am, r.zm].join(' ').toLowerCase().indexOf(q) > -1; });
  if (AD.f !== 'all') { var k = AD.f === 'inst' ? 'inst' : 'al'; l = l.filter(function (r) { return v === 'store' ? !r[k] : v === 'am' ? !(r.me && r.me[k]) || r[k] < r.n : r[k] < r.n; }); }
  return v === 'store' ? l : l.slice().sort(function (a, b) { return pct(a.inst, a.n) - pct(b.inst, b.n) || a.name.localeCompare(b.name); });
}
function adKpi(l, v, s, c) { return '<div class="kpi-card" style="border-left:3px solid var(--' + c + ')"><div class="kpi-l">' + l + '</div><div class="kpi-v">' + v + '</div><div class="kpi-s">' + s + '</div></div>'; }
function paintAdoption() {
  var R = adRows(), st = R.store, n = st.length, i = st.filter(function (r) { return r.inst; }).length, a = st.filter(function (r) { return r.al; }).length;
  var ams = R.am.filter(function (x) { return x.code; }), ai = ams.filter(function (x) { return x.me && x.me.inst; }).length, aa = ams.filter(function (x) { return x.me && x.me.al; }).length;
  var ho = AD.logins.filter(function (l) { return l.role === 'hosupport' || l.role === 'reviewer'; }), sl = AD.logins.filter(function (l) { return l.role === 'store' && AD.stores[l.store]; }), sa = sl.filter(function (l) { return l.al; }).length;
  var of = function (x, y) { return x + '<small> of ' + y + '</small>'; };
  $('adHost').innerHTML = '<p class="text2 small" style="margin:-6px 0 14px;max-width:760px">Who opens the installed app and who has alerts on. A phone counts as <b>installed</b> once it opens the app from the home screen. People not seen for ' + AD_DAYS + ' days are left out.</p>' +
    '<div class="kpi-grid adk">' + adKpi('Stores with the app', of(i, n), pct(i, n) + '% · at least one person', 'green') + adKpi('Stores with alerts on', of(a, n), pct(a, n) + '% · at least one phone', 'blue') + adKpi('Stores without the app', n - i, 'to be chased', 'red') +
    adKpi('AMs: app / alerts', ai + ' / ' + aa + '<small> of ' + ams.length + '</small>', pct(ai, ams.length) + '% installed', 'amber') + adKpi('HO and reviewers: app / alerts', ho.filter(function (l) { return l.inst; }).length + ' / ' + ho.filter(function (l) { return l.al; }).length + '<small> of ' + ho.length + '</small>', 'who have signed in', 'amber') + adKpi('Store people with alerts on', of(sa, sl.length), 'SM, ASM and DM sign-ins', 'blue') + '</div>' +
    '<div class="card" id="adCard"><div class="card-head adh"><span class="card-title">Store-wise, AM-wise and ZFM-wise</span></div><div class="card-body"><div class="adbar"><div class="chips">' + [['zfm', 'ZFM'], ['am', 'AM'], ['store', 'Store']].map(function (x) { return '<button type="button" class="chip' + (AD.view === x[0] ? ' on' : '') + '" data-adv="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><input class="form-control" id="adQ" placeholder="Search store, AM or ZFM" value="' + esc(AD.q) + '" aria-label="Search"><div class="chips">' + [['all', 'All'], ['inst', 'Not installed'], ['al', 'Alerts off']].map(function (x) { return '<button type="button" class="chip' + (AD.f === x[0] ? ' on' : '') + '" data-adf="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div><div id="adList"></div></div></div>';
  on('adQ', 'input', function () { AD.q = this.value.toLowerCase().trim(); adList(); }); adList();
}
function adList() {
  var l = adFilter(adRows()), v = AD.view, h, b;
  var crumb = AD.zm || AD.am ? '<div class="small" style="margin-bottom:10px"><button type="button" class="lnk" data-adup="all">All India</button>' + (AD.zm ? ' › ' + (AD.am ? '<button type="button" class="lnk" data-adup="zm">' + esc(AD.zm) + '</button>' : '<b>' + esc(AD.zm) + '</b>') : '') + (AD.am ? ' › <b>' + esc(AD.amName || AD.am) + '</b>' : '') + '</div>' : '';
  if (v === 'store') { h = '<th>Store</th><th>AM</th><th>ZFM</th><th class="num">People</th><th class="num">App installed</th><th class="num">Alerts on</th><th>Last seen</th>'; b = function (r) { return '<tr' + (r.n ? ' class="clk" data-adst="' + esc(r.code) + '"' : '') + '><td><b>' + esc(r.code) + '</b> ' + esc(r.name) + '</td><td>' + esc(r.am) + '</td><td>' + esc(r.zm) + '</td><td class="num">' + r.n + '</td>' + adCell(r.inst, r.n) + adCell(r.al, r.n) + '<td class="small">' + (r.seen ? esc(fmtWhen(r.seen)) : 'Never') + '</td></tr>'; }; }
  else if (v === 'am') { h = '<th>AM</th><th>ZFM</th><th class="num">AM has the app</th><th class="num">AM alerts on</th><th class="num">Stores with the app</th><th class="num">Stores with alerts on</th><th>AM last seen</th>'; b = function (r) { return '<tr class="clk" data-adam="' + esc(r.code) + '" data-nm="' + esc(r.name) + '" data-z="' + esc(r.zm) + '"><td><b>' + esc(r.name) + '</b> ' + esc(r.code) + '</td><td>' + esc(r.zm) + '</td>' + adYes(r.me && r.me.inst, r.me) + adYes(r.me && r.me.al, r.me) + adCell(r.inst, r.n) + adCell(r.al, r.n) + '<td class="small">' + (r.me ? esc(fmtWhen(r.me.seen)) : 'Never') + '</td></tr>'; }; }
  else { h = '<th>ZFM</th><th class="num">AMs</th><th class="num">Stores with the app</th><th class="num">Stores with alerts on</th><th class="num">Stores to chase</th>'; b = function (r) { return '<tr class="clk" data-adzm="' + esc(r.name) + '"><td><b>' + esc(r.name) + '</b></td><td class="num">' + Object.keys(r.ams).length + '</td>' + adCell(r.inst, r.n) + adCell(r.al, r.n) + '<td class="num"><b>' + (r.n - r.inst) + '</b></td></tr>'; }; }
  $('adList').innerHTML = crumb + (l.length ? '<div class="tbl-wrap adt"><table class="tbl"><thead><tr>' + h + '</tr></thead><tbody>' + l.map(b).join('') + '</tbody></table></div><p class="small text2" style="margin-top:8px">' + l.length + ' shown</p>' : '<div class="empty"><div class="empty-t">Nothing matches</div></div>');
}
function adStore(c) {
  var r = adRows().store.filter(function (x) { return x.code === c; })[0]; if (!r) return;
  sheet(c + ' ' + r.name, r.logins.map(function (l) { return '<div class="setrow"><div><b>' + esc(l.name || l.code) + '</b><small>' + esc([l.designation, l.code, l.pf].filter(Boolean).join(' · ')) + '<br>Last seen ' + esc(fmtWhen(l.seen)) + '</small></div><div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><span class="badge ' + (l.inst ? 'badge-green">App' : 'badge-red">No app') + '</span><span class="badge ' + (l.al ? 'badge-green">Alerts on' : 'badge-red">Alerts off') + '</span></div></div>'; }).join(''));
}
function adXls() {
  if (!AD.stores || typeof XLSX === 'undefined') { toast('Excel tool not loaded. Check the internet.'); return; }
  var R = adRows(), y = function (x) { return x ? 'Yes' : 'No'; }, wb = XLSX.utils.book_new(), add = function (n, a) { XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n); };
  add('ZFM', [['ZFM', 'AMs', 'Stores', 'Stores with app', 'Stores with alerts on', 'App %']].concat(R.zfm.map(function (r) { return [r.name, Object.keys(r.ams).length, r.n, r.inst, r.al, pct(r.inst, r.n)]; })));
  add('AM', [['AM code', 'AM', 'ZFM', 'AM has app', 'AM alerts on', 'Stores', 'Stores with app', 'Stores with alerts on', 'App %', 'AM last seen']].concat(R.am.map(function (r) { return [r.code, r.name, r.zm, y(r.me && r.me.inst), y(r.me && r.me.al), r.n, r.inst, r.al, pct(r.inst, r.n), r.me ? fmtWhen(r.me.seen) : 'Never']; })));
  add('Store', [['Store', 'Name', 'AM', 'ZFM', 'People', 'With app', 'With alerts on', 'Last seen']].concat(R.store.map(function (r) { return [r.code, r.name, r.am, r.zm, r.n, r.inst, r.al, r.seen ? fmtWhen(r.seen) : 'Never']; })));
  add('People', [['Role', 'Store', 'Emp code', 'Name', 'Designation / dept', 'App installed', 'Alerts on', 'Phone', 'Last seen']].concat(AD.logins.map(function (l) { return [ROLE_NAME[l.role] || l.role, l.store || '', l.code, l.name || '', l.designation || l.dept || '', y(l.inst), y(l.al), l.pf, fmtWhen(l.seen)]; })));
  XLSX.writeFile(wb, 'App_Adoption_' + toDateStr(new Date()) + '.xlsx');
}
document.addEventListener('click', function (e) {
  var h = $('adHost'), t = e.target, b; if (!h || !h.contains(t)) return;
  if ((b = t.closest('[data-adv]'))) { AD.view = b.getAttribute('data-adv'); AD.zm = AD.am = ''; paintAdoption(); }
  else if ((b = t.closest('[data-adf]'))) { AD.f = b.getAttribute('data-adf'); paintAdoption(); }
  else if ((b = t.closest('[data-adup]'))) { if (b.getAttribute('data-adup') === 'all') { AD.zm = AD.am = ''; AD.view = 'zfm'; } else { AD.am = ''; AD.view = 'am'; } paintAdoption(); }
  else if ((b = t.closest('[data-adzm]'))) { AD.zm = b.getAttribute('data-adzm'); AD.am = ''; AD.view = 'am'; paintAdoption(); }
  else if ((b = t.closest('[data-adam]'))) { AD.am = b.getAttribute('data-adam'); AD.amName = b.getAttribute('data-nm'); AD.zm = b.getAttribute('data-z'); AD.view = 'store'; paintAdoption(); }
  else if ((b = t.closest('[data-adst]'))) adStore(b.getAttribute('data-adst'));
});
