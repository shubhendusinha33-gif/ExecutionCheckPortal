/* Execution Check v1.0 — store */
'use strict';
/* === 7. STORE FLOW === */
function startReached(o) { if (!o.startAt) return true; var t = new Date(o.startAt).getTime(); return isNaN(t) || t <= Date.now(); }
function loadActiveSubjects(type, cb) {
  db.collection('subjects').where('active', '==', true).get().then(function (qs) { var arr = []; qs.forEach(function (d) { var o = d.data(); o.id = d.id; if ((!type || o.type === type) && inScope(o) && startReached(o)) arr.push(o); }); cb(arr); }).catch(function (e) { toast('Load failed: ' + e.message); cb([]); });
}
function subDocId(id) { return id + '__' + S.storeCode; }

function subjViews(subj) {
  if (subj.views && subj.views.length) return subj.views.map(function (v, i) { return { label: v.label || ('Photo ' + (i + 1)), sample: v.sample || ((subj.samples || [])[i]) || '', note: v.note || '' }; });
  var n = Math.max(1, subj.picCount || 1), sm = subj.samples || [], arr = [];
  for (var i = 0; i < n; i++) arr.push({ label: 'Photo ' + (i + 1), sample: sm[i] || sm[0] || '', note: '' });
  return arr;
}
function openPicSubject(subj) {
  loader(true, 'Checking…');
  db.collection('submissions').doc(subDocId(subj.id)).get().then(function (d) {
    if (d.exists && d.data().reviewStatus !== 'rejected') { loader(false); var w = d.data(); toast('Already filled by ' + (w.designation || '') + ' ' + (w.empName || '') + ' — open “My Submissions”.'); return; }
    if (d.exists) toast('Re-do requested — please re-capture.');
    geoGateForPic(subj, function () {
      loader(false);
      S.currentSubject = subj; S.views = subjViews(subj); S.viewShots = new Array(S.views.length); S.viewFails = {}; S._activeView = -1;
      $('picSubjName').textContent = subj.name;
      if ($('picHdrStore')) { var pc = $('picHdrStore'); pc.textContent = (S.gps ? '' : '') + (S.storeCode || '') + (S.storeName ? ' · ' + S.storeName : ''); pc.title = S.gps ? ('GPS ' + S.gps) : ''; }
      var gl = $('picGuidelines'); gl.innerHTML = ''; (subj.guidelines || []).forEach(function (g) { var li = document.createElement('li'); li.textContent = g; gl.appendChild(li); });
      if ($('picGuideCard')) $('picGuideCard').style.display = (subj.guidelines && subj.guidelines.length) ? 'block' : 'none';
      $('picViewList').style.display = 'block';
      $('execCapArea').style.display = 'none'; $('gateResult').innerHTML = '';
      $('btnExecCapture').style.display = 'none'; $('btnExecRetake').style.display = 'none'; $('btnExecOverride').style.display = 'none'; $('btnExecCancelShot').style.display = 'none'; $('btnPicBack').style.display = 'block';
      renderViewList(); updatePicSubmit();
      showScreen('scrPicCap');
    });
  }).catch(function (e) { loader(false); toast(e.message); });
}
// Re-verifies the live GPS is inside the store geo-fence right before capture (bypassed in Test Mode).
function geoGateForPic(subj, proceed) {
  if (testMode()) { proceed(); return; }
  var st = S.stores[S.storeCode];
  if (!st || !S.storeCode) {
    alert('Store ' + (S.storeCode || '') + ' is not loaded from Store Master.\n\nPlease logout and login again.');
    return;
  }
  if (st.lat == null || st.lng == null || st.lat === '' || st.lng === '') {
    alert('Store ' + S.storeCode + ' has no GPS in Store Master.\n\nCapture blocked.');
    return;
  }
  loader(true, 'Verifying location…');
  getGPS(function (gps, err, coords) {
    if (!coords) { loader(false); toast('Location needed for execution photos — keep GPS ON.'); return; }
    S.gps = gps; S.coords = coords;
    var dist = haversine(coords.latitude, coords.longitude, Number(st.lat), Number(st.lng));
    if (dist > GEO_RADIUS_M) { loader(false); alert('You are ' + dist + ' m from store.\n\nCapture from inside (≤' + GEO_RADIUS_M + ' m).'); return; }
    proceed();
  });
}
function requireMasterStore(actionLabel) {
  if (!S.storeCode) { alert('No store code on session. Please login again.'); return null; }
  var st = S.stores[S.storeCode];
  if (!st) {
    alert('Store ' + S.storeCode + ' is not in the Store Master.\n\n' + (actionLabel || 'Action') + ' blocked. Logout and login again after Admin adds the store.');
    return null;
  }
  if (st.active === false) {
    alert('Store ' + S.storeCode + ' is inactive.\n\n' + (actionLabel || 'Action') + ' blocked.');
    return null;
  }
  return st;
}
function noteBullets(note) {
  var lines = String(note || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  if (!lines.length) return '';
  return '<ul style="margin:4px 0 0;padding-left:18px">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
}
function renderViewList() {
  var box = $('picViewList'); if (!box) return; box.innerHTML = '';
  (S.views || []).forEach(function (v, i) {
    var shot = S.viewShots[i], done = !!shot;
    var card = document.createElement('div'); card.className = 'q-card'; card.setAttribute('data-vi', i); card.style.cursor = 'pointer';
    var th = function (u, t) { return '<figure><img src="' + safeSrc(u) + '" alt=""><figcaption>' + t + '</figcaption></figure>'; };
    var status = done ? (shot.flagged ? '<span class="badge badge-red">' + shot.match.score + '% flagged</span>' : '<span class="badge badge-green">' + shot.match.score + '% match</span>') : '<span class="badge badge-amber">To take</span>';
    card.classList.add('shotc');
    card.innerHTML = '<div class="shoth"><span class="q-no">' + (i + 1) + '</span><b>' + esc(v.label || ('Photo ' + (i + 1))) + '</b>' + status + '</div><div class="shotb">' + (v.sample ? th(v.sample, 'Sample') : '') + (done ? th(shot.dataURL, 'Your photo') : '') + (v.note ? '<div class="small text2 f1">' + noteBullets(v.note) + '</div>' : '') + '</div><span class="btn btn-full ' + (done ? 'btn-outline' : 'btn-blue') + '">' + I(done ? 'refresh' : 'cam') + (done ? 'Take again' : 'Take photo') + '</span>';
    box.appendChild(card);
  });
  box.querySelectorAll('.q-card[data-vi]').forEach(function (cd) { cd.addEventListener('click', function () { beginView(Number(this.getAttribute('data-vi'))); }); });
}
function updatePicSubmit() {
  var have = (S.viewShots || []).filter(function (x) { return !!x; }).length, need = (S.views || []).length;
  var bar = $('picCountBar'); if (bar) { bar.style.display = 'block'; bar.textContent = have + ' of ' + need + ' photos taken' + (have >= need ? '. Ready to submit' : ''); bar.style.color = have >= need ? 'var(--green)' : 'var(--blue)'; }
  if (S._activeView < 0) $('btnSubmitPic').style.display = (have >= need && need > 0) ? 'block' : 'none';
}
function beginView(i) {
  S._activeView = i;
  var v = S.views[i];
  $('picViewList').style.display = 'none'; $('picCountBar').style.display = 'none'; if ($('picGuideCard')) $('picGuideCard').style.display = 'none';
  if ($('picLiveHdr')) $('picLiveHdr').textContent = '' + (v.label || ('Photo ' + (i + 1)));
  var sg = $('picSamples'); sg.innerHTML = '';
  if (v.sample) { var im = new Image(); im.src = v.sample; im.className = 'ph-img'; im.loading = 'lazy'; sg.appendChild(im); } else { sg.innerHTML = '<div class="small text3">No reference sample for this shot.</div>'; }
  var noteBox = $('shotNoteBox');
  if (noteBox) { noteBox.style.display = 'block'; noteBox.innerHTML = '<b>' + esc(v.label || ('Shot ' + (i + 1))) + '</b>' + (v.note ? noteBullets(v.note) : ''); }
  $('execCapArea').style.display = 'block';
  $('picCapturedWrap').style.display = 'none'; $('gateResult').innerHTML = '';
  $('execCamWrap').style.display = 'block';
  $('btnExecCapture').style.display = 'inline-flex'; $('btnExecRetake').style.display = 'none'; $('btnExecOverride').style.display = 'none';
  $('btnExecCancelShot').style.display = 'block'; $('btnSubmitPic').style.display = 'none'; $('btnPicBack').style.display = 'none';
  var _pb = document.querySelector('#scrPicCap .m-body'); if (_pb) _pb.scrollTop = 0;
  startCam('execVid', 'environment', function (ok, msg) { if (!ok) { $('execCamWrap').innerHTML = '<div class="warn-box" style="margin:0">' + esc(msg || 'Camera unavailable') + '. Execution photos require a live camera.</div>'; } });
}
function captureExec() {
  if (S._activeView < 0) { toast('Pick a shot first'); return; }
  if (!camStream) { toast('Camera not ready'); return; }
  var out = grabFrame('execVid', 1000, 170, true);
  stopCam();
  loader(true, 'Checking photo…');
  var v = S.views[S._activeView], thr = cfgThr();
  runGate(out, v.sample ? [v.sample] : [], function (res) {
    loader(false);
    $('picCaptured').src = out; $('picCapturedWrap').style.display = 'block';
    $('execCamWrap').style.display = 'none'; $('btnExecCapture').style.display = 'none';
    var gr = $('gateResult');
    if (res.belowMatch) {   // resemblance gate — re-take, or after 4 tries submit-anyway (flagged)
      var vi = S._activeView;
      S.viewFails[vi] = (S.viewFails[vi] || 0) + 1;
      gr.className = 'warn-box';
      $('btnExecRetake').style.display = 'inline-flex';
      if (S.viewFails[vi] < 4) {
        gr.innerHTML = '✗ Photo doesn\'t match the reference — <b>' + res.score + '%</b> (need ' + thr + '%). Re-take so it matches the sample.<div class="small" style="margin-top:5px;opacity:.85">Attempt ' + S.viewFails[vi] + ' of 4 — after 4 tries you can submit anyway (it will be flagged for Reviewer / Admin).</div>';
      } else {
        gr.innerHTML = 'Still below match (<b>' + res.score + '%</b> vs ' + thr + '%) after ' + S.viewFails[vi] + ' attempts. Re-take again, or submit this shot anyway — it will be <b>flagged for Reviewer / Admin review</b>.';
        var ov = $('btnExecOverride'); ov.style.display = 'inline-flex';
        ov.onclick = function () { ov.style.display = 'none'; res.flagged = true; res.forcedAfter = S.viewFails[vi]; gr.className = 'warn-box'; gr.innerHTML = 'Submitted anyway at ' + res.score + '% — flagged for review.'; acceptShot(out, res); };
      }
      return;
    }
    if (!res.pass) {   // hard failure (dark / blurry / over-exposed / unreadable / sample unreadable) — NO override
      gr.className = 'warn-box'; gr.innerHTML = '✗ Re-take needed:<ul style="margin:6px 0 0;padding-left:18px"><li>' + (res.reasons || ['Re-take']).map(esc).join('</li><li>') + '</li></ul>';
      $('btnExecRetake').style.display = 'inline-flex';
      return;
    }
    gr.className = 'success-box'; gr.innerHTML = '✓ Good match — ' + res.score + '%';
    acceptShot(out, res);
  });
}
function retakeExec() {
  $('picCapturedWrap').style.display = 'none'; $('gateResult').innerHTML = '';
  $('execCamWrap').style.display = 'block'; $('btnExecCapture').style.display = 'inline-flex'; $('btnExecRetake').style.display = 'none'; $('btnExecOverride').style.display = 'none';
  startCam('execVid', 'environment', function (ok, msg) { if (!ok) toast(msg || 'Camera error'); });
}
function acceptShot(out, res) {
  if (S._activeView < 0) return;
  S.viewShots[S._activeView] = { dataURL: out, match: res, flagged: !!(res && res.flagged) };
  toast('Shot ' + (S._activeView + 1) + ' saved (' + res.score + '%' + (res.flagged ? ' · flagged' : '') + ')');
  cancelShot();
}
function cancelShot() {
  stopCam(); S._activeView = -1;
  $('execCapArea').style.display = 'none'; $('gateResult').innerHTML = '';
  $('picViewList').style.display = 'block';
  if ($('picGuideCard') && S.currentSubject && (S.currentSubject.guidelines || []).length) $('picGuideCard').style.display = 'block';
  $('btnExecCapture').style.display = 'none'; $('btnExecRetake').style.display = 'none'; $('btnExecOverride').style.display = 'none'; $('btnExecCancelShot').style.display = 'none';
  $('btnPicBack').style.display = 'block';
  var _pb = document.querySelector('#scrPicCap .m-body'); if (_pb) _pb.scrollTop = 0;
  renderViewList(); updatePicSubmit();
}
function submitPic() {
  var need = (S.views || []).length, have = (S.viewShots || []).filter(function (x) { return !!x; }).length;
  if (have < need) { toast('Capture all ' + need + ' shot(s) first'); return; }
  var subj = S.currentSubject, st = requireMasterStore('Photo submit');
  if (!st) return;
  loader(true, 'Submitting…');
  var pics = S.viewShots.map(function (p) { return p.dataURL; });
  var matches = S.viewShots.map(function (p) { return p.match; });
  var viewMeta = S.views.map(function (v, i) { return { label: v.label, score: (S.viewShots[i] && S.viewShots[i].match ? S.viewShots[i].match.score : null), flagged: !!(S.viewShots[i] && S.viewShots[i].flagged) }; });
  var flags = S.viewShots.map(function (p) { return !!(p && p.flagged); });
  var flaggedAny = flags.some(function (x) { return x; });
  var best = matches.reduce(function (a, b) { return (b && b.score > (a ? a.score : -1)) ? b : a; }, null);
  var doc = { type: 'pic', subjectId: subj.id, subjectName: subj.name, storeCode: S.storeCode, storeName: S.storeName, smEmail: st.smEmail || '', amEmail: st.amEmail || '', zfmEmail: st.zfmEmail || '', amName: st.amName || '', zfmName: storeZfmDisplay(st, ''), zfmCode: storeZfmCode(st), designation: S.designation, empcode: S.empcode, empName: S.empName, selfie: S.selfie, pic: pics[0], pics: pics, viewMeta: viewMeta, gps: S.gps, match: best, matches: matches, flagged: flaggedAny, flags: flags, reviewStatus: 'pending', reviewRemark: '', reviewedBy: '', reviewedAt: '', mailedAt: '', ts: nowISO() };
  db.collection('submissions').doc(subDocId(subj.id)).set(doc).then(function () { loader(false); doneMsg(pics.length + ' photo(s) submitted for review.'); }).catch(function (e) { loader(false); toast(e.message); });
}
