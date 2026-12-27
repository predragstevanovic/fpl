const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

/* Countdown to this gameweek, or to the next one once the deadline has passed. */
function countdown() {
  const clock = $('clock');
  const digits = $('digits');
  if (!clock || !digits) return;
  const gw = Number(clock.dataset.gw);
  const deadlines: { gw: number; at: string }[] = JSON.parse(clock.dataset.deadlines ?? '[]');
  const format = new Intl.DateTimeFormat('sr-Latn-RS', {
    timeZone: 'Europe/Belgrade', weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const tick = () => {
    const next = deadlines.find((d) => (d.gw === gw || (d.gw > gw && 'current' in clock.dataset)) && Date.parse(d.at) > Date.now());
    digits.hidden = !next;
    if (!next) return;
    if (next.gw !== gw) {
      $('clock-label')!.textContent = `Rok za GW${gw} je prošao, čeka se video za GW${next.gw}. Deadline`;
      $('clock-date')!.textContent = format.format(new Date(next.at));
    }
    const s = Math.floor((Date.parse(next.at) - Date.now()) / 1000);
    const parts: [number, string][] = [[Math.floor(s / 86400), 'd'], [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'm'], [s % 60, 's']];
    digits.innerHTML = parts.map(([n, u]) => `${String(n).padStart(2, '0')}<small>${u}</small>`).join('');
  };
  tick();
  setInterval(tick, 1000);
}

function countUp(el: HTMLElement) {
  const end = Number(el.dataset.count);
  const suffix = el.dataset.suffix ?? '';
  const start = performance.now();
  let done = false;
  // Frames may be throttled (previews, background tabs); never leave a wrong number on screen.
  setTimeout(() => { done = true; el.textContent = end + suffix; }, 950);
  const step = (t: number) => {
    if (done) return;
    const k = Math.min(1, Math.max(0, (t - start) / 900));
    el.textContent = Math.round(end * (1 - (1 - k) ** 4)) + suffix;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Runs draw() on every frame, only while the canvas is on screen. */
function animate(canvas: HTMLCanvasElement, draw: (c: CanvasRenderingContext2D, w: number, h: number, t: number) => void) {
  const c = canvas.getContext('2d');
  if (!c) return;
  let on = false;
  let w = 0;
  let h = 0;
  new ResizeObserver(() => {
    const d = Math.min(devicePixelRatio, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * d;
    canvas.height = h * d;
    c.setTransform(d, 0, 0, d, 0, 0);
  }).observe(canvas);
  const frame = (t: number) => {
    if (!on) return;
    c.clearRect(0, 0, w, h);
    draw(c, w, h, t);
    requestAnimationFrame(frame);
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting === on) return;
    on = e.isIntersecting;
    if (on) requestAnimationFrame(frame);
  }).observe(canvas);
}

/* Camera flashes in the dark stands. */
function crowd(canvas: HTMLCanvasElement) {
  const seats = Array.from({ length: innerWidth < 700 ? 130 : 320 }, () => ({
    x: Math.random(), y: Math.random(), phase: Math.random() * 9000, every: 2500 + Math.random() * 9000,
  }));
  animate(canvas, (c, w, h, t) => {
    for (const s of seats) {
      const k = ((t + s.phase) % s.every) / 260;
      const flash = k < 1 ? 1 - k : 0;
      c.fillStyle = `rgb(235 245 255 / ${0.1 + flash * 0.9})`;
      c.beginPath();
      c.arc(s.x * w, h * (0.12 + s.y * 0.75), 0.8 + flash * 2.6, 0, 7);
      c.fill();
    }
  });
}

/* Particles leave the sold player red and reach the bought player green. */
function flow(canvas: HTMLCanvasElement, duel: HTMLElement) {
  const [from, to] = [...duel.querySelectorAll<HTMLElement>('.card')];
  const bits = Array.from({ length: innerWidth < 700 ? 90 : 220 }, () => ({
    k: Math.random(), v: 0.0022 + Math.random() * 0.005, lane: Math.random() * 2 - 1, size: 0.8 + Math.random() * 2.2,
  }));
  animate(canvas, (c, _w, h) => {
    const x0 = from.offsetLeft + from.offsetWidth - 6;
    const x1 = to.offsetLeft + 6;
    c.globalCompositeOperation = 'lighter';
    for (const b of bits) {
      b.k += b.v;
      if (b.k > 1) b.k = 0;
      const e = b.k * b.k * (3 - 2 * b.k);
      const x = x0 + (x1 - x0) * e;
      const y = h / 2 + b.lane * h * 0.36 * (1 - 0.82 * Math.sin(Math.PI * e));
      const mix = (a: number, z: number) => Math.round(a + (z - a) * e);
      c.fillStyle = `rgb(${mix(255, 61)} ${mix(84, 255)} ${mix(104, 158)} / ${Math.sin(Math.PI * b.k)})`;
      c.fillRect(x, y, b.size * 5, b.size);
    }
    c.globalCompositeOperation = 'source-over';
  });
}

function tilt(pitch: HTMLElement) {
  const set = (x: number, y: number) => {
    pitch.style.setProperty('--ry', `${x * 9}deg`);
    pitch.style.setProperty('--rx', `${y * 9}deg`);
  };
  pitch.addEventListener('pointermove', (e) => {
    const r = pitch.getBoundingClientRect();
    set((e.clientX - r.left) / r.width - 0.5, 0.5 - (e.clientY - r.top) / r.height);
  });
  pitch.addEventListener('pointerleave', () => set(0, 0));
}

countdown();
if (!calm) {
  document.documentElement.classList.add('motion');
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      target.classList.remove('wait');
      if (target instanceof HTMLElement && target.dataset.count) countUp(target);
    }
  }, { threshold: 0.15 });
  document.querySelectorAll('.side, .caps').forEach((el) => { el.classList.add('wait'); seen.observe(el); });
  document.querySelectorAll('[data-count]').forEach((el) => seen.observe(el));
  const crowdCanvas = $<HTMLCanvasElement>('crowd');
  const flowCanvas = $<HTMLCanvasElement>('flow');
  const duel = $('duel');
  const pitch = $('pitch');
  if (crowdCanvas) crowd(crowdCanvas);
  if (flowCanvas && duel) flow(flowCanvas, duel);
  if (pitch) tilt(pitch);
}
