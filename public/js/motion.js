/**
 * Zippto Motion Engine — Zero-Dependency Spring Physics (stiffness: 300, damping: 30),
 * AnimatePresence-style route exit/enter transitions, FLIP Shared-Element Card → Hero Morph,
 * Staggered Entrance Choreography, and Celestial Sun ↔ Moon Theme Eclipse.
 */

const SPRING_K = 300;
const SPRING_D = 30;

export function prefersReducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Analytical/RK-stepped damped spring oscillator from 0 -> 1 with exact stiffness 300, damping 30.
 */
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
    // Semi-implicit Euler integration (stable for k=300, d=30 at dt<=0.032)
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

/**
 * Captures the bounding box and visual signature of a clicked card before route unmount.
 */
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

/**
 * Expands and morphs the captured card smoothly into the destination page's hero container
 * using spring physics (stiffness: 300, damping: 30).
 */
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
      const rad = Math.max(0, source.radius * (1 - clamped * 0.7));
      const fadeOut = clamped > 0.62 ? Math.max(0, 1 - (clamped - 0.62) / 0.38) : 1;

      ghost.style.transform = `translate3d(${curL.toFixed(1)}px, ${curT.toFixed(1)}px, 0)`;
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

/**
 * AnimatePresence-style route transition:
 * Exits outgoing view cleanly, swaps DOM, triggers FLIP shared-element morph if clicked from a card,
 * and staggers incoming hero + panels with spring slide-up.
 */
export function runRoutePresence(mainEl, mountFn, morphSource = null) {
  if (!mainEl || prefersReducedMotion()) {
    mountFn();
    return;
  }

  mainEl.classList.remove('route-enter');
  mainEl.classList.add('route-exit');

  const swapDelay = morphSource ? 65 : 115;
  setTimeout(() => {
    mountFn();
    mainEl.classList.remove('route-exit');
    mainEl.classList.add('route-enter');

    if (morphSource) {
      requestAnimationFrame(() => playSharedHeroMorph(morphSource, mainEl));
    }
    staggerEntrance(mainEl);
  }, swapDelay);
}

/**
 * Applies staggered fade + spring slide-up to newly mounted page sections and cards.
 */
export function staggerEntrance(rootEl) {
  if (!rootEl || prefersReducedMotion()) return;
  const items = rootEl.querySelectorAll(
    '.sec:first-child .hero-grid > *, .sec:first-child .container > *, .ledger-cell, .step-item, .panel, .sql-row'
  );
  let idx = 0;
  items.forEach(el => {
    if (el.dataset.staggered === '1') return;
    const rect = el.getBoundingClientRect();
    // Stagger items currently in or near the viewport immediately
    if (rect.top < window.innerHeight * 1.15) {
      el.dataset.staggered = '1';
      el.style.setProperty('--stagger-delay', `${Math.min(idx * 44, 340)}ms`);
      el.classList.add('stagger-in');
      idx++;
    }
  });
}

/**
 * Celestial Sun ↔ Moon radial eclipse transition using View Transitions API when supported,
 * with instant fallback for unsupported browsers or reduced motion.
 */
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
