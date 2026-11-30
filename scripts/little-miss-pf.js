import { initSiteNav } from './nav.js';

const SLIDES = [
  {
    src: './assets/little-miss-pf/winner.jpg',
    title: '2026 Winner: Eilish',
    caption: 'Official Little Miss Philippine Fiesta! 2026 Winner at Garrison Grounds',
    alt: 'Eilish, winner of Little Miss Philippine Fiesta 2026, smiling in her Philippine-flag Filipiniana terno and sun crown'
  },
  {
    src: './assets/little-miss-pf/poster.jpg',
    title: 'Little Miss Philippine Fiesta! 2026 Overview',
    caption: 'Five contestants taking the stage June 21, 2026 at Garrison Grounds',
    alt: 'Little Miss Philippine Fiesta 2026 overview poster featuring Amelia, Cheska, Diana, Eilish, and Micca'
  },
  {
    src: './assets/little-miss-pf/amelia.jpg',
    title: 'Amelia, Age 6',
    caption: 'Little Miss Philippine Fiesta! 2026 Finalist',
    alt: 'Little Miss Philippine Fiesta 2026 contestant Amelia, age 6'
  },
  {
    src: './assets/little-miss-pf/cheska.jpg',
    title: 'Cheska, Age 9',
    caption: 'Little Miss Philippine Fiesta! 2026 Finalist',
    alt: 'Little Miss Philippine Fiesta 2026 contestant Cheska, age 9'
  },
  {
    src: './assets/little-miss-pf/diana.jpg',
    title: 'Diana, Age 7',
    caption: 'Little Miss Philippine Fiesta! 2026 Finalist',
    alt: 'Little Miss Philippine Fiesta 2026 contestant Diana, age 7'
  },
  {
    src: './assets/little-miss-pf/eilish.jpg',
    title: 'Eilish, Age 11 (2026 Winner)',
    caption: 'Little Miss Philippine Fiesta! 2026 Winner',
    alt: 'Little Miss Philippine Fiesta 2026 winner Eilish, age 11'
  },
  {
    src: './assets/little-miss-pf/micca.jpg',
    title: 'Micca, Age 6',
    caption: 'Little Miss Philippine Fiesta! 2026 Finalist',
    alt: 'Little Miss Philippine Fiesta 2026 contestant Micca, age 6'
  }
];

const els = {
  dialog: document.getElementById('lmpf-lightbox'),
  img: document.getElementById('lmpf-lb-img'),
  title: document.getElementById('lmpf-lb-title'),
  caption: document.getElementById('lmpf-lb-caption'),
  count: document.getElementById('lmpf-lb-count'),
  prev: document.getElementById('lmpf-lb-prev'),
  next: document.getElementById('lmpf-lb-next'),
  close: document.getElementById('lmpf-lb-close')
};

let activeIdx = 0;

function showSlide(index) {
  activeIdx = (index + SLIDES.length) % SLIDES.length;
  const slide = SLIDES[activeIdx];
  if (els.img) {
    els.img.src = slide.src;
    els.img.alt = slide.alt;
  }
  if (els.title) els.title.textContent = slide.title;
  if (els.caption) els.caption.textContent = slide.caption;
  if (els.count) els.count.textContent = `${activeIdx + 1} / ${SLIDES.length}`;
}

initSiteNav();

document.querySelectorAll('[data-lmpf-open]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.getAttribute('data-lmpf-open') || 0);
    showSlide(idx);
    els.dialog?.showModal();
  });
});

els.prev?.addEventListener('click', () => showSlide(activeIdx - 1));
els.next?.addEventListener('click', () => showSlide(activeIdx + 1));
els.close?.addEventListener('click', () => els.dialog?.close());
els.dialog?.addEventListener('click', (e) => {
  if (e.target === els.dialog) els.dialog.close();
});
document.addEventListener('keydown', (e) => {
  if (!els.dialog?.open) return;
  if (e.key === 'ArrowLeft') showSlide(activeIdx - 1);
  if (e.key === 'ArrowRight') showSlide(activeIdx + 1);
});
