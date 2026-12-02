/* Live 3D background for the auth screens: a rotating particle torus-knot plus drifting depth dust, drawn on a plain 2D canvas (no libraries; CSP-safe). */
(() => {
  const host = document.querySelector(".screen"); if (!host) return;
  const cv = document.createElement("canvas"); cv.className = "bg3d"; cv.setAttribute("aria-hidden", "true"); host.prepend(cv);
  const ctx = cv.getContext("2d"); if (!ctx) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, dpr = 1;
  const fit = () => { dpr = Math.min(window.devicePixelRatio || 1, 2); W = host.clientWidth; H = host.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
  fit(); window.addEventListener("resize", fit);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; // seeded: same shape every load
  const knot = [], P = 2, Q = 3;
  for (let i = 0; i < 1500; i++) {
    const t = (i / 1500) * Math.PI * 2, r = Math.cos(Q * t) + 2.1;
    const a = rnd() * Math.PI * 2, b = Math.acos(2 * rnd() - 1), k = 0.2 * Math.cbrt(rnd()); // point inside a thin tube around the curve
    knot.push([r * Math.cos(P * t) + k * Math.sin(b) * Math.cos(a), r * Math.sin(P * t) + k * Math.sin(b) * Math.sin(a), -Math.sin(Q * t) + k * Math.cos(b), t]);
  }
  const dust = Array.from({ length: 90 }, () => [(rnd() - 0.5) * 2.4, (rnd() - 0.5) * 2.4, rnd(), 0.0006 + rnd() * 0.0016]);
  let tx = 0, ty = 0, cx = 0, cy = 0;
  addEventListener("pointermove", (e) => { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; });
  addEventListener("deviceorientation", (e) => { if (e.gamma != null) { tx = Math.max(-1, Math.min(1, e.gamma / 35)); ty = Math.max(-1, Math.min(1, (e.beta - 45) / 35)); } });
  const draw = (ms) => {
    cx += (tx - cx) * 0.05; cy += (ty - cy) * 0.05;
    const t = still ? 0 : ms / 1000, ay = t * 0.28 + cx * 0.9, ax = 0.5 + Math.sin(t * 0.17) * 0.25 + cy * 0.6, sy = Math.sin(ay), cyy = Math.cos(ay), sx = Math.sin(ax), cxx = Math.cos(ax);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = "lighter";
    const unit = Math.min(W, H * 0.8) * 0.14, ox = W * 0.5 + cx * 14, oy = H * 0.3 + cy * 10, F = 7;
    for (const [x, y, z, u] of knot) {
      const x1 = x * cyy + z * sy, z1 = -x * sy + z * cyy, y1 = y * cxx - z1 * sx, z2 = y * sx + z1 * cxx, k = F / (F + z2 + 2);
      const pulse = still ? 1 : 0.75 + 0.25 * Math.sin(t * 1.6 - u * 3), a = Math.max(0.04, Math.min(0.85, 0.32 + z2 * 0.22)) * pulse;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; ctx.beginPath(); ctx.arc(ox + x1 * unit * k, oy + y1 * unit * k, 0.5 + k * 1.15, 0, 6.2832); ctx.fill();
    }
    for (const d of dust) {
      if (!still) { d[2] -= d[3] * 16; if (d[2] < 0) d[2] += 1; }
      const k = 1 / (0.35 + d[2]), px = W * 0.5 + (d[0] + cx * 0.2) * W * 0.32 * k, py = H * 0.5 + (d[1] + cy * 0.2) * H * 0.32 * k, a = (1 - d[2]) * 0.28;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; ctx.beginPath(); ctx.arc(px, py, 0.6 + k * 0.7, 0, 6.2832); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    if (!still) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
})();
