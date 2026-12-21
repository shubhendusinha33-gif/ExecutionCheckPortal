/* Execution Check v1.0 — snap */
'use strict';
/* ==========================================================================
   v42 — COPY AS PICTURE on every card: one tap copies the card as an
   image (paste into WhatsApp / email / Teams). On phones it opens Share.
   ========================================================================== */
function addSnapIcons(root) {
  (root || document).querySelectorAll('.card-head').forEach(function (h) {
    if (h.querySelector('.snap-cp') || h.closest('.modal') || /filters$/i.test((h.querySelector('.card-title') || {}).textContent || '')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'snap-cp'; b.title = 'Copy as picture'; b.setAttribute('aria-label', 'Copy as picture'); b.innerHTML = I('cam', 's');
    var act = h.querySelector('.card-actions'); if (act) act.insertBefore(b, act.firstChild); else h.appendChild(b);
  });
}
/* every picture is taken at 100% size with animations finished, whatever the screen shows */
(function () {
  var h = window.html2canvas; if (!h) return;
  window.html2canvas = function (el, o) { o = o || {}; var p = o.onclone; o.scale = Math.max(2, o.scale || 1); o.onclone = function (d, e) { d.documentElement.classList.add('still'); d.body.style.setProperty('zoom', '1', 'important'); d.body.classList.add('snapping'); if (p) p(d, e); }; return h(el, o); };
})();
function snapCopy(el) {
  if (typeof html2canvas === 'undefined') { toast('Snapshot tool not loaded — check internet'); return; }
  loader(true, 'Making picture…');
  html2canvas(el, { scale: Math.min(2, window.devicePixelRatio || 1.5), backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--card').trim() || '#ffffff', useCORS: true, ignoreElements: function (n) { return n.classList && (n.classList.contains('snap-cp') || n.classList.contains('card-actions')); } }).then(function (cv) {
    cv.toBlob(function (blob) {
      loader(false);
      if (!blob) { toast('Could not make the picture'); return; }
      var name = 'ECP_' + (((el.querySelector('.card-title') || {}).textContent || 'snapshot').replace(/[^\w]+/g, '_').slice(0, 40)) + '.png';
      var file = null; try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { }
      var share = function () { if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(function () { }); return true; } return false; };
      if (isMobile() && share()) return;
      if (navigator.clipboard && window.ClipboardItem) {
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { toast('Copied — paste it in WhatsApp, email or Teams (Ctrl+V)'); }).catch(function () { if (!share()) { downloadBlob(blob, name); toast('Picture downloaded'); } });
      } else if (!share()) { downloadBlob(blob, name); toast('Picture downloaded'); }
    }, 'image/png');
  }).catch(function (e) { loader(false); toast('Snapshot failed: ' + e.message); });
}
function wireSnapCopy() {
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.snap-cp') : null; if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var card = b.closest('.card'); if (card) snapCopy(card);
  }, true);
  addSnapIcons(document);
  var t = 0; try { new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { addSnapIcons(document); }, 300); }).observe(document.body, { childList: true, subtree: true }); } catch (e) { }
}

function loadReviewQueue() {
  loader(true, 'Loading queue…');
  db.collection('submissions').where('type', '==', 'pic').where('reviewStatus', '==', 'pending').get().then(function (qs) {
    loader(false); var box = $('revQueue'); box.innerHTML = ''; $('revCount').textContent = qs.size;
    if (qs.empty) { box.innerHTML = '<div class="empty"><div class="empty-i"></div><div class="empty-t">Queue is clear</div></div>'; return; }
    qs.forEach(function (d) {
      var o = d.data(), id = d.id, c = document.createElement('div'); c.className = 'q-card';
      var pics = (o.pics && o.pics.length) ? o.pics : (o.pic ? [o.pic] : []);
      var vm = o.viewMeta || [];
      var picHtml = pics.map(function (p, idx) { var m = vm[idx] || {}; var cap = (pics.length > 1 ? 'Photo #' + (idx + 1) : 'Photo') + (m.score != null ? ' · gate ' + m.score + '%' : '') + (m.flagged ? ' · <b style="color:var(--red)">flagged</b>' : ''); return '<img class="ph-img" loading="lazy" src="' + safeSrc(p) + '">' + '<div class="small text3" style="margin:-4px 0 8px">' + cap + '</div>'; }).join('');
      var flagBanner = o.flagged ? '<div class="warn-box" style="margin:0 0 8px">Low-match override — store submitted after 4 failed attempts. Verify against the reference before approving.</div>' : '';
      c.innerHTML = '<div class="q-card-head"><div class="q-q"><div class="q-q-title">' + (o.flagged ? '' : '') + esc(o.storeCode) + ' · ' + esc(o.subjectName) + '</div><div class="q-q-sub">' + esc(o.designation) + ' ' + esc(o.empName) + ' · ' + pics.length + ' photo(s) · Best gate ' + (o.match ? o.match.score : '–') + '% · ' + esc(o.gps || '') + (o.selfie ? ' · <a href="#" data-selfie="' + id + '">selfie</a>' : '') + '</div></div></div>' +
        flagBanner +
        '<div class="ph-box">' + picHtml + '</div>' +
        '<div class="rem-wrap"><input class="rem-ta" id="rm_' + id + '" placeholder="Remark (optional)" style="height:auto;padding:9px 11px"></div>' +
        '<div class="ans-row"><button class="ans-btn yes" data-act="approve" data-id="' + id + '">✓ Approve</button><button class="ans-btn no" data-act="reject" data-id="' + id + '">✗ Reject</button></div>';
      box.appendChild(c);
      var sl = c.querySelector('[data-selfie]'); if (sl) sl.addEventListener('click', function (e) { e.preventDefault(); showImgModal('Store selfie · ' + o.storeCode, o.selfie); });
    });
    var btns = box.querySelectorAll('button[data-act]'); for (var i = 0; i < btns.length; i++) btns[i].addEventListener('click', function () { reviewAction(this.getAttribute('data-id'), this.getAttribute('data-act')); });
  }).catch(function (e) { loader(false); toast(e.message); });
}
function reviewAction(id, act) {
  var remark = ($('rm_' + id) ? $('rm_' + id).value : '') || '';
  loader(true, 'Saving…');
  db.collection('submissions').doc(id).update({ reviewStatus: act === 'approve' ? 'approved' : 'rejected', reviewRemark: remark, reviewedBy: S.empName + ' (' + S.empcode + ')', reviewedAt: nowISO() }).then(function () { loader(false); toast(act === 'approve' ? 'Approved' : 'Rejected'); loadReviewQueue(); }).catch(function (e) { loader(false); toast(e.message); });
}
