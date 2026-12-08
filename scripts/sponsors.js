import { initSiteNav } from './nav.js';

const TESTIMONIALS = [
  {
    src: './assets/testimonials/gem-health-care.jpg',
    title: 'GEM Health Care Group',
    caption: 'Platinum Sponsor Testimonial — Philippine Fiesta Halifax 2026',
    alt: 'GEM Health Care Group Platinum Sponsor testimonial celebrating over forty years in Nova Scotia and Filipino caregivers across their homes'
  },
  {
    src: './assets/testimonials/coastal-injury-law.jpg',
    title: 'Coastal Injury Law',
    caption: 'Platinum Sponsor Testimonial — Philippine Fiesta Halifax 2026',
    alt: 'Coastal Injury Law Platinum Sponsor testimonial sharing support for injured victims and gratitude for Philippine Fiesta 2026'
  },
  {
    src: './assets/testimonials/coast-staffing.jpg',
    title: 'Coast Staffing, Recruitment & HR',
    caption: 'Platinum Sponsor Testimonial — Philippine Fiesta Halifax 2026',
    alt: 'Coast Staffing, Recruitment and HR Platinum Sponsor testimonial thanking organizers, volunteers, dancers, and the Filipino community'
  },
  {
    src: './assets/testimonials/shannex.jpg',
    title: 'Shannex',
    caption: 'Platinum Sponsor Testimonial — Philippine Fiesta Halifax 2026',
    alt: 'Shannex Platinum Sponsor testimonial honouring Filipino community members, culture, and festival organizers'
  },
  {
    src: './assets/testimonials/giant-promotions.jpg',
    title: 'Giant Promotions & Events',
    caption: 'Platinum Sponsor Testimonial — Philippine Fiesta Halifax 2026',
    alt: 'Giant Promotions and Events Platinum Sponsor testimonial noting continuous festival support since 2022 across Atlantic Canada'
  },
  {
    src: './assets/testimonials/ashley-cecilia.jpg',
    title: 'Ashley Cecilia Photography',
    caption: 'Platinum Sponsor Testimonial — Philippine Fiesta Halifax 2026',
    alt: 'Ashley Cecilia Photography Platinum Sponsor testimonial reflecting on connecting with the Filipino community at Philippine Fiesta'
  },
  {
    src: './assets/testimonials/shoreham-development.jpg',
    title: 'Shoreham Development',
    caption: 'Platinum Sponsor Testimonial — Philippine Fiesta Halifax 2026',
    alt: 'Shoreham Development Platinum Sponsor testimonial recognizing Filipino Canadian tradespeople, colleagues, and fiesta volunteers'
  }
];

const els = {
  dialog: document.getElementById('sponsor-lightbox'),
  stage: document.getElementById('sponsor-lb-stage'),
  img: document.getElementById('sponsor-lb-img'),
  title: document.getElementById('sponsor-lb-title'),
  caption: document.getElementById('sponsor-lb-caption'),
  count: document.getElementById('sponsor-lb-count'),
  prev: document.getElementById('sponsor-lb-prev'),
  next: document.getElementById('sponsor-lb-next'),
  close: document.getElementById('sponsor-lb-close')
};

let activeIdx = 0;

function showSlide(index) {
  activeIdx = (index + TESTIMONIALS.length) % TESTIMONIALS.length;
  const item = TESTIMONIALS[activeIdx];
  if (els.img) {
    els.img.src = item.src;
    els.img.alt = item.alt;
  }
  if (els.title) els.title.textContent = item.title;
  if (els.caption) els.caption.textContent = item.caption;
  if (els.count) els.count.textContent = `${activeIdx + 1} / ${TESTIMONIALS.length}`;
}

initSiteNav();

document.querySelectorAll('[data-testimonial-open]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.getAttribute('data-testimonial-open') || 0);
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

let touchStartX = 0;
els.stage?.addEventListener('touchstart', (e) => {
  touchStartX = e.changedTouches[0]?.clientX || 0;
}, { passive: true });
els.stage?.addEventListener('touchend', (e) => {
  const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
  if (Math.abs(dx) > 48) showSlide(activeIdx + (dx < 0 ? 1 : -1));
}, { passive: true });

document.addEventListener('keydown', (e) => {
  if (!els.dialog?.open) return;
  if (e.key === 'ArrowLeft') showSlide(activeIdx - 1);
  if (e.key === 'ArrowRight') showSlide(activeIdx + 1);
});
