/* Motion for Decision Map: spotlight, tilt, ripples, scroll progress, reveals, the ring's roll-up and confetti.
   The app re-renders with innerHTML, so everything here is delegated or runs after each render. */

const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function initFx() {
  const root = document.documentElement;
  document.addEventListener(
    'pointermove',
    (e) => {
      const t = (e.target as HTMLElement | null)?.closest?.('.spot, .tilt') as HTMLElement | null;
      if (!t) return;
      const r = t.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      t.style.setProperty('--mx', `${x}px`);
      t.style.setProperty('--my', `${y}px`);
      if (t.classList.contains('tilt') && e.pointerType === 'mouse' && !reduce()) {
        t.style.setProperty('--rx', `${((y / r.height) - 0.5) * -6}deg`);
        t.style.setProperty('--ry', `${((x / r.width) - 0.5) * 6}deg`);
      }
    },
    { passive: true },
  );
  document.addEventListener(
    'pointerout',
    (e) => {
      const t = (e.target as HTMLElement | null)?.closest?.('.tilt') as HTMLElement | null;
      if (t && !t.contains(e.relatedTarget as Node)) {
        t.style.setProperty('--rx', '0deg');
        t.style.setProperty('--ry', '0deg');
      }
    },
    { passive: true },
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      const b = (e.target as HTMLElement | null)?.closest?.('.btn, .chip, .tile, .steps button, .topnav button, .dm-ask, .sample-tile') as HTMLElement | null;
      if (!b || reduce()) return;
      const r = b.getBoundingClientRect();
      const s = document.createElement('span');
      const size = Math.max(r.width, r.height) * 2;
      s.className = 'ripple';
      s.style.width = s.style.height = `${size}px`;
      s.style.left = `${e.clientX - r.left - size / 2}px`;
      s.style.top = `${e.clientY - r.top - size / 2}px`;
      b.appendChild(s);
      setTimeout(() => s.remove(), 650);
    },
    { passive: true },
  );
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const scroll = () => {
    const h = root.scrollHeight - root.clientHeight;
    root.style.setProperty('--scroll', h > 0 ? String(root.scrollTop / h) : '0');
    root.classList.toggle('scrolled', root.scrollTop > 8);
    // Scroll story: each phase gets its own 0..1 progress while the section is pinned.
    const vh = window.innerHeight;
    document.querySelectorAll<HTMLElement>('.scrub').forEach((sec) => {
      const r = sec.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - vh));
      const phases = sec.querySelectorAll<HTMLElement>('.phase');
      const n = phases.length;
      phases.forEach((ph, i) => {
        const lp = reduce() ? 1 : clamp(p * n - i);
        ph.style.setProperty('--lp', lp.toFixed(3));
        ph.classList.toggle('on', Math.min(n - 1, Math.floor(p * n)) === i);
        const c = ph.querySelector<HTMLElement>('[data-count]');
        if (c) c.textContent = String(Math.round(Number(c.dataset.count) * Math.min(1, lp * 1.6)));
      });
    });
    // The hero letters drift apart a little as you scroll away.
    const hero = document.querySelector<HTMLElement>('.poster');
    if (hero) hero.style.setProperty('--hs', clamp(root.scrollTop / Math.max(1, hero.offsetHeight)).toFixed(3));
  };
  document.addEventListener(
    'pointermove',
    (e) => {
      const art = document.querySelector<HTMLElement>('.hero-art');
      if (!art || reduce() || e.pointerType !== 'mouse') return;
      art.style.setProperty('--tx', `${(e.clientX / window.innerWidth - 0.5) * 24}px`);
      art.style.setProperty('--ty', `${(e.clientY / window.innerHeight - 0.5) * 18}px`);
      art.style.setProperty('--rz', `${(e.clientX / window.innerWidth - 0.5) * 6}deg`);
    },
    { passive: true },
  );
  (window as unknown as { __dmScroll: () => void }).__dmScroll = scroll;
  window.addEventListener('scroll', scroll, { passive: true });
  scroll();
}

