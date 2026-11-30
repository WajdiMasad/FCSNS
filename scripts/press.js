import { initSiteNav } from './nav.js';

const els = {
  filters: document.getElementById('press-filters'),
  list: document.getElementById('press-list'),
  count: document.getElementById('press-count'),
  modal: document.getElementById('press-modal'),
  modalTitle: document.getElementById('press-modal-title'),
  modalBody: document.getElementById('press-modal-body'),
  modalExternal: document.getElementById('press-modal-external'),
  modalToggle: document.getElementById('press-mode-toggle'),
  modalClose: document.getElementById('press-modal-close')
};

const state = {
  items: [],
  filter: 'all',
  active: { id: null, mode: 'reader', embedUrl: '', sourceUrl: '', title: '', summary: '', canIframe: false }
};

function renderList() {
  if (!els.list) return;
  const visible = state.filter === 'all'
    ? state.items
    : state.items.filter((it) => it.kind === state.filter);

  els.list.replaceChildren();
  for (const item of visible) {
    const li = document.createElement('li');
    li.className = 'press-row';
    li.dataset.kind = item.kind;

    const yr = document.createElement('span');
    yr.className = 'press-row__year';
    yr.textContent = String(item.year);

    const src = document.createElement('div');
    src.className = 'press-row__source';
    const outlet = document.createElement('span');
    outlet.className = 'press-row__outlet';
    outlet.textContent = item.outlet;
    const kind = document.createElement('span');
    kind.className = 'press-row__kind';
    kind.textContent = item.kindLabel;
    src.append(outlet, kind);

    const body = document.createElement('div');
    body.className = 'press-row__body';
    const h = document.createElement('h3');
    h.textContent = item.title;
    const p = document.createElement('p');
    p.textContent = item.summary;
    body.append(h, p);

    const actions = document.createElement('div');
    actions.className = 'press-row__actions';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--primary btn--small';
    btn.textContent = item.cta;
    btn.addEventListener('click', () => openItem(item));
    actions.append(btn);

    li.append(yr, src, body, actions);
    els.list.append(li);
  }

  if (els.count) {
    els.count.textContent = `Showing ${visible.length} of ${state.items.length} published pieces`;
  }
  els.filters?.querySelectorAll('[data-press-filter]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.pressFilter === state.filter));
  });
}

function renderIframeView() {
  const frame = document.createElement('iframe');
  frame.className = 'press-modal__iframe';
  frame.src = state.active.embedUrl;
  frame.title = state.active.title;
  frame.allowFullscreen = true;
  els.modalBody.replaceChildren(frame);
}

async function renderReaderView() {
  const loading = document.createElement('div');
  loading.className = 'press-reader';
  const msg = document.createElement('p');
  msg.textContent = 'Loading story preview…';
  loading.append(msg);
  els.modalBody.replaceChildren(loading);

  try {
    const res = await fetch(`/api/article?id=${encodeURIComponent(state.active.id)}`);
    const data = await res.json();

    const wrap = document.createElement('article');
    wrap.className = 'press-reader';

    const meta = document.createElement('span');
    meta.className = 'press-reader__meta';
    meta.textContent = data.published
      ? `${data.outlet}, ${data.published.slice(0, 10)}`
      : data.outlet;

    const h = document.createElement('h2');
    h.className = 'press-reader__title';
    h.textContent = data.title || state.active.title;

    wrap.append(meta, h);

    if (data.image) {
      const img = document.createElement('img');
      img.className = 'press-reader__hero';
      img.src = data.image;
      img.alt = data.title || state.active.title;
      wrap.append(img);
    }

    const body = document.createElement('div');
    body.className = 'press-reader__body';
    const items = data.paragraphs?.length
      ? data.paragraphs
      : [data.description || state.active.summary].filter(Boolean);
    for (const text of items) {
      const p = document.createElement('p');
      p.textContent = text;
      body.append(p);
    }
    if (!data.paragraphs?.length) {
      const note = document.createElement('p');
      note.textContent = 'This broadcast segment plays directly on the publisher page via Open source above.';
      body.append(note);
    }

    wrap.append(body);
    els.modalBody.replaceChildren(wrap);
  } catch {
    const err = document.createElement('div');
    err.className = 'press-reader';
    const p = document.createElement('p');
    p.textContent = state.active.summary || 'Could not load article text right now. Use Open source above to view the original page.';
    err.append(p);
    els.modalBody.replaceChildren(err);
  }
}

function openItem(item) {
  state.active = {
    id: item.id,
    mode: item.mode || 'reader',
    embedUrl: item.embedUrl,
    sourceUrl: item.sourceUrl,
    title: `${item.outlet}: ${item.title}`,
    summary: item.summary || '',
    canIframe: item.mode === 'iframe'
  };

  els.modalTitle.textContent = state.active.title;
  els.modalExternal.href = state.active.sourceUrl;
  els.modalToggle.hidden = !state.active.canIframe;
  els.modalToggle.textContent = state.active.mode === 'iframe' ? 'Reader view' : 'Video embed';

  if (state.active.mode === 'iframe') renderIframeView();
  else renderReaderView();

  if (!els.modal.open) els.modal.showModal();
}

els.filters?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-press-filter]');
  if (!btn) return;
  state.filter = btn.dataset.pressFilter;
  renderList();
});

els.modalToggle?.addEventListener('click', () => {
  state.active.mode = state.active.mode === 'iframe' ? 'reader' : 'iframe';
  els.modalToggle.textContent = state.active.mode === 'iframe' ? 'Reader view' : 'Video embed';
  if (state.active.mode === 'iframe') renderIframeView();
  else renderReaderView();
});

els.modalClose?.addEventListener('click', () => {
  els.modalBody.replaceChildren();
  els.modal.close();
});
els.modal?.addEventListener('close', () => els.modalBody.replaceChildren());
els.modal?.addEventListener('click', (e) => {
  if (e.target === els.modal) {
    els.modalBody.replaceChildren();
    els.modal.close();
  }
});

document.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-open-featured]');
  if (!trigger) return;
  const item = state.items.find((it) => it.id === trigger.dataset.openFeatured);
  if (item) openItem(item);
});

async function init() {
  initSiteNav();
  try {
    const res = await fetch('./data/press.json', { cache: 'no-store' });
    const data = await res.json();
    state.items = data.items || [];
    renderList();
  } catch {
    if (els.count) els.count.textContent = 'Could not load press archive.';
  }
}

init();
