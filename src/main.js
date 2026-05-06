import './style.css';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initCinemaScene } from './three-scene.js';
import { moduleCatalog } from './modules-data.js';

gsap.registerPlugin(ScrollTrigger);

/* ============================================================
   1. Lenis smooth scroll → drives GSAP ticker
   ============================================================ */
const lenis = new Lenis({
  duration: 1.15,
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  smoothWheel: true,
  wheelMultiplier: 1.0,
  touchMultiplier: 1.5,
});

lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);

// Anchor links → lenis scrollTo
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (id && id.length > 1) {
      const target = document.querySelector(id);
      if (target) {
        e.preventDefault();
        lenis.scrollTo(target, { offset: -60 });
      }
    }
  });
});

/* ============================================================
   2. Cinema — pinned 3D + scrubbed timeline
   ============================================================ */
const canvas = document.getElementById('cinema-canvas');
const cinema = initCinemaScene(canvas);

const cinemaSection = document.querySelector('[data-cinema]');
const cinemaSticky  = cinemaSection?.querySelector('.cinema__sticky');
const overlays      = document.querySelectorAll('.overlay[data-overlay]');
const chapters      = document.querySelectorAll('.cinema__chapter');
const railFill      = document.getElementById('cinema-rail-fill');

// Stage windows for overlay opacity (must align with three-scene.setStage).
// fadeIn ≤ full ≤ fadeOut ≤ gone. Stage 0 starts pre-zero so the hero is
// fully visible the moment the page loads (progress = 0).
const STAGES = [
  { i: 0, fadeIn: -1.0, full: -1.0, fadeOut: 0.14, gone: 0.20 },
  { i: 1, fadeIn: 0.20, full: 0.26, fadeOut: 0.36, gone: 0.42 },
  { i: 2, fadeIn: 0.42, full: 0.48, fadeOut: 0.56, gone: 0.62 },
  { i: 3, fadeIn: 0.60, full: 0.66, fadeOut: 0.76, gone: 0.82 },
  { i: 4, fadeIn: 0.82, full: 0.88, fadeOut: 0.99, gone: 1.10 },
];

function alphaFor(stage, p) {
  if (p < stage.fadeIn) return 0;
  if (p < stage.full) return (p - stage.fadeIn) / (stage.full - stage.fadeIn);
  if (p < stage.fadeOut) return 1;
  if (p < stage.gone) return 1 - (p - stage.fadeOut) / (stage.gone - stage.fadeOut);
  return 0;
}

function updateOverlays(progress) {
  let activeIdx = 0;
  let topAlpha = -1;

  STAGES.forEach((stage) => {
    const a = alphaFor(stage, progress);
    const el = overlays[stage.i];
    if (!el) return;
    el.style.opacity = a.toFixed(3);
    el.style.transform = `translate3d(0, ${(1 - a) * 18}px, 0)`;
    el.classList.toggle('is-active', a > 0.5);
    if (a > topAlpha) {
      topAlpha = a;
      activeIdx = stage.i;
    }
  });

  chapters.forEach((c) => {
    c.classList.toggle('is-active', Number(c.dataset.chapter) === activeIdx);
  });

  if (railFill) railFill.style.width = `${(progress * 100).toFixed(2)}%`;
}

if (cinema && cinemaSection && cinemaSticky) {
  ScrollTrigger.create({
    trigger: cinemaSection,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      cinema.setStage(p);
      updateOverlays(p);
    },
  });
  // Initial state
  cinema.setStage(0);
  updateOverlays(0);
}

/* ============================================================
   3. Hero entrance — title lines slide up
   ============================================================ */
gsap.set('.hero__line', { yPercent: 110, opacity: 0 });
gsap.set('.hero__lede, .hero__actions, .hero__chips', { y: 24, opacity: 0 });

const introTl = gsap.timeline({ defaults: { ease: 'expo.out' }, delay: 0.2 });
introTl
  .to('.hero__line', { yPercent: 0, opacity: 1, duration: 1.1, stagger: 0.08 })
  .to('.hero__lede', { y: 0, opacity: 1, duration: 0.9 }, '-=0.65')
  .to('.hero__actions', { y: 0, opacity: 1, duration: 0.8 }, '-=0.6')
  .to('.hero__chips', { y: 0, opacity: 1, duration: 0.8 }, '-=0.6');

/* ============================================================
   4. Stats counter
   ============================================================ */
gsap.utils.toArray('.stat b').forEach((el) => {
  const target = Number(el.dataset.count) || 0;
  ScrollTrigger.create({
    trigger: el,
    start: 'top 85%',
    once: true,
    onEnter: () => {
      const obj = { v: 0 };
      gsap.to(obj, {
        v: target,
        duration: 1.4,
        ease: 'power3.out',
        onUpdate: () => {
          el.textContent = Math.round(obj.v).toLocaleString();
        },
      });
    },
  });
});

/* ============================================================
   5. Section reveals
   ============================================================ */
gsap.utils.toArray('.section__head, .feature, .dl, .faq details').forEach((el) => {
  gsap.from(el, {
    y: 36,
    opacity: 0,
    duration: 0.85,
    ease: 'power2.out',
    scrollTrigger: {
      trigger: el,
      start: 'top 88%',
      once: true,
    },
  });
});

/* ============================================================
   6. Feature cursor-follow glow
   ============================================================ */
document.querySelectorAll('.feature').forEach((f) => {
  f.addEventListener('mousemove', (e) => {
    const r = f.getBoundingClientRect();
    f.style.setProperty('--mx', e.clientX - r.left + 'px');
    f.style.setProperty('--my', e.clientY - r.top + 'px');
  });
  f.addEventListener('mouseleave', () => {
    f.style.setProperty('--mx', '-100%');
    f.style.setProperty('--my', '-100%');
  });
});

/* ============================================================
   7. Modules tabs + grid
   ============================================================ */
const modulesGrid = document.getElementById('modules-grid');
const tabs = document.querySelectorAll('.tab');

function renderModules(category) {
  if (!modulesGrid) return;
  const items = moduleCatalog[category] || [];
  modulesGrid.innerHTML = items
    .map(
      (m) => `
      <article class="module">
        <span class="module__tag">[${m.hot || '—'}]</span>
        <h4>${m.name}</h4>
        <p>${m.desc}</p>
      </article>`
    )
    .join('');

  // animate cards in
  gsap.fromTo(
    '.module',
    { y: 18, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.04 }
  );
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((t) => {
      t.classList.toggle('is-active', t === tab);
      t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    renderModules(tab.dataset.tab);
  });
});

renderModules('combat');

/* ============================================================
   8. Refresh ScrollTrigger on assets settle
   ============================================================ */
window.addEventListener('load', () => ScrollTrigger.refresh());
