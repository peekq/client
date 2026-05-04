import './style.css';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initHeroScene } from './three-scene.js';
import { moduleCatalog } from './modules-data.js';

gsap.registerPlugin(ScrollTrigger);

/* -------------------------------------------------------- *
 *  Lenis smooth scroll + GSAP ScrollTrigger sync
 * -------------------------------------------------------- */
const lenis = new Lenis({
  duration: 1.15,
  smoothWheel: true,
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
});

lenis.on('scroll', ScrollTrigger.update);

gsap.ticker.add((time) => {
  lenis.raf(time * 1000);
});
gsap.ticker.lagSmoothing(0);

/* -------------------------------------------------------- *
 *  Internal anchor links scroll via Lenis
 * -------------------------------------------------------- */
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const target = a.getAttribute('href');
    if (!target || target === '#') return;
    const el = document.querySelector(target);
    if (!el) return;
    e.preventDefault();
    lenis.scrollTo(el, { offset: -60, duration: 1.4 });
  });
});

/* -------------------------------------------------------- *
 *  Three.js hero background
 * -------------------------------------------------------- */
initHeroScene();

/* -------------------------------------------------------- *
 *  Hero title split-style entrance
 * -------------------------------------------------------- */
const splitTitle = document.querySelector('[data-split]');
if (splitTitle) {
  const lines = splitTitle.querySelectorAll('.line');
  const inners = [];
  lines.forEach((line) => {
    const text = line.textContent;
    line.textContent = '';
    const inner = document.createElement('span');
    inner.className = 'line__inner';
    if (line.classList.contains('gradient')) {
      inner.classList.add('gradient');
      line.classList.remove('gradient');
    }
    inner.textContent = text;
    line.appendChild(inner);
    inners.push(inner);
  });

  gsap.set(inners, { yPercent: 110 });
  gsap.to(inners, {
    yPercent: 0,
    duration: 1.2,
    stagger: 0.09,
    ease: 'expo.out',
    delay: 0.15,
  });
}

/* -------------------------------------------------------- *
 *  Generic [data-reveal] fade-up on scroll
 * -------------------------------------------------------- */
gsap.utils.toArray('[data-reveal]').forEach((el, i) => {
  gsap.to(el, {
    opacity: 1,
    y: 0,
    duration: 1,
    ease: 'expo.out',
    scrollTrigger: {
      trigger: el,
      start: 'top 88%',
      toggleActions: 'play none none reverse',
    },
    delay: Math.min(i * 0.03, 0.2),
  });
});

/* -------------------------------------------------------- *
 *  Counter animation in hero meta
 * -------------------------------------------------------- */
function formatNumber(n) {
  return Math.floor(n).toLocaleString('en-US');
}

gsap.utils.toArray('[data-count]').forEach((el) => {
  const end = parseFloat(el.dataset.count);
  const suffix = el.dataset.suffix ?? '';
  const obj = { v: 0 };
  ScrollTrigger.create({
    trigger: el,
    start: 'top 90%',
    once: true,
    onEnter: () => {
      gsap.to(obj, {
        v: end,
        duration: 2.2,
        ease: 'power3.out',
        onUpdate: () => {
          el.textContent = formatNumber(obj.v) + suffix;
        },
      });
    },
  });
});

/* -------------------------------------------------------- *
 *  Marquee — paused via ScrollTrigger when off-screen
 * -------------------------------------------------------- */
const marquee = document.querySelector('.marquee');
if (marquee) {
  ScrollTrigger.create({
    trigger: marquee,
    start: 'top bottom',
    end: 'bottom top',
    onToggle: ({ isActive }) => {
      const track = marquee.querySelector('.marquee__track');
      track.style.animationPlayState = isActive ? 'running' : 'paused';
    },
  });
}

/* -------------------------------------------------------- *
 *  Feature card cursor-follow glow
 * -------------------------------------------------------- */
document.querySelectorAll('.feature').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * 100;
    const my = ((e.clientY - r.top) / r.height) * 100;
    card.style.setProperty('--mx', `${mx}%`);
    card.style.setProperty('--my', `${my}%`);
  });
});

/* -------------------------------------------------------- *
 *  Modules tab switcher
 * -------------------------------------------------------- */
const tabsEl = document.querySelector('.modules__tabs');
const panelEl = document.querySelector('#modules-panel');

function renderModules(category) {
  if (!panelEl) return;
  const list = moduleCatalog[category] || [];
  panelEl.innerHTML = list
    .map(
      (m) => `
        <article class="module">
          <div class="module__head">
            <span class="module__name">${m.name}</span>
            <span class="module__hot">[${m.hot}]</span>
          </div>
          <p class="module__desc">${m.desc}</p>
        </article>
      `
    )
    .join('');

  // Animate the freshly inserted cards.
  gsap.fromTo(
    panelEl.children,
    { opacity: 0, y: 16 },
    {
      opacity: 1,
      y: 0,
      duration: 0.6,
      ease: 'expo.out',
      stagger: 0.03,
      overwrite: true,
    }
  );
}

if (tabsEl) {
  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.modules__tab');
    if (!btn) return;
    tabsEl.querySelectorAll('.modules__tab').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    renderModules(btn.dataset.tab);
  });
}
renderModules('combat');

/* -------------------------------------------------------- *
 *  Footer year
 * -------------------------------------------------------- */
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* -------------------------------------------------------- *
 *  Refresh ScrollTrigger after first paint to ensure correct measurements
 * -------------------------------------------------------- */
window.addEventListener('load', () => ScrollTrigger.refresh());
