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
    count = 70, speed = 0.8, color = '234,234,232',
    maxDepth = 11, pileRate = 1, snowballs = true, zIndex = 9999,
    respectReducedMotion = true, snowman = '[data-snowman]',
  } = options;

  const noop = { stop() {}, clear() {}, pause() {}, resume() {}, showSnowman() {} };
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

  // A slightly darker, bluer version of the snow colour, for shading
  const tint = color.split(',').map((v, i) => Math.round(v * [0.86, 0.87, 0.89][i])).join(',');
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

  const speck = document.createElement('canvas');
  speck.width = speck.height = 64;
  const sctx = speck.getContext('2d');
  for (let i = 0; i < 420; i++) {
    sctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.7)' : 'rgba(120,125,135,0.16)';
    sctx.fillRect(Math.random() * 64, Math.random() * 64, 1, 1);
  }
  const grain = ctx.createPattern(speck, 'repeat');

  const newFlake = (y) => {
    const r = Math.random() * 1.3 + 0.7;
    return { x: Math.random() * w, y, r, fall: 14 + r * 18, phase: Math.random() * 6.28, alpha: Math.random() * 0.3 + 0.3 };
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
      return { el, clips, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 };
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
    for (const { el, clips, radius } of targets) {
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
      // How far the edge curves down at each column, so snow hugs rounded corners
      const r = Math.min(radius, b.width / 2, b.height / 2);
      const drop = Float32Array.from({ length: n }, (_, i) => {
        const fromEnd = Math.min((i + 0.5) * STEP, b.width - (i + 0.5) * STEP);
        return fromEnd >= r ? 0 : (r - Math.sqrt(r * r - (r - fromEnd) ** 2)) * 0.7;
      });
      ledges.push({ el, x: b.left - origin.left, y: b.top - origin.top, width: b.width, depth, drop });
    }
  }

  // Tallest the snow can get at a column: gentle drifts, rounded off at both ends
  function limit(j, n) {
    const x = j * STEP;
    const drift = 0.74 + 0.17 * Math.sin(x * 0.045) + 0.09 * Math.sin(x * 0.13 + 2);
    const end = Math.min(1, (Math.min(j, n - 1 - j) + 0.5) * STEP / 16);
    return maxDepth * drift * Math.sqrt(end);
  }

  function deposit(ledge, i, amount) {
    const d = ledge.depth;
    for (let k = -3; k <= 3; k++) {
      const j = i + k;
      if (j < 0 || j >= d.length) continue;
      d[j] = Math.min(limit(j, d.length), d[j] + amount * (1 - Math.abs(k) / 4));
    }
  }

  // Returns the ledge hit by something moving from y0 down to y1 at x
  function landing(x, y0, y1) {
    for (const l of ledges) {
      const i = Math.floor((x - l.x) / STEP);
      if (i < 0 || i >= l.depth.length) continue;
      const top = l.y + l.drop[i] - l.depth[i];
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

  // The snowman stands on the element that matches the `snowman` selector
  const MAN_W = 56, MAN_H = 72;
  let man = null, dismissed = false, manX = null, manY = null, pointerX = null, hovering = false;

  function createSnowman() {
    const box = document.createElement('div');
    Object.assign(box.style, {
      position: full ? 'fixed' : 'absolute', left: '0', top: '0',
      width: `${MAN_W}px`, height: `${MAN_H}px`, zIndex: String(zIndex + 1), display: 'none',
    });
    box.innerHTML = `
      <svg viewBox="0 0 56 72" width="56" height="72" aria-hidden="true" style="display:block;overflow:visible;transform-origin:50% 100%">
        <path d="M13 43 2 34M6 37l-1-6M43 43l11-9M50 37l1-6" stroke="#8a6a52" stroke-width="2" stroke-linecap="round" fill="none"/>
        <circle cx="28" cy="54" r="18" fill="rgb(${color})"/>
        <circle cx="28" cy="28" r="12.5" fill="rgb(${color})"/>
        <path d="M16.5 21q1.5-13 11.500-13t11.500 13z" fill="#3f6fb5"/>
        <rect x="15" y="18.500" width="26" height="5" rx="2.500" fill="#5b8bd0"/>
        <circle cx="28" cy="7" r="3.500" fill="#fff"/>
        <g data-eyes fill="#23252b"><circle cx="23.500" cy="28" r="1.700"/><circle cx="32.500" cy="28" r="1.700"/></g>
        <path d="M28 31.500l10 2.500-10 1.800z" fill="#e8892b"/>
        <path d="M17 37q11 6 22 0l1 5q-12 7-24 0z" fill="#2f8f6b"/>
        <path d="M21 42l-3 14 6 1 2-13z" fill="#2f8f6b"/>
        <circle cx="30" cy="51" r="1.800" fill="#23252b"/><circle cx="30" cy="59" r="1.800" fill="#23252b"/>
        <path d="M-10 72q9-10 21-7 8-5 18-2 11-4 19 2 11-1 18 7z" fill="rgb(${color})"/>
      </svg>
      <button type="button" aria-label="Remove snowman" title="Remove snowman">&times;</button>`;
    const close = box.querySelector('button');
    Object.assign(close.style, {
      position: 'absolute', top: '-8px', right: '-8px', width: '22px', height: '22px', padding: '0',
      border: '0', borderRadius: '50%', background: '#2b2b2b', color: '#fff',
      font: '16px/22px system-ui,sans-serif', cursor: 'pointer', opacity: '0',
      boxShadow: '0 0 0 1px rgba(255,255,255,0.35)',
    });
    const show = (on) => { hovering = on; close.style.opacity = on ? '1' : '0'; };
    box.addEventListener('pointerenter', () => show(true));
    box.addEventListener('pointerleave', () => show(false));
    box.addEventListener('pointerdown', () => show(true)); // touch screens
    close.addEventListener('focus', () => show(true));     // keyboard
    close.addEventListener('blur', () => show(false));
    close.addEventListener('click', () => {
      dismissed = true; box.remove(); man = null;
      container.dispatchEvent(new CustomEvent('snowman-close', { bubbles: true }));
    });
    container.appendChild(box);
    return box;
  }

  function snowmanLedge() {
    return !dismissed && snowman ? ledges.find((l) => l.el.matches(snowman)) : undefined;
  }

  function moveSnowman(dt) {
    const l = snowmanLedge();
    if (!l) { if (man) man.style.display = 'none'; return; }
    if (!man) man = createSnowman();
    const min = MAN_W / 2, max = Math.max(min, l.width - MAN_W / 2);
    if (manX === null) manX = min + (max - min) * 0.82;
    // Slide towards the pointer, but hold still once it is close enough to click
    let step = 0;
    if (!hovering && pointerX !== null) {
      const gap = Math.max(min, Math.min(max, pointerX - l.x)) - manX;
      if (Math.abs(gap) > 40) step = Math.sign(gap) * Math.min(Math.abs(gap) - 40, 70 * dt);
    }
    manX = Math.max(min, Math.min(max, manX + step));
    const i = Math.min(l.depth.length - 1, Math.floor(manX / STEP));
    const left = l.x + manX - MAN_W / 2;
    const top = l.y + l.drop[i] - l.depth[i] * 0.6 - MAN_H + 3;
    // Ease up and down with the snow, and hold perfectly still while hovered
    manY = manY === null || Math.abs(top - manY) > 40 ? top : manY + (top - manY) * Math.min(1, dt * 4);
    man.style.display = 'block';
    if (!hovering) man.style.transform = `translate(${Math.round(left)}px, ${Math.round(manY)}px)`;
    const svg = man.firstElementChild;
    svg.style.transform = step ? `rotate(${Math.sin(performance.now() / 90) * 5}deg)` : ''; // waddle
    const look = pointerX === null ? 0 : Math.max(-2, Math.min(2, (pointerX - l.x - manX) / 40));
    svg.querySelector('[data-eyes]').setAttribute('transform', `translate(${look} 0)`);
  }

  let px = null, py = null, lastMove = 0;
  function onMove(e) {
    const origin = canvas.getBoundingClientRect();
    const x = e.clientX - origin.left, y = e.clientY - origin.top;
    pointerX = x;
    const vx = px === null ? 0 : x - px;
    let scooped = 0;
    for (const l of snowballs ? ledges : []) {
      if (y < l.y - maxDepth - 14 || y > l.y + 14) continue;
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
  window.addEventListener('pointermove', onMove, { passive: true });

  function dot(x, y, r, alpha) {
    ctx.fillStyle = `rgba(${color},${alpha})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Smooth curve through the points (the path continues from where it is)
  function curve(points) {
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i], [nx, ny] = points[i + 1];
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.lineTo(...points[points.length - 1]);
  }

  function drawPile({ x, y, width, depth, drop }) {
    const n = depth.length;
    let start = 0;
    while (start < n) { // one shape for each unbroken patch of snow
      if (depth[start] < 0.4) { start++; continue; }
      let end = start;
      while (end < n && depth[end] >= 0.4) end++;
      const top = [], base = [];
      const left = start === 0 ? x : x + start * STEP;
      const right = end === n ? x + width : x + end * STEP;
      top.push([left, y + drop[start] + 1]);
      for (let i = start; i < end; i++) {
        const cx = x + i * STEP + STEP / 2;
        top.push([cx, y + drop[i] - depth[i]]);
        base.push([cx, y + drop[i] + 1.5]);
      }
      top.push([right, y + drop[end - 1] + 1]);
      base.push([right, y + drop[end - 1] + 1]);
      base.unshift([left, y + drop[start] + 1]);

      const shade = ctx.createLinearGradient(0, y - maxDepth, 0, y + 4);
      shade.addColorStop(0, `rgb(${color})`);
      shade.addColorStop(0.55, `rgb(${color})`);
      shade.addColorStop(1, `rgb(${tint})`);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(...top[0]);
      curve(top);
      curve(base.reverse());
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = grain;
      ctx.fill(); // fine speckle, like real snow
      ctx.restore();
      start = end;
    }
  }

  function ballShape(b) {
    const g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
    g.addColorStop(0, `rgb(${color})`);
    g.addColorStop(0.6, `rgb(${color})`);
    g.addColorStop(1, `rgb(${tint})`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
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
      if (hit) { deposit(hit.l, hit.i, f.r * 1.5 * pileRate); Object.assign(f, newFlake(-5)); }
      else if (f.y > h + f.r) Object.assign(f, newFlake(-f.r));
      dot(f.x, f.y, f.r, f.alpha);
    }

    for (const l of ledges) {
      const d = l.depth;
      for (let i = 1; i < d.length - 1; i++) d[i] += ((d[i - 1] + d[i + 1]) / 2 - d[i]) * 0.05; // settle
      drawPile(l);
    }

    moveSnowman(dt);
    if (ball) ballShape(ball);
    for (let k = balls.length - 1; k >= 0; k--) {
      const b = balls[k], before = b.y + b.r;
      b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const hit = b.vy > 60 ? landing(b.x, before, b.y + b.r) : null;
      if (hit || b.y + b.r >= h) {
        if (hit) deposit(hit.l, hit.i, b.r * 0.6);
        splat(b.x, hit ? hit.l.y + hit.l.drop[hit.i] - hit.l.depth[hit.i] : h, b.r);
        balls.splice(k, 1);
      } else ballShape(b);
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
    showSnowman() { dismissed = false; },
    stop() {
      stopped = true; running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.remove();
      man?.remove();
      piles.clear();
    },
  };
}