let io: IntersectionObserver | null = null;
let lastKey = '';
let lastPct: number | null = null;
let lastBurst = '';

/** Call after every render. key names the screen; entrance animations only play when it changes. */
export function afterRender(key: string, opts: { celebrate?: string } = {}) {
  const fresh = key !== lastKey;
  const screen = key.split('|').slice(0, 3).join('|');
  if (lastKey && screen !== lastKey.split('|').slice(0, 3).join('|')) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  lastKey = key;
  // Entrance animations play only when the screen changes, not on every small re-render.
  document.body.classList.toggle('calm', !fresh);
  const els = document.querySelectorAll<HTMLElement>('.reveal, .mega, .sample-row');
  if (!fresh || reduce() || typeof IntersectionObserver === 'undefined') {
    els.forEach((el) => el.classList.add('in', 'quiet'));
  } else {
    io?.disconnect();
    io = new IntersectionObserver(
      (entries) => {
        for (const en of entries)
          if (en.isIntersecting) {
            en.target.classList.add('in');
            io?.unobserve(en.target);
          }
      },
      { threshold: 0.06, rootMargin: '0px 0px -30px 0px' },
    );
    let i = 0;
    els.forEach((el) => {
      el.style.setProperty('--d', `${Math.min(i++, 10) * 55}ms`);
      io!.observe(el);
    });
  }

  (window as unknown as { __dmScroll?: () => void }).__dmScroll?.();

  // The readiness ring rolls from its last value.
  const arc = document.querySelector<SVGCircleElement>('.ring .arc');
  const num = document.querySelector<SVGTextElement>('.ring .ring-n');
  if (arc && num) {
    const to = Number(arc.dataset.pct);
    const c = Number(arc.dataset.c);
    const from = lastPct ?? 0;
    lastPct = to;
    if (!reduce() && from !== to) {
      arc.style.transition = 'none';
      arc.setAttribute('stroke-dasharray', `${(c * from) / 100} ${c}`);
      num.textContent = `${from}%`;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          arc.style.transition = 'stroke-dasharray 1.1s cubic-bezier(.2,.8,.2,1), stroke .6s';
          arc.setAttribute('stroke-dasharray', `${(c * to) / 100} ${c}`);
        }),
      );
      const start = performance.now();
      const tick = (t: number) => {
        const k = Math.max(0, Math.min(1, (t - start) / 1100));
        const e = 1 - Math.pow(1 - k, 3);
        num.textContent = `${Math.round(from + (to - from) * e)}%`;
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  } else {
    lastPct = null;
  }

  if (opts.celebrate && opts.celebrate !== lastBurst) {
    lastBurst = opts.celebrate;
    if (!reduce()) confetti();
  }
}

/** A short burst of confetti from the ring. */
export function confetti(origin?: Element | null) {
  const cv = document.createElement('canvas');
  cv.className = 'confetti';
  cv.width = window.innerWidth * devicePixelRatio;
  cv.height = window.innerHeight * devicePixelRatio;
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d')!;
  ctx.scale(devicePixelRatio, devicePixelRatio);
  const ring = (origin ?? document.querySelector('.band-ring'))?.getBoundingClientRect();
  const ox = ring ? ring.left + ring.width / 2 : window.innerWidth / 2;
  const oy = ring ? ring.top + ring.height / 2 : window.innerHeight / 3;
  const colors = ['#f5b313', '#0c2119', '#f6b8cf', '#bcd8f5', '#f47a5c', '#d4e96b'];
  const parts = Array.from({ length: 140 }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = 4 + Math.random() * 9;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, r: 3 + Math.random() * 5, c: colors[(Math.random() * colors.length) | 0], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 0 };
  });
  const t0 = performance.now();
  const step = (t: number) => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) {
      p.vy += 0.28;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.globalAlpha = Math.max(0, 1 - (t - t0) / 2600);
      ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
      ctx.restore();
    }
    if (t - t0 < 2600) requestAnimationFrame(step);
    else cv.remove();
  };
  requestAnimationFrame(step);
}

