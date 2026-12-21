/* Execution Check v1.0 — wire */
'use strict';
/* === 10. WIRING === */
function wire() {
  document.querySelectorAll('.role[data-role]').forEach(function (b) { b.addEventListener('click', function () { pickRole(this.getAttribute('data-role')); }); });
  on('loginCode', 'input', function () { this.value = this.value.replace(/\D/g, ''); });
  on('loginName', 'input', function () { this.value = this.value.replace(/[^A-Za-z .'-]/g, ''); });
  on('loginPin', 'input', function () { this.value = this.value.replace(/\D/g, ''); });
  on('loginStore', 'input', function () { this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
  on('btnContinue', 'click', doContinue);
  on('btnSelfieCap', 'click', captureSelfie);
  on('btnSelfieCancel', 'click', cancelSelfie);

  on('amStoreSearch', 'input', function () { renderAMStoreList(); });
  on('btnAMFinal', 'click', amFinalSubmit);
  on('btnAMOk', 'click', amValidateOk);
  on('btnAMEdit', 'click', amStartEdit);
  on('btnAMRedo', 'click', amRedoToStore);
  on('btnAMSaveEdit', 'click', amSaveEdit);
  on('btnAMCancelEdit', 'click', amCancelEdit);
  on('btnAMRevBack', 'click', function () { if (_amEditMode) { amCancelEdit(); return; } renderAMStoreList(); showScreen('scrAMStores'); });
  on('btnAMRevBack2', 'click', function () { renderAMStoreList(); showScreen('scrAMStores'); });
  on('btnAMCamX', 'click', closeAMCam);
  on('btnAMCamCancel', 'click', closeAMCam);
  on('btnAMCamShot', 'click', shootAMCam);
  on('btnAMConsentAgree', 'click', acceptAMConsent);
  on('btnAMConsentCancel', 'click', cancelAMConsent);
  on('lnkAMPolicy', 'click', function (e) { e.preventDefault(); openPolicy(); });
  on('amValToggle', 'change', function () { $('amValHint').textContent = this.checked ? 'AM must check every store submission and mark Validated / Re-Edit / Re-do before final submission.' : 'No AM layer — store submissions go straight to reviewer/admin.'; });
  on('btnExecCapture', 'click', captureExec);
  on('btnExecRetake', 'click', retakeExec);
  on('btnExecCancelShot', 'click', cancelShot);
  on('btnPicBackTop', 'click', function () { if (S._activeView >= 0) { cancelShot(); } else goTab('scrStore'); });
  on('btnSubmitPic', 'click', submitPic);
  on('btnSubmitData', 'click', submitData);

  document.querySelectorAll('[data-back]').forEach(function (b) { b.addEventListener('click', function () { var t = this.getAttribute('data-back'); if (t === 'scrStore' && S.role === 'am') t = 'scrAM'; showScreen(t); if (t === 'scrStore') { stopCam(); if (S.role === 'store') renderStoreHome(); } if (t === 'scrAM') { stopCam(); renderAMHome(); } }); });
  document.querySelectorAll('[data-logout]').forEach(function (b) { b.addEventListener('click', logout); });

  on('btnRevRefresh', 'click', loadReviewQueue);

  ['subjects', 'depts', 'reviewers', 'email', 'stores', 'subs', 'dash', 'hoissues', 'amview', 'consent', 'settings', 'ai', 'alerts', 'users', 'adoption'].forEach(function (p) { on('nav-' + p, 'click', function () { adminNav(p); }); });
  // v24 — admin AM View
  on('btnAvLoad', 'click', amvLoad);
  on('btnAvRefresh', 'click', function () { _avStores = []; renderAMViewTab(); });
  on('clSearch', 'input', paintConsentLog);
  on('clPlatform', 'change', paintConsentLog);
  on('btnClRefresh', 'click', loadConsentLog);
  on('btnClCsv', 'click', exportConsentCSV);
  // Submissions tab: slicer + filters + exports
  var subSeg = document.getElementById('subSlicer');
  if (subSeg) { subSeg.querySelectorAll('.seg-btn').forEach(function (b) { b.addEventListener('click', function () { subSeg.querySelectorAll('.seg-btn').forEach(function (x) { x.classList.remove('active'); }); this.classList.add('active'); _subFilter.type = this.getAttribute('data-t'); applySubFilters(); }); }); }
  on('subStatus', 'change', function () { _subFilter.status = this.value; applySubFilters(); });
  on('subSubject', 'change', function () {
    _subSubjectUserSet = true;
    var opt = this.options[this.selectedIndex];
    _subFilter.subjectId = this.value || '';
    _subFilter.subject = opt ? (opt.getAttribute('data-name') || opt.textContent || '') : '';
    if (!_subFilter.subjectId) _subFilter.subject = '';
    /* Reload scoped data for new subject (read-only — does not touch live submissions) */
    _subAll = []; renderSubmissions();
  });
  on('subZfm', 'change', function () { _subFilter.zfm = this.value; applySubFilters(); });
  on('subAm', 'change', function () { _subFilter.am = this.value; applySubFilters(); });
  on('subSearch', 'input', function () { _subFilter.q = this.value; applySubFilters(); });
  on('subDate', 'change', function () { _subFilter.date = this.value; applySubFilters(); });
  on('btnSubDateAll', 'click', function () { _subFilter.date = ''; if ($('subDate')) $('subDate').value = ''; applySubFilters(); });
  on('btnSubXls', 'click', exportSubXls);
  on('btnSubPhotos', 'click', exportSubPhotos);
  on('btnSubBundle', 'click', exportSubBundle);
  on('btnSubPendXls', 'click', exportSubPendXls);
  wireCollToggle('subPendTog', 'subPendBody', 'subPendChev', 'subPendHint');
  // Dashboard: slicer + pending toggle + export + snapshot
  var dashSeg = document.getElementById('dashSlicer');
  if (dashSeg) { dashSeg.querySelectorAll('.seg-btn').forEach(function (b) { b.addEventListener('click', function () { dashSeg.querySelectorAll('.seg-btn').forEach(function (x) { x.classList.remove('active'); }); this.classList.add('active'); _dashView.mode = this.getAttribute('data-m'); if (_lastAM) renderAMSummary(_lastAM); }); }); }
  on('dashSubject', 'change', function () { _dashSubjectUserSet = true; _dashSubject = this.value; renderDashboard(); });
  on('dashZfm', 'change', function () { _dashZfm = this.value; renderDashboard(); });
  on('dashAm', 'change', function () { _dashAm = this.value; renderDashboard(); });
  on('dashDate', 'change', function () { _dashDate = this.value; renderDashboard(); });
  on('btnDashDateAll', 'click', function () { _dashDate = ''; if ($('dashDate')) $('dashDate').value = ''; renderDashboard(); });
  on('btnDashXls', 'click', exportAMSummaryXls);
  on('btnDashSnap', 'click', snapSummary);
  on('btnPendExtractXls', 'click', exportPendExtractXls);
  on('btnDashQSumXls', 'click', exportDashQSumXls);
  on('btnDashQSumSnap', 'click', snapDashQSummary);
  wireCollToggle('amSumTog', 'amSumBody', 'amSumChev', 'amSumHint');
  wireCollToggle('dashQSumTog', 'dashQSumBody', 'dashQSumChev', 'dashQSumHint');
  wireCollToggle('pendExtractTog', 'pendExtractBodyWrap', 'pendExtractChev', 'pendExtractHint');
  on('btnSaveSettings', 'click', saveSettings);
  on('btnPurgeJunk', 'click', purgeJunkStores);
  on('btnPurgeOld', 'click', purgeOldSubs);
  on('subjSearch', 'input', paintAdminSubjects);
  on('btnResetSubject', 'click', resetSubjectForm);
  on('setThresholdRange', 'input', function () { $('setThreshold').value = this.value; });
  on('setThreshold', 'input', function () { var v = Math.max(0, Math.min(100, parseInt(this.value, 10) || 0)); $('setThresholdRange').value = v; });
  on('setTestMode', 'change', function () { $('setTestBadge').textContent = this.checked ? 'ON' : 'OFF'; $('setTestBadge').className = 'badge ' + (this.checked ? 'badge-amber' : 'badge-gray'); $('setTestHint').textContent = this.checked ? 'Currently ON — test mode (GPS bypassed)' : 'Currently OFF — live mode'; });
  on('newSubjType', 'change', toggleSubjType);
  on('newDataMode', 'change', toggleDataMode);
  on('scopeToggle', 'change', toggleScope);
  on('btnScopeUp', 'change', function () { onScopeUpload(this.files[0]); });
  on('btnAddQ', 'click', addOpenQ);
  on('qType', 'change', function () { _qHoWhen = []; updateQTypeUI(); });
  on('qChips', 'click', function (e) { var c = e.target.closest('.qchip'); if (c) qedSetType(c.getAttribute('data-t')); });
  on('qMoreTypesTog', 'click', function (e) { e.preventDefault(); var b = $('qMoreTypesBox'); b.style.display = b.style.display === 'none' ? 'inline' : 'none'; });
  on('qDeptOn', 'change', toggleQDeptUI);
  on('qRefOn', 'change', toggleQRefUI);
  on('qHoOn', 'change', function () { if (this.checked && !_qHoWhen.length) _qHoWhen = []; qHoUI(); qedPreview(); });
  on('qHoWhen', 'change', function () { _qHoWhen = readHoWhen(); qedPreview(); });
  on('qHoDetail', 'change', qedPreview);
  on('btnQOptAdd', 'click', function () { var box = $('qOptList'), r = document.createElement('div'); r.className = 'qopt-row'; var n = box.children.length + 1; r.innerHTML = '<span class="small text3">' + n + '.</span><input class="form-control qopt-in" placeholder="Option ' + n + '"><button type="button" class="qopt-x" data-x="' + (n - 1) + '">×</button>'; box.appendChild(r); r.querySelector('input').focus(); });
  on('qOptList', 'input', syncOpts);
  on('qOptList', 'click', function (e) { var x = e.target.getAttribute && e.target.getAttribute('data-x'); if (x == null) return; e.target.closest('.qopt-row').remove(); syncOpts(); renderOptList(); });
  document.querySelectorAll('input[name="qDispMode"]').forEach(function (r) { r.addEventListener('change', function () { renderQShots(); qedPreview(); }); });
  on('btnQShotAdd', 'click', function () { if (_qShots.length < 5) { _qShots.push({ label: '', refImg: '', refImgData: '' }); renderQShots(); qedPreview(); } });
  on('qDispShots', 'input', function (e) { var i = e.target.getAttribute('data-i'); if (i != null && _qShots[i]) { _qShots[i].label = e.target.value; qedPreview(); } });
  on('qDispShots', 'click', function (e) {
    var x = e.target.getAttribute('data-sx'); if (x != null) { _qShots.splice(Number(x), 1); _qShotAct = -1; renderQShots(); qedPreview(); return; }
    var pc = e.target.closest('.qshot-pic'); if (!pc) return; _qShotAct = Number(pc.getAttribute('data-i')); renderQShots();
    var f = $('qShotFile'); if (!f) { f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.id = 'qShotFile'; f.style.display = 'none'; document.body.appendChild(f); f.addEventListener('change', function () { if (this.files && this.files[0] && _qShotAct > -1) qShotSetPic(_qShotAct, this.files[0]); this.value = ''; }); }
    f.click();
  });
  on('qDispMatch', 'change', qedPreview);
  on('qAiOn', 'change', function () { renderQAi(); qedPreview(); });
  on('btnQAiAdd', 'click', function () { if (_qAi.length < 10) { _qAi.push({ t: '', must: false }); renderQAi(); var ins = document.querySelectorAll('#qAiList .qai-in'); if (ins.length) ins[ins.length - 1].focus(); } });
  on('qAiList', 'input', function (e) { var i = e.target.getAttribute('data-i'); if (i != null && _qAi[i]) _qAi[i].t = e.target.value; });
  on('qAiList', 'click', function (e) { var m = e.target.getAttribute('data-m'), x = e.target.getAttribute('data-ax'); if (m != null) { _qAi[m].must = !_qAi[m].must; renderQAi(); } if (x != null) { _qAi.splice(Number(x), 1); renderQAi(); } });
  on('qAiPass', 'input', function () { $('qAiPassV').textContent = this.value + '%'; });
  ['qLabel', 'qRequired', 'qRemarks', 'qMin', 'qMax', 'qSys', 'qPendArts', 'qHoDept', 'qRefField'].forEach(function (id) { on(id, 'input', qedPreview); on(id, 'change', qedPreview); });
  on('qLabel', 'input', function () { if ($('qHoOn') && $('qHoOn').checked && $('qType').value === 'number' && !readHoWhen().length) qHoUI(); });
  on('qBranchOn', 'change', toggleQBranchUI);
  updateQTypeUI();
  on('btnCancelQEdit', 'click', clearQForm);
  // v27 HO Support
  on('hoSubject', 'change', loadHOIssues);
  on('hoStatusFilter', 'change', paintHOIssueList);
  on('hoAmFilter', 'change', paintHOIssueList);
  on('hoStoreSearch', 'input', paintHOIssueList);
  on('btnAdmHoRefresh', 'click', renderAdminHOIssues);
  on('btnAdmHoXls', 'click', exportAdmHoXls);
  on('btnAdmHoSumXls', 'click', exportAdmHoSumXls);
  on('btnAdmHoSnap', 'click', snapHOSummary);
  on('hoMailRibbon', 'click', toggleHoMailRibbon);
  on('hoMailRibbon', 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleHoMailRibbon(e); } });
  on('admHoSubject', 'change', function () { renderAdminHOIssues(); });
  on('admHoDept', 'change', paintAdminHO);
  on('admHoZfm', 'change', paintAdminHO);
  on('admHoAm', 'change', paintAdminHO);
  on('admHoStatus', 'change', paintAdminHO);
  on('btnAddDept', 'click', addDepartment);
  on('btnSaveHoMails', 'click', function (e) { if (e) e.stopPropagation(); saveHoDeptMails(); });
  on('btnHoPushMail', 'click', function (e) { if (e) e.stopPropagation(); sendHOIssueMails(); });
  wireAi(); wireAlerts(); wireSnapCopy();
  on('picDeptOn', 'change', function () { if ($('picDept')) { $('picDept').style.display = this.checked ? 'block' : 'none'; if (this.checked) fillDeptSelect($('picDept'), $('picDept').value, false); } });
  on('btnQTemplate', 'click', dlOpenTemplate);
  on('btnQImport', 'change', function () { importOpenQs(this.files[0]); });
  on('btnQExport', 'click', exportOpenQs);
  on('btnSPTemplate', 'click', dlSysphyTemplate);
  on('btnHOUp', 'change', function () { onHOUpload(this.files[0]); });
  on('btnRefUp', 'change', function () { onRefUpload(this.files[0]); });
  on('btnRefClear', 'click', function () { _refData = null; if ($('refStatus')) $('refStatus').textContent = ''; renderQRefFieldSelect(); toast('HO record data cleared — save the survey to keep this change'); });
  on('btnSaveSubject', 'click', saveSubject);
  on('btnAddReviewer', 'click', addReviewer);
  on('emailSubjectFilter', 'change', updateEmailFilterBadge);
  on('chkZfmCc', 'change', updateEmailFilterBadge);
  on('btnSendRejects', 'click', sendRejectMails);
  on('btnStoreUp', 'change', function () { _storeMergeMode = false; onStoreUpload(this.files[0]); });
  on('btnStoreMerge', 'change', function () { _storeMergeMode = true; var f = this.files[0]; this.value = ''; onStoreUpload(f); });
  on('btnStoreAdd', 'click', function () { storeFormOpen(''); });
  on('btnStoreExport', 'click', exportStoreMaster);
  on('btnStoreFormSave', 'click', storeFormSave);
  on('btnStoreFormCancel', 'click', storeFormClose);
  on('btnStoreFormClose', 'click', storeFormClose);
  if ($('storeTableWrap')) $('storeTableWrap').addEventListener('click', function (e) { var b = e.target && e.target.closest ? e.target.closest('.js-st-edit') : null; if (b) storeFormOpen(b.getAttribute('data-code')); });
  on('storeSearch', 'input', filterStoreTable);
  on('storeZfm', 'change', filterStoreTable);
  on('storeAm', 'change', filterStoreTable);
  on('storeActive', 'change', filterStoreTable);
  on('btnRetry', 'click', function () { location.reload(); });
  on('btnQCamX', 'click', closeQCam);
  on('btnQCamCancel', 'click', closeQCam);
  on('btnQCamShot', 'click', shootQCam);
  on('btnPrevClose', 'click', function () { $('ovPreview').classList.remove('show'); });
  (function () { var sg = document.getElementById('prevSeg'); if (sg) { var bs = sg.querySelectorAll('.seg-btn'); for (var i = 0; i < bs.length; i++) bs[i].addEventListener('click', function () { setPreviewMode(this.getAttribute('data-pv')); }); } })();
  on('btnDetailClose', 'click', function () { $('ovDetail').classList.remove('show'); });
  on('btnDetailClose2', 'click', function () { $('ovDetail').classList.remove('show'); });
  on('btnHoDrillClose', 'click', closeHoDrill);
  on('btnHoDrillClose2', 'click', closeHoDrill);
  on('btnImgClose', 'click', function () { $('ovImg').classList.remove('show'); });
  on('btnConsentAgree', 'click', function () { acceptConsent(); });
  on('lnkPolicy', 'click', function (e) { e.preventDefault(); openPolicy(); });
  on('btnPolicyClose', 'click', function () { closeOv('ovPolicy'); });
  on('btnPolicyOk', 'click', function () { closeOv('ovPolicy'); });
  on('btnPolicyAccept', 'click', function () { acceptPolicy(); });

  // per-shot sample: add button, file picker, paste into the active shot
  on('btnAddShot', 'click', function () { addShot(); });
  on('shotFileFallback', 'change', function () { handleShotFiles(this.files); this.value = ''; });
  document.addEventListener('paste', function (e) {
    if (S.role !== 'admin') return; var pg = $('pg-subjects'); if (!pg || pg.style.display === 'none') return;
    var items = (e.clipboardData || {}).items || [];
    if ($('newSubjType') && $('newSubjType').value === 'data') {
      /* v41 — image on clipboard → current question's reference picture (Raw Data builder only) */
      if (!$('openBuilder') || $('openBuilder').style.display === 'none') return;
      for (var j = 0; j < items.length; j++) { if (items[j].type && items[j].type.indexOf('image') === 0) { e.preventDefault(); if (_qShotAct > -1 && qDispMulti() && $('qDispWrap').style.display !== 'none') qShotSetPic(_qShotAct, items[j].getAsFile()); else handleQRefFile(items[j].getAsFile()); return; } }
      return;
    }
    if ($('newSubjType') && $('newSubjType').value !== 'pic') return;
    for (var i = 0; i < items.length; i++) { if (items[i].type && items[i].type.indexOf('image') === 0) { var blob = items[i].getAsFile(); blobToImg(blob, function (im) { if (im) { shotFromImg(im); toast('Pasted into shot ' + (_activeShot + 1)); } }); } }
  });

  // v41 — question reference picture box + zoom viewer
  on('qRefDrop', 'click', function () { if (_qRefPic.id || _qRefPic.data) return; $('qRefFile').click(); });
  on('qRefDrop', 'keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !(_qRefPic.id || _qRefPic.data)) { e.preventDefault(); $('qRefFile').click(); } });
  on('qRefDrop', 'dragover', function (e) { e.preventDefault(); this.classList.add('over'); });
  on('qRefDrop', 'dragleave', function () { this.classList.remove('over'); });
  on('qRefDrop', 'drop', function (e) { e.preventDefault(); this.classList.remove('over'); var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) handleQRefFile(f); else toast('Drop an image file saved on your PC (save it first if dragging from a website)'); });
  on('qRefFile', 'change', function () { if (this.files && this.files[0]) handleQRefFile(this.files[0]); this.value = ''; });
  on('btnQRefReplace', 'click', function (e) { e.stopPropagation(); $('qRefFile').click(); });
  on('btnQRefRemove', 'click', function (e) { e.stopPropagation(); setQRefPic(null); });
  wireZoom();

  toggleSubjType(); toggleDataMode(); renderShotRows();
}

function start() {
  try { uiInit(); } catch (e) { console.error('[ui]', e); }
  try { pwaInit(); } catch (e) { console.warn('[pwa]', e); }
  try { wire(); } catch (e) { console.error('[wire]', e); setTimeout(function () { toast('Part of the page did not load (' + (e && e.message) + '). Please reload.'); }, 900); }
  initFirebase(); try { consentGate(); } catch (e) { }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
