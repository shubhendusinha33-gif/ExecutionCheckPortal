/* Execution Check v1.0 — photo */
'use strict';
/* === 4. QUALITY GATE === */
function imgToCanvas(src, size, cb) { var im = new Image(); im.onload = function () { var c = document.createElement('canvas'); c.width = size; c.height = size; c.getContext('2d').drawImage(im, 0, 0, size, size); cb(c); }; im.onerror = function () { cb(null); }; im.src = src; }
function grayData(ctx, w, h) { var d = ctx.getImageData(0, 0, w, h).data, g = new Float64Array(w * h); for (var i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return g; }
function meanBrightness(g) { var s = 0; for (var i = 0; i < g.length; i++) s += g[i]; return s / g.length; }
function laplacianVar(g, w, h) { var out = [], k = [0, 1, 0, 1, -4, 1, 0, 1, 0]; for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) { var s = 0, idx = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { s += g[(y + dy) * w + (x + dx)] * k[idx++]; } out.push(s); } var m = 0, i; for (i = 0; i < out.length; i++) m += out[i]; m /= out.length; var v = 0; for (i = 0; i < out.length; i++) v += (out[i] - m) * (out[i] - m); return v / out.length; }
/* === Discriminating image match — v18 ===
   v17 problem (FALSE POSITIVES: laptop photo passed against a jeans-table sample):
     1) Colour score = Pearson on 24 MARGINAL per-channel bins. Any two photos under
        the same store lighting produce smooth mid-heavy histograms → correlation
        0.7–0.9 even for totally unrelated scenes. With 0.55 weight, colour alone
        could carry an unrelated photo over the line.
     2) sim = 100*raw^0.62 boost: raw of just 0.44 already maps to 60% = pass.
     3) shiftPearson max-over-9-shifts inflates the random baseline of the 10x10 grid.
   v18 fix (same prepCanvas normalisation, three INDEPENDENT signals + veto):
     • struct  — 10x10 grey shiftPearson (unchanged, weight down to 0.30)
     • shape   — NEW mini-HOG: 4x4 cells x 6 edge-orientation bins on 64x64 grey,
                 magnitude-weighted, per-cell L2-normalised. A laptop (hard
                 rectangles) vs folded denim (soft diagonal texture) score near zero.
     • colour  — NEW joint 4x4x4 RGB histogram compared by INTERSECTION (0..1,
                 honest — unrelated palettes land 0.2–0.45, not 0.8 like Pearson).
     raw = 0.30*struct + 0.40*shape + 0.30*colour, sim = 100*raw^0.7,
     plus a VETO: shape<0.30 AND struct<0.25 → sim capped at 40 (a colour
     coincidence can never pass on its own).
   Genuine re-shots of the same display land ~65-85%; unrelated scenes <50%. */
/* === v15 notes (kept for history) ===
   v14 problem (false negatives, ~59% on a genuine re-shot of the SAME scene):
     1) imgToCanvas STRETCHED every photo into a square. Live captures are tall
        phone portraits; the reference may be a different crop/zoom, so the same
        scene landed in different cells of the grid → structure correlation collapsed.
     2) The live capture carries our own GPS/timestamp watermark band at the
        BOTTOM. The reference has none. Those bottom rows never matched → it
        dragged BOTH the structure grid and the colour histogram down.
     3) A rigid 12x12 grid with no spatial tolerance punished any pan/zoom/angle
        jitter, so genuine re-shots sat right on the 60% knife-edge and flip-flopped.
   v15 fix — prepCanvas() normalises every image the SAME way before scoring:
     • trims the bottom ~11% (kills the watermark band; harmless on clean samples),
     • centre-crops to a square of the usable area (aspect-preserving — no stretch),
     so the same display always maps to the same cells. shiftPearson() then allows
     a ±1-cell translation so small pan/zoom/angle no longer decorrelates a true match.
   imgToCanvas (used by the brightness/blur gate) is left untouched. */
