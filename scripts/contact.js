import { initSiteNav } from './nav.js';

const EMAIL_ADDRESS = 'philippinefiestahalifax@gmail.com';

const els = {
  copyHero: document.getElementById('copy-email-hero'),
  copyRow: document.getElementById('copy-email-row'),
  status: document.getElementById('contact-status')
};

function setStatus(text) {
  if (els.status) els.status.textContent = text;
}

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(EMAIL_ADDRESS);
    setStatus(`Copied ${EMAIL_ADDRESS} to clipboard.`);
  } catch {
    setStatus(`Copy failed; email ${EMAIL_ADDRESS} directly.`);
  }
}

initSiteNav();

els.copyHero?.addEventListener('click', copyEmail);
els.copyRow?.addEventListener('click', copyEmail);
