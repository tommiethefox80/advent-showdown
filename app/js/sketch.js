// Sketch It: shared by the TV and the phones.
// A drawing is a list of strokes {c: colour index, w: width index, p: points}.
// Points are packed 4 characters each (x and y on a 0–4095 grid) to keep messages small.
(function () {
  const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  const PAL = ['#111111', '#e11d48', '#16a34a', '#2563eb', '#92400e', '#f59e0b', '#9ca3af', '#ffffff'];
  const WID = [8, 18, 40];          // on a 1000-wide canvas
  const MAXPTS = 6000;              // per drawing
  const enc = n => { n = Math.max(0, Math.min(4095, n | 0)); return A[n >> 6] + A[n & 63]; };
  const dec = (s, i) => (A.indexOf(s[i]) << 6) | A.indexOf(s[i + 1]);
  const count = s => (s || []).reduce((a, x) => a + ((x.p || '').length / 4 | 0), 0);
  // Paint strokes onto a square canvas; upto = how many points to show (for the replay)
  function draw(ctx, strokes, size, upto) {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const k = size / 4096; let left = upto == null ? Infinity : upto;
    for (const st of strokes || []) {
      if (left <= 0) break;
      const p = st.p || '', n = p.length / 4 | 0;
      ctx.strokeStyle = PAL[st.c] || PAL[0]; ctx.lineWidth = (WID[st.w] || WID[0]) * size / 1000;
      ctx.beginPath();
      for (let i = 0; i < n && left > 0; i++, left--) {
        const x = dec(p, i * 4) * k, y = dec(p, i * 4 + 2) * k;
        if (i === 0) { ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y); } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  // Check a drawing that arrived over the network
  function clean(s) {
    if (!Array.isArray(s)) return [];
    let pts = 0; const out = [];
    for (const st of s.slice(0, 800)) {
      if (!st || typeof st.p !== 'string') continue;
      let p = st.p.replace(/[^0-9A-Za-z_-]/g, ''); p = p.slice(0, p.length - (p.length % 4));
      if (!p) continue;
      const n = p.length / 4; if (pts + n > MAXPTS) break; pts += n;
      out.push({ c: Math.max(0, Math.min(PAL.length - 1, st.c | 0)), w: Math.max(0, Math.min(WID.length - 1, st.w | 0)), p });
    }
    return out;
  }
  // Replay a drawing on a canvas over ms milliseconds
  function replay(cv, strokes, ms) {
    const ctx = cv.getContext('2d'), size = cv.width, total = count(strokes), t0 = performance.now();
    const f = () => { if (!cv.isConnected) return; const k = Math.min(1, (performance.now() - t0) / (ms || 2500)); draw(ctx, strokes, size, Math.ceil(total * k)); if (k < 1) requestAnimationFrame(f); };
    f();
  }
  window.SK_ = { PAL, WID, MAXPTS, enc, dec, draw, clean, count, replay };
})();