function prepCanvas(src, n, cb) {
  var im = new Image();
  im.onload = function () {
    var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!iw || !ih) { cb(null); return; }
    var botCut = Math.round(ih * 0.11);          // drop GPS/timestamp watermark band
    var uw = iw, uh = Math.max(1, ih - botCut);
    var side = Math.min(uw, uh);                  // centre square of the usable area
    var sx = (uw - side) / 2, sy = (uh - side) / 2;
    var c = document.createElement('canvas'); c.width = n; c.height = n;
    try { c.getContext('2d').drawImage(im, sx, sy, side, side, 0, 0, n, n); } catch (e) { cb(null); return; }
    cb(c);
  };
  im.onerror = function () { cb(null); };
  im.src = src;
}
function gridGray(src, n, cb) { prepCanvas(src, n, function (c) { if (!c) { cb(null); return; } var d = c.getContext('2d').getImageData(0, 0, n, n).data, g = new Float64Array(n * n); for (var i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; cb(g); }); }
/* v18: mini-HOG shape descriptor — 4x4 spatial cells x 6 unsigned edge-orientation bins on a 64x64 grey image */
function hogDesc(src, cb) {
  prepCanvas(src, 64, function (c) {
    if (!c) { cb(null); return; }
    var d = c.getContext('2d').getImageData(0, 0, 64, 64).data, g = new Float64Array(64 * 64);
    for (var i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    var BINS = 6, CELLS = 4, desc = new Float64Array(CELLS * CELLS * BINS);
    for (var y = 1; y < 63; y++) {
      for (var x = 1; x < 63; x++) {
        var gx = g[y * 64 + x + 1] - g[y * 64 + x - 1];
        var gy = g[(y + 1) * 64 + x] - g[(y - 1) * 64 + x];
        var mag = Math.sqrt(gx * gx + gy * gy);
        if (mag < 4) continue;                                   // skip sensor noise on flat areas
        var ang = Math.atan2(gy, gx); if (ang < 0) ang += Math.PI; // unsigned 0..PI (edge direction, not polarity)
        var b = Math.floor(ang / Math.PI * BINS); if (b >= BINS) b = BINS - 1;
        var cy = Math.floor(y / 64 * CELLS), cx = Math.floor(x / 64 * CELLS);
        desc[(cy * CELLS + cx) * BINS + b] += mag;
      }
    }
    for (var cI = 0; cI < CELLS * CELLS; cI++) {                 // per-cell L2 norm: lighting/contrast invariant
      var s = 0, k;
      for (k = 0; k < BINS; k++) { var v = desc[cI * BINS + k]; s += v * v; }
      s = Math.sqrt(s) || 1;
      for (k = 0; k < BINS; k++) desc[cI * BINS + k] /= s;
    }
    cb(desc);
  });
}
/* v18: joint 4x4x4 RGB histogram (64 bins) — discriminates palettes the marginal histogram blurred together */
function colorHist3D(src, cb) { prepCanvas(src, 48, function (c) { if (!c) { cb(null); return; } var d = c.getContext('2d').getImageData(0, 0, 48, 48).data, h = new Float64Array(64); for (var i = 0; i < d.length; i += 4) { h[((d[i] >> 6) << 4) | ((d[i + 1] >> 6) << 2) | (d[i + 2] >> 6)] += 1; } var n = d.length / 4; for (var k = 0; k < 64; k++) h[k] /= n; cb(h); }); }
function histIntersect(a, b) { var s = 0, n = Math.min(a.length, b.length); for (var i = 0; i < n; i++) s += Math.min(a[i], b[i]); return s; }
/* v18: gather all three descriptors for one image */
function descriptors(src, cb) { gridGray(src, 10, function (grid) { hogDesc(src, function (hog) { colorHist3D(src, function (hist) { cb((grid && hog && hist) ? { grid: grid, hog: hog, hist: hist } : null); }); }); }); }
function pearson(a, b) { var n = Math.min(a.length, b.length), ma = 0, mb = 0, i; for (i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; var sa = 0, sb = 0, sab = 0; for (i = 0; i < n; i++) { var da = a[i] - ma, db = b[i] - mb; sa += da * da; sb += db * db; sab += da * db; } if (sa <= 0 || sb <= 0) return 0; return sab / Math.sqrt(sa * sb); }
/* structure correlation that tolerates a ±1-cell shift (pan/zoom/angle jitter) */
function shiftPearson(a, b, n) { var best = -1; for (var dy = -1; dy <= 1; dy++) { for (var dx = -1; dx <= 1; dx++) { var va = [], vb = []; for (var y = 1; y < n - 1; y++) { for (var x = 1; x < n - 1; x++) { va.push(a[y * n + x]); vb.push(b[(y + dy) * n + (x + dx)]); } } var p = pearson(va, vb); if (p > best) best = p; } } return best; }
function runGate(picURL, sampleURLs, cb) {
  var thr = cfgThr();
  imgToCanvas(picURL, 200, function (c) {
    if (!c) { cb({ pass: false, score: 0, reasons: ['Could not read the photo'] }); return; }
    var ctx = c.getContext('2d'), g = grayData(ctx, 200, 200), bright = meanBrightness(g), blur = laplacianVar(g, 200, 200), reasons = [], hard = false;
    if (bright < 45) { reasons.push('Photo too dark'); hard = true; } else if (bright > 225) { reasons.push('Photo over-exposed'); hard = true; }
    if (blur < 60) { reasons.push('Photo is blurry — hold steady'); hard = true; }
    descriptors(picURL, function (pD) {
        if (!sampleURLs || !sampleURLs.length || !pD) { var ok0 = !hard; cb({ pass: ok0, score: ok0 ? 100 : 0, reasons: ok0 ? [] : reasons }); return; }
        var best = 0, done = 0, got = 0;
        sampleURLs.forEach(function (su) {
          descriptors(su, function (sD) {
              var sim = 0, any = false;
              if (sD) {
                // v18: three INDEPENDENT signals on the SAME watermark-trimmed centre square:
                //   struct — 10x10 greyscale layout, ±1-cell shift-tolerant (absorbs pan/zoom/angle)
                //   shape  — mini-HOG edge orientations (what OBJECTS are in frame; laptop vs denim ≈ 0)
                //   colour — joint 4x4x4 RGB intersection (honest 0..1; unrelated palettes stay low)
                var struct = shiftPearson(pD.grid, sD.grid, 10); if (struct < 0) struct = 0;
                var shape = pearson(pD.hog, sD.hog); if (shape < 0) shape = 0;
                var color = histIntersect(pD.hist, sD.hist); if (color < 0) color = 0;
                var raw = 0.30 * struct + 0.40 * shape + 0.30 * color;
                sim = 100 * Math.pow(raw, 0.7);                    // genuine re-shots ~65-85%; unrelated <50%
                if (shape < 0.30 && struct < 0.25) sim = Math.min(sim, 40); // VETO: colour coincidence alone can never pass
                any = true;
              }
              if (any) got++;
              if (sim > best) best = sim;
              done++; if (done === sampleURLs.length) finish(Math.round(best), got);
          });
        });
        function finish(score, got) {
          var hasSample = !!(sampleURLs && sampleURLs.length);
          // A reference exists but NONE could be read/compared → cannot verify the match.
          // Never fabricate a pass here; a non-verifiable shot must be re-taken (previously this forced score=100 and let anything through).
          if (hasSample && !got) { cb({ pass: false, score: 0, reasons: (hard ? reasons : []).concat(['Could not compare to the reference sample — re-take']) }); return; }
          if (!got) { score = 100; }   // genuinely no sample configured for this shot → nothing to match against
          if (hard) { cb({ pass: false, score: score, reasons: reasons }); return; }
          // Resemblance is now a HARD gate: below threshold = fail (captureExec handles the 4-try flagged override).
          if (hasSample && score < thr) { cb({ pass: false, belowMatch: true, score: score, reasons: ['Photo doesn\'t match the reference — ' + score + '% (need ' + thr + '%)'] }); return; }
          cb({ pass: true, score: score, reasons: [] });
        }
    });
  });
}
