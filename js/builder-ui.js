/* Execution Check v1.0 — survey templates (replace the old Type / Data mode dropdowns) and due time */
'use strict';
var TPLS = [['blank', 'clip', 'Questions', 'Ask anything'], ['photo', 'image', 'Display check', 'Photo against a sample'], ['pic', 'cam', 'Execution pictures', 'Several shots to review'], ['stock', 'box', 'Stock count', 'System vs physical, from Excel']], _tpl = 'blank';
function paintTpl() {
  var h = $('tplHost'); if (!h) return; var t = $('newSubjType').value, m = $('newDataMode').value; var cur = t === 'pic' ? 'pic' : m === 'sysphy' ? 'stock' : _tpl === 'photo' ? 'photo' : 'blank';
  h.innerHTML = TPLS.map(function (x) { return '<button type="button" class="tpl' + (cur === x[0] ? ' on' : '') + '" aria-pressed="' + (cur === x[0]) + '" data-tpl="' + x[0] + '"><span class="ico">' + I(x[1]) + '</span><span><b>' + x[2] + '</b><small>' + x[3] + '</small></span></button>'; }).join('');
}
function setTpl(k) {
  _tpl = k; $('newSubjType').value = k === 'pic' ? 'pic' : 'data'; $('newDataMode').value = k === 'stock' ? 'sysphy' : 'open'; toggleSubjType(); toggleDataMode();
  if (k === 'photo' && !_openQs.length && !$('qLabel').value) { qedSetType('dispcheck'); $('qRequired').checked = true; $('qDispMatch').checked = true; qedPreview(); }
  if (k === 'blank' && $('qType').value === 'dispcheck' && !$('qLabel').value) { clearQForm(); }
  paintTpl();
}
function readDueAt() { var d = ($('newDueDate').value || '').trim(), t = ($('newDueTime').value || '').trim(); if (!d) return ''; var x = new Date(d + 'T' + (t || '20:00')); return isNaN(x) ? '' : x.toISOString(); }
function fillDueFields(o) { var d = o && o.dueAt ? new Date(o.dueAt) : null, p = function (n) { return (n < 10 ? '0' : '') + n; }; $('newDueDate').value = d && !isNaN(d) ? toDateStr(d) : ''; $('newDueTime').value = d && !isNaN(d) ? p(d.getHours()) + ':' + p(d.getMinutes()) : ''; }
document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-tpl]'); if (b) setTpl(b.getAttribute('data-tpl')); });
