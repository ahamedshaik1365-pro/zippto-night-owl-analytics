/**
 * Zippto Spatial Motion & Choreography Engine
 * - Real damped spring physics (stiffness: 300, damping: 30)
 * - 4-blade editorial blind/mask wipe + 3D spatial camera push on route switches
 * - 2.5D FLIP Shared-Element Card → Hero Morph on card clicks
 * - Scroll-linked parallax depth, 3D hover tilt & top scroll progress hairline
 * - Celestial Sun ↔ Moon radial eclipse transition
 */

const SPRING_K = 300;
const SPRING_D = 30;

export function prefersReducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

export function runSpring(onUpdate, onComplete, stiffness = SPRING_K, damping = SPRING_D) {
  if (prefersReducedMotion()) {
    onUpdate(1);
    onComplete?.();
    return () => {};
  }
  let x = 0;
  let v = 0;
  let rafId = 0;
  let last = performance.now();

  const step = now => {
    const dt = Math.min(0.032, Math.max(0.004, (now - last) / 1000));
    last = now;
    const accel = -stiffness * (x - 1) - damping * v;
    v += accel * dt;
    x += v * dt;
    onUpdate(x);

    if (Math.abs(1 - x) < 0.0015 && Math.abs(v) < 0.005) {
      onUpdate(1);
      onComplete?.();
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);
  return () => cancelAnimationFrame(rafId);
}

export function captureMorphSource(triggerEl) {
  if (!triggerEl || prefersReducedMotion()) return null;
  const cardEl = triggerEl.closest('.card-morph, .panel, .ledger-cell, .step-item, .app-window');
  if (!cardEl) return null;
  const rect = cardEl.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 30) return null;
  const cs = getComputedStyle(cardEl);
  return {
    rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
    radius: parseFloat(cs.borderRadius) || 10,
    bg: cs.backgroundColor,
    border: cs.borderColor,
  };
}

let activeMorphCancel = null;

export function playSharedHeroMorph(source, mainEl) {
  if (!source || !mainEl || prefersReducedMotion()) return;
  activeMorphCancel?.();
  document.getElementById('morph-ghost')?.remove();

  const targetSec = mainEl.querySelector('.sec');
  const targetBox = targetSec?.querySelector('.container') || targetSec;
  if (!targetBox) return;

  const toRect = targetBox.getBoundingClientRect();
  const targetH = Math.min(Math.max(toRect.height, 140), window.innerHeight * 0.56);

  const ghost = document.createElement('div');
  ghost.id = 'morph-ghost';
  ghost.className = 'morph-ghost';
  ghost.style.background = source.bg;
  ghost.style.borderColor = source.border;
  document.body.appendChild(ghost);

  const from = source.rect;
  const dx = toRect.left - from.left;
  const dy = toRect.top - from.top;
  const dw = toRect.width - from.width;
  const dh = targetH - from.height;

  activeMorphCancel = runSpring(
    p => {
      const clamped = Math.max(0, p);
      const curL = from.left + dx * p;
      const curT = from.top + dy * p;
      const curW = Math.max(40, from.width + dw * p);
      const curH = Math.max(30, from.height + dh * p);
      const tilt = (1 - Math.min(1, clamped)) * 6;
      const rad = Math.max(0, source.radius * (1 - clamped * 0.72));
      const fadeOut = clamped > 0.6 ? Math.max(0, 1 - (clamped - 0.6) / 0.4) : 1;

      ghost.style.transform = `perspective(900px) translate3d(${curL.toFixed(1)}px, ${curT.toFixed(1)}px, 0) rotateX(${tilt.toFixed(2)}deg)`;
      ghost.style.width = `${curW.toFixed(1)}px`;
      ghost.style.height = `${curH.toFixed(1)}px`;
      ghost.style.borderRadius = `${rad.toFixed(1)}px`;
      ghost.style.opacity = String(fadeOut);
    },
    () => {
      ghost.remove();
      activeMorphCancel = null;
    }
  );
}

function playBlindCurtain(onMidpoint) {
  const curtain = document.getElementById('route-curtain');
  if (!curtain || prefersReducedMotion()) {
    onMidpoint();
    return;
  }
  curtain.classList.remove('out');
  curtain.classList.add('in');
  setTimeout(() => {
    onMidpoint();
    curtain.classList.remove('in');
    curtain.classList.add('out');
    setTimeout(() => curtain.classList.remove('out'), 360);
  }, 165);
}

export function runRoutePresence(mainEl, mountFn, morphSource = null) {
  if (!mainEl || prefersReducedMotion()) {
    mountFn();
    return;
  }

  mainEl.classList.remove('route-enter');
  mainEl.classList.add('route-exit');

  if (morphSource) {
    setTimeout(() => {
      mountFn();
      mainEl.classList.remove('route-exit');
      mainEl.classList.add('route-enter');
      requestAnimationFrame(() => playSharedHeroMorph(morphSource, mainEl));
      staggerEntrance(mainEl);
    }, 65);
  } else {
    playBlindCurtain(() => {
      mountFn();
      mainEl.classList.remove('route-exit');
      mainEl.classList.add('route-enter');
      staggerEntrance(mainEl);
    });
  }
}

export function staggerEntrance(rootEl) {
  if (!rootEl || prefersReducedMotion()) return;
  const items = rootEl.querySelectorAll(
    '.sec:first-child .hero-grid > *, .sec:first-child .container > *, .ledger-cell, .step-item, .panel, .ask-shell, .sql-workbench'
  );
  let idx = 0;
  items.forEach(el => {
    if (el.dataset.staggered === '1') return;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 1.15) {
      el.dataset.staggered = '1';
      el.style.setProperty('--stagger-delay', `${Math.min(idx * 42, 320)}ms`);
      el.classList.add('stagger-in');
      idx++;
    }
  });
}

/**
 * Scroll-linked parallax depth on .sec-bg SVGs + top scroll progress bar
 * + subtle 2.5D spatial hover tilt on interactive cards and preview windows.
 */
export function initScrollAndTilt() {
  if (prefersReducedMotion()) return;
  let ticking = false;

  const updateScroll = () => {
    ticking = false;
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
    const bar = document.getElementById('scroll-progress');
    if (bar) bar.style.width = `${pct.toFixed(1)}%`;

    document.querySelectorAll('.sec-bg').forEach(bg => {
      const r = bg.parentElement?.getBoundingClientRect();
      if (!r || r.bottom < -120 || r.top > window.innerHeight + 120) return;
      const shift = Math.max(-28, Math.min(28, (r.top / window.innerHeight) * 26));
      bg.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
    });
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateScroll);
      }
    },
    { passive: true }
  );

  // 2.5D Spatial Tilt on interactive cards & hero window
  document.addEventListener('pointermove', e => {
    const card = e.target.closest?.('.card-morph, .app-window');
    if (!card) return;
    const r = card.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -4.2;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 4.2;
    card.style.transform = `perspective(800px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`;
  });

  document.addEventListener(
    'pointerout',
    e => {
      const card = e.target.closest?.('.card-morph, .app-window');
      if (card && !card.contains(e.relatedTarget)) {
        card.style.transform = '';
      }
    },
    true
  );
}

export function animateThemeEclipse(triggerBtn, applyThemeFn) {
  if (prefersReducedMotion() || typeof document.startViewTransition !== 'function') {
    applyThemeFn();
    return;
  }

  let x = window.innerWidth - 60;
  let y = 32;
  if (triggerBtn) {
    const r = triggerBtn.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  }
  const maxR = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const vt = document.startViewTransition(() => applyThemeFn());
  vt.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${Math.ceil(maxR)}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 480,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {});
}
