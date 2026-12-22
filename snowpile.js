/*! snowpile | MIT License | https://github.com/Jayasurya-JK/snowpile */

/**
 * Falling snow that piles up on your elements and turns into snowballs
 * when the pointer sweeps through it.
 * See README.md for all options. Returns { stop, clear, pause, resume }.
 */
export function startSnow(options = {}) {
  const {
    container = typeof document === 'undefined' ? null : document.body,
    surfaces = '[data-snow]',
    count = 70, speed = 0.8, color = '245,248,255',
    maxDepth = 9, pileRate = 1, snowballs = true, zIndex = 9999,
    respectReducedMotion = true,
  } = options;

  const noop = { stop() {}, clear() {}, pause() {}, resume() {} };
  // Safe to call during server-side rendering
  if (typeof window === 'undefined' || !container) return noop;
  if (respectReducedMotion && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return noop;

  const full = container === document.body;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: full ? 'fixed' : 'absolute', top: '0', left: '0',
    width: '100%', height: '100%', pointerEvents: 'none', zIndex: String(zIndex),
  });
  if (!full && getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const STEP = 3;            // width of one pile column, px
  const piles = new Map();   // element -> snow depth per column
  const balls = [], puffs = [];
  let ledges = [], w = 0, h = 0, frame = 0, last = performance.now(), ball = null;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const newFlake = (y) => {
    const r = Math.random() * 2.2 + 1;
    return { x: Math.random() * w, y, r, fall: 14 + r * 18, phase: Math.random() * 6.28, alpha: Math.random() * 0.35 + 0.4 };
  };
  const flakes = Array.from({ length: count }, () => newFlake(Math.random() * h));

  // Which elements collect snow. Re-scanned twice a second to pick up new ones.
  let targets = [], scanned = -Infinity;
  function scan() {
    targets = [...container.querySelectorAll(surfaces)].map((el) => {
      const clips = []; // scrolling or clipping parents
      for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        if (getComputedStyle(p).overflowY !== 'visible') clips.push(p);
      }
      return { el, clips };
    });
    for (const el of piles.keys()) if (!el.isConnected) piles.delete(el);
  }

  // Keep the snow that is already there when an element changes width
  function resample(old, n) {
    const next = new Float32Array(n);
    if (old) for (let i = 0; i < n; i++) next[i] = old[Math.floor((i * old.length) / n)];
    return next;
  }

  // Where those elements are right now (handles scroll and resize)
  function findLedges(now) {
    if (now - scanned > 500) { scan(); scanned = now; }
    const origin = canvas.getBoundingClientRect();
    ledges = [];
    for (const { el, clips } of targets) {
      const b = el.getBoundingClientRect();
      if (!el.isConnected || b.width < STEP || b.height === 0) continue;
      // Skip elements scrolled out of view
      const hidden = clips.some((p) => {
        const c = p.getBoundingClientRect();
        return b.top < c.top || b.top > c.bottom;
      });
      if (hidden) continue;
      const n = Math.floor(b.width / STEP);
      let depth = piles.get(el);
      if (!depth || depth.length !== n) piles.set(el, (depth = resample(depth, n)));
      ledges.push({ x: b.left - origin.left, y: b.top - origin.top, depth });
    }
  }

  function deposit(ledge, i, amount) {
    const d = ledge.depth;
    for (let k = -3; k <= 3; k++) {
      const j = i + k;
      if (j < 0 || j >= d.length) continue;
      const edge = Math.min(1, (Math.min(j, d.length - 1 - j) + 1) / 6); // rounded ends
      d[j] = Math.min(maxDepth * edge, d[j] + amount * (1 - Math.abs(k) / 4));
    }
  }

  // Returns the ledge hit by something moving from y0 down to y1 at x
  function landing(x, y0, y1) {
    for (const l of ledges) {
      const i = Math.floor((x - l.x) / STEP);
      if (i < 0 || i >= l.depth.length) continue;
      const top = l.y - l.depth[i];
      if (y0 <= top && y1 >= top) return { l, i };
    }
    return null;
  }

  function splat(x, y, r) {
    for (let k = 0; k < r * 3; k++) {
      puffs.push({ x, y, vx: (Math.random() - 0.5) * 180, vy: -Math.random() * 130, r: Math.random() * 2 + 1, life: 0.7 });
    }
  }

  function release() {
    if (ball) { balls.push(ball); ball = null; }
  }

  let px = null, py = null, lastMove = 0;
  function onMove(e) {
    const origin = canvas.getBoundingClientRect();
    const x = e.clientX - origin.left, y = e.clientY - origin.top;
    const vx = px === null ? 0 : x - px;
    let scooped = 0;
    for (const l of ledges) {
      if (y < l.y - maxDepth - 14 || y > l.y + 10) continue;
      const from = Math.max(0, Math.floor((x - 14 - l.x) / STEP));
      const to = Math.min(l.depth.length - 1, Math.floor((x + 14 - l.x) / STEP));
      for (let i = from; i <= to; i++) { scooped += l.depth[i]; l.depth[i] = 0; }
    }
    if (scooped > 0) {
      if (!ball) ball = { x, y, r: 3, vx: 0, vy: 0 };
      ball.r = Math.min(16, Math.sqrt(ball.r * ball.r + scooped * 0.25));
      lastMove = performance.now();
    }
    if (ball) {
      ball.x = x; ball.y = y;
      ball.vx = Math.max(-250, Math.min(250, vx * 12));
      if (ball.r >= 16 || scooped === 0) release(); // full, or off the pile
    }
    px = x; py = y;
  }
  if (snowballs) window.addEventListener('pointermove', onMove, { passive: true });

  function dot(x, y, r, alpha) {
    ctx.fillStyle = `rgba(${color},${alpha})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  function draw(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    findLedges(now);
    if (ball && now - lastMove > 150) release(); // mouse stopped
    ctx.clearRect(0, 0, w, h);

    for (const f of flakes) {
      const before = f.y;
      f.y += f.fall * speed * dt;
      f.phase += dt;
      f.x += Math.sin(f.phase) * 15 * dt;
      const hit = landing(f.x, before, f.y);
      if (hit) { deposit(hit.l, hit.i, f.r * pileRate); Object.assign(f, newFlake(-5)); }
      else if (f.y > h + f.r) Object.assign(f, newFlake(-f.r));
      dot(f.x, f.y, f.r, f.alpha);
    }

    for (const l of ledges) {
      const d = l.depth;
      for (let i = 1; i < d.length - 1; i++) d[i] += ((d[i - 1] + d[i + 1]) / 2 - d[i]) * 0.05; // settle
      ctx.fillStyle = `rgb(${color})`;
      ctx.beginPath(); ctx.moveTo(l.x, l.y + 1);
      d.forEach((v, i) => ctx.lineTo(l.x + i * STEP + STEP / 2, l.y - v));
      ctx.lineTo(l.x + d.length * STEP, l.y + 1); ctx.fill();
    }

    if (ball) dot(ball.x, ball.y, ball.r, 1);
    for (let k = balls.length - 1; k >= 0; k--) {
      const b = balls[k], before = b.y + b.r;
      b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const hit = b.vy > 60 ? landing(b.x, before, b.y + b.r) : null;
      if (hit || b.y + b.r >= h) {
        if (hit) deposit(hit.l, hit.i, b.r * 0.6);
        splat(b.x, hit ? hit.l.y - hit.l.depth[hit.i] : h, b.r);
        balls.splice(k, 1);
      } else dot(b.x, b.y, b.r, 1);
    }
    for (let k = puffs.length - 1; k >= 0; k--) {
      const p = puffs[k];
      p.life -= dt; p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) puffs.splice(k, 1); else dot(p.x, p.y, p.r, p.life / 0.7);
    }
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  let running = true, stopped = false;

  return {
    pause() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(frame);
    },
    resume() {
      if (running || stopped) return;
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    },
    clear() {
      piles.forEach((depth) => depth.fill(0));
      balls.length = 0; puffs.length = 0; ball = null;
    },
    stop() {
      stopped = true; running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.remove();
      piles.clear();
    },
  };
}
