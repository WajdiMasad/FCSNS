import { initSiteNav } from './nav.js';

const BATCH_SIZE = 24;

const state = {
  manifest: null,
  activeYear: null,
  activeAlbum: 'All',
  layoutMode: 'masonry',
  shuffled: false,
  filteredPhotos: [],
  renderedCount: 0,
  colEls: [],
  colHeights: [],
  colCount: 3,
  gridEl: null,
  statusEl: null,
  loadBtnEl: null,
  sentinelEl: null,
  sentinelObserver: null,
  lightboxIndex: -1,
  slideshowTimer: null,
  autoplayVideo: false,
  soundEnabled: false,
  activeVideoIndex: 0,
  curating: false,
  deleting: false,
  deletedHistory: []
};

const els = {
  heroVideo: document.getElementById('hero-video'),
  heroVideoToggle: document.getElementById('hero-video-toggle'),
  heroSoundToggle: document.getElementById('hero-sound-toggle'),
  editionsGrid: document.getElementById('editions-grid'),
  yearTabs: document.getElementById('year-tabs'),
  activeHeading: document.getElementById('active-year-heading'),
  activeMeta: document.getElementById('active-year-meta'),
  albumFilters: document.getElementById('album-filters'),
  layoutToggle: document.getElementById('toggle-layout'),
  shuffleToggle: document.getElementById('toggle-shuffle'),
  curatorBanner: document.getElementById('curator-banner'),
  curatorStatus: document.getElementById('curator-status'),
  curatorUndo: document.getElementById('curator-undo'),
  galleryStage: document.getElementById('gallery-stage'),
  lightbox: document.getElementById('lightbox'),
  lightboxStage: document.getElementById('lightbox-stage'),
  lightboxImg: document.getElementById('lightbox-img'),
  lightboxTitle: document.getElementById('lightbox-title'),
  lightboxCaption: document.getElementById('lightbox-caption'),
  lightboxDelete: document.getElementById('lightbox-delete'),
  lightboxSlideshow: document.getElementById('lightbox-slideshow'),
  lightboxOriginal: document.getElementById('lightbox-original'),
  lightboxClose: document.getElementById('lightbox-close'),
  lightboxPrev: document.getElementById('lightbox-prev'),
  lightboxNext: document.getElementById('lightbox-next')
};

function fmtNum(n) {
  return new Intl.NumberFormat('en-CA').format(n);
}

function getTargetColumnCount() {
  if (window.innerWidth <= 960) return 2;
  return 3;
}

function shuffleCopy(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function fetchManifest(refresh = false) {
  const apiUrl = refresh ? '/api/gallery?refresh=1' : '/api/gallery';
  try {
    const res = await fetch(apiUrl, { cache: 'no-store' });
    if (res.ok) return await res.json();
  } catch {
    // Fall back to static manifest when served without Node API
  }
  const fallback = await fetch('./data/gallery.json', { cache: 'no-store' });
  if (!fallback.ok) throw new Error('Could not load gallery manifest.');
  return await fallback.json();
}

function getInitialYear(years) {
  const hashMatch = /year=(20\d{2})/.exec(window.location.hash);
  if (hashMatch) {
    const target = Number(hashMatch[1]);
    if (years.some((y) => y.year === target)) return target;
  }
  const firstReady = years.find((y) => y.status === 'ready');
  return firstReady ? firstReady.year : years[0]?.year;
}

function updateHeroCounts(years) {
  for (const y of years) {
    const badge = document.querySelector(`[data-year-count="${y.year}"]`);
    if (badge) {
      const vidCount = y.highlightVideos?.length || (y.highlightVideo ? 1 : 0);
      if (y.photoCount > 0) {
        badge.textContent = vidCount > 1
          ? `${fmtNum(y.photoCount)} + ${vidCount} videos`
          : (vidCount === 1 ? `${fmtNum(y.photoCount)} + video` : `${fmtNum(y.photoCount)} photos`);
      } else if (vidCount > 0) {
        badge.textContent = vidCount > 1 ? `${vidCount} videos` : 'Highlight video';
      } else {
        badge.textContent = 'Not ready';
      }
    }
  }
}

function renderEditions(years) {
  if (!els.editionsGrid) return;
  els.editionsGrid.replaceChildren();
  for (const y of years) {
    const card = document.createElement('a');
    card.href = els.galleryStage ? `#year=${y.year}` : `./gallery.html#year=${y.year}`;
    if (els.galleryStage) card.dataset.selectYear = String(y.year);
    const hasPhotos = y.photoCount > 0;
    const vidCount = y.highlightVideos?.length || (y.highlightVideo ? 1 : 0);
    card.className = `edition-card${!hasPhotos ? ' edition-card--pending' : ''}`;

    if (hasPhotos && y.cover) {
      const img = document.createElement('img');
      img.className = 'edition-card__img';
      img.src = `./${y.cover.src}?thumb=1`;
      img.width = y.cover.width;
      img.height = y.cover.height;
      img.alt = `${y.year} Philippine Fiesta at Garrison Grounds`;
      img.loading = 'lazy';
      img.decoding = 'async';

      const scrim = document.createElement('div');
      scrim.className = 'edition-card__scrim';
      scrim.setAttribute('aria-hidden', 'true');
      card.append(img, scrim);
    }

    const body = document.createElement('div');
    body.className = 'edition-card__body';

    const yr = document.createElement('span');
    yr.className = 'edition-card__year';
    yr.textContent = String(y.year);

    const count = document.createElement('span');
    count.className = 'edition-card__count';
    if (hasPhotos) {
      count.textContent = vidCount > 1
        ? `${fmtNum(y.photoCount)} photos, ${vidCount} highlight films`
        : (vidCount === 1 ? `${fmtNum(y.photoCount)} photos, highlight film` : `${fmtNum(y.photoCount)} photos`);
    } else if (vidCount > 0) {
      count.textContent = vidCount > 1 ? `${vidCount} highlight films ready, photos pending` : 'Highlight film ready, photos pending';
    } else {
      count.textContent = 'Not ready yet';
    }

    const desc = document.createElement('span');
    desc.className = 'edition-card__desc';
    desc.textContent = hasPhotos
      ? (y.albums.length > 1 ? y.albums.map((a) => a.name).join(', ') : y.venue)
      : `Waiting for finished photos in ${y.folder}`;

    body.append(yr, count, desc);
    card.append(body);
    els.editionsGrid.append(card);
  }
}

function renderYearTabs(years) {
  if (!els.yearTabs) return;
  els.yearTabs.replaceChildren();
  for (const y of years) {
    const btn = document.createElement('button');
    const selected = y.year === state.activeYear;
    btn.type = 'button';
    btn.role = 'tab';
    btn.id = `tab-${y.year}`;
    btn.className = 'year-tab';
    btn.dataset.tabYear = String(y.year);
    btn.setAttribute('aria-selected', String(selected));
    btn.tabIndex = selected ? 0 : -1;

    const yr = document.createElement('span');
    yr.className = 'year-tab__year';
    yr.textContent = String(y.year);

    const count = document.createElement('span');
    count.className = 'year-tab__count';
    if (y.photoCount > 0) {
      count.textContent = fmtNum(y.photoCount);
    } else if (y.highlightVideo) {
      count.textContent = 'Video';
    } else {
      count.textContent = 'Pending';
    }

    btn.append(yr, count);
    els.yearTabs.append(btn);
  }
}

function renderAlbumFilters(yearObj) {
  if (!els.albumFilters) return;
  els.albumFilters.replaceChildren();
  if (!yearObj || yearObj.status !== 'ready' || yearObj.albums.length <= 1) return;

  const choices = [{ name: 'All', count: yearObj.photoCount }, ...yearObj.albums];
  for (const ch of choices) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-chip';
    btn.setAttribute('aria-pressed', String(state.activeAlbum === ch.name));
    btn.textContent = `${ch.name} (${fmtNum(ch.count)})`;
    btn.addEventListener('click', () => {
      state.activeAlbum = ch.name;
      rebuildGalleryStage();
    });
    els.albumFilters.append(btn);
  }
}

function createPhotoCard(photo, idx, total) {
  const item = document.createElement('figure');
  item.className = 'masonry-item is-entering';
  item.dataset.photoSrc = photo.src;

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'masonry-item__open';
  openBtn.addEventListener('click', () => {
    const curIdx = state.filteredPhotos.indexOf(photo);
    if (curIdx !== -1) openLightbox(curIdx);
  });

  const img = document.createElement('img');
  img.src = `./${photo.src}?thumb=1`;
  img.width = photo.width;
  img.height = photo.height;
  img.style.aspectRatio = `${photo.width} / ${photo.height}`;
  img.loading = idx < 6 ? 'eager' : 'lazy';
  img.decoding = 'async';
  img.alt = `${state.activeYear} Philippine Fiesta, ${photo.album}, ${photo.name}`;

  const cap = document.createElement('span');
  cap.className = 'masonry-item__cap';
  const albumSpan = document.createElement('span');
  albumSpan.textContent = photo.album;
  const numSpan = document.createElement('span');
  numSpan.textContent = `${fmtNum(idx + 1)} of ${fmtNum(total)}`;
  cap.append(albumSpan, numSpan);

  openBtn.append(img, cap);

  const dl = document.createElement('a');
  dl.className = 'masonry-item__dl';
  dl.href = `./${photo.src}?download=1`;
  dl.download = photo.fileName || `${photo.name}.jpg`;
  dl.setAttribute('aria-label', `Download ${photo.name}`);
  dl.textContent = 'Download';

  if (state.curating) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'masonry-item__del';
    delBtn.setAttribute('aria-label', `Delete ${photo.name}`);
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      curatorDeletePhoto(photo, item);
    });
    item.append(openBtn, delBtn, dl);
  } else {
    item.append(openBtn, dl);
  }

  requestAnimationFrame(() => {
    item.classList.add('is-in');
  });

  return item;
}

function updateLoadFooter() {
  const total = state.filteredPhotos.length;
  if (state.statusEl) {
    state.statusEl.textContent = `Showing ${fmtNum(state.renderedCount)} of ${fmtNum(total)} photos in ${state.activeYear}`;
  }
  if (state.loadBtnEl) {
    if (state.renderedCount >= total) {
      state.loadBtnEl.hidden = true;
    } else {
      state.loadBtnEl.hidden = false;
      const nextBatch = Math.min(BATCH_SIZE, total - state.renderedCount);
      state.loadBtnEl.textContent = `Load ${nextBatch} more`;
    }
  }
}

// Appends only newly loaded photos without touching or reordering any existing photos
function appendBatch(count = BATCH_SIZE) {
  const total = state.filteredPhotos.length;
  if (state.renderedCount >= total) return;

  const start = state.renderedCount;
  const end = Math.min(start + count, total);

  for (let i = start; i < end; i++) {
    const photo = state.filteredPhotos[i];
    const card = createPhotoCard(photo, i, total);

    if (state.layoutMode === 'grid') {
      state.gridEl.append(card);
    } else {
      let shortest = 0;
      for (let c = 1; c < state.colHeights.length; c++) {
        if (state.colHeights[c] < state.colHeights[shortest]) shortest = c;
      }
      state.colEls[shortest].append(card);
      const ratio = photo.width > 0 ? (photo.height / photo.width) : 0.75;
      state.colHeights[shortest] += ratio + 0.08;
    }
  }

  state.renderedCount = end;
  updateLoadFooter();
}

function disconnectSentinel() {
  if (state.sentinelObserver) {
    state.sentinelObserver.disconnect();
    state.sentinelObserver = null;
  }
}

function setupSentinel() {
  disconnectSentinel();
  if (!state.sentinelEl || state.renderedCount >= state.filteredPhotos.length) return;
  state.sentinelObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting && state.renderedCount < state.filteredPhotos.length) {
        appendBatch(BATCH_SIZE);
        if (state.renderedCount >= state.filteredPhotos.length) {
          disconnectSentinel();
        }
      }
    }
  }, { rootMargin: '400px 0px' });
  state.sentinelObserver.observe(state.sentinelEl);
}

function renderPendingYear(yearObj, includeHighlight = false) {
  disconnectSentinel();
  const nodes = [];
  const videos = yearObj.highlightVideos?.length
    ? yearObj.highlightVideos
    : (yearObj.highlightVideo ? [yearObj.highlightVideo] : []);
  if (includeHighlight && videos.length > 0) {
    nodes.push(createHighlightSection(yearObj, videos));
  }
  const box = document.createElement('div');
  box.className = 'year-pending';

  const copy = document.createElement('div');
  copy.className = 'year-pending__copy';

  const h = document.createElement('h3');
  h.textContent = videos.length > 0
    ? `${yearObj.year} photos coming soon.`
    : `${yearObj.year} archive not ready yet.`;

  const p = document.createElement('p');
  p.textContent = `Photos from the ${yearObj.year} Philippine Fiesta at Garrison Grounds will publish automatically once finished JPG or PNG files are placed in ${yearObj.folder}.`;

  const actions = document.createElement('div');
  actions.className = 'year-pending__actions';

  const readyYear = state.manifest.years.find((y) => y.status === 'ready');
  if (readyYear) {
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn--primary';
    backBtn.textContent = `Browse ${readyYear.year} photos`;
    backBtn.addEventListener('click', () => selectYear(readyYear.year));
    actions.append(backBtn);
  }

  const recheckBtn = document.createElement('button');
  recheckBtn.type = 'button';
  recheckBtn.className = 'btn';
  recheckBtn.textContent = `Check ${yearObj.folder}`;

  const statusLine = document.createElement('p');
  statusLine.className = 'year-pending__status';
  statusLine.setAttribute('aria-live', 'polite');

  recheckBtn.addEventListener('click', async () => {
    recheckBtn.setAttribute('aria-busy', 'true');
    statusLine.textContent = `Checking ${yearObj.folder}…`;
    await reloadGallery(true);
    const updated = state.manifest.years.find((y) => y.year === yearObj.year);
    if (updated && updated.status === 'pending') {
      statusLine.textContent = `No finished JPG or PNG files found in ${yearObj.folder} yet.`;
    }
  });
  actions.append(recheckBtn);

  copy.append(h, p, actions, statusLine);

  const side = document.createElement('dl');
  side.className = 'grounds-facts';
  const rows = [
    ['Folder', yearObj.folder],
    ['Formats', 'JPG, JPEG, PNG, WebP'],
    ['Status', yearObj.pendingFiles > 0 ? `${yearObj.pendingFiles} incomplete downloads skipped` : 'Waiting for photos']
  ];
  for (const [label, value] of rows) {
    const row = document.createElement('div');
    row.className = 'grounds-facts__row';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    row.append(dt, dd);
    side.append(row);
  }

  box.append(copy, side);
  nodes.push(box);
  els.galleryStage.replaceChildren(...nodes);
}

function formatGalleryMeta(yearObj, photos) {
  const credits = [...new Set(photos.map((p) => p.credit || yearObj.photoCredit).filter(Boolean))];
  const creditPart = credits.length ? `, Photos by ${credits.join(' & ')}` : '';
  return `${yearObj.venue}${creditPart}, ${fmtNum(photos.length)} photographs`;
}

function rebuildGalleryStage(preserveCount = false) {
  if (!els.galleryStage) return;
  const years = state.manifest?.years || [];
  const yearObj = years.find((y) => y.year === state.activeYear) || years[0];
  if (!yearObj) return;

  els.galleryStage.querySelectorAll('video').forEach((v) => v.pause());
  renderYearTabs(years);
  renderAlbumFilters(yearObj);

  const hasPhotos = yearObj.photoCount > 0;
  if (els.layoutToggle) els.layoutToggle.hidden = !hasPhotos;
  if (els.shuffleToggle) els.shuffleToggle.hidden = !hasPhotos;

  if (!hasPhotos) {
    els.activeHeading.textContent = `${yearObj.year} Philippine Fiesta`;
    els.activeMeta.textContent = yearObj.highlightVideo
      ? `${yearObj.venue}, highlight film available`
      : `${yearObj.venue}, photos coming soon`;
    renderPendingYear(yearObj, true);
    return;
  }

  const basePhotos = state.activeAlbum === 'All'
    ? yearObj.photos
    : yearObj.photos.filter((p) => p.album === state.activeAlbum);

  state.filteredPhotos = state.shuffled ? shuffleCopy(basePhotos) : basePhotos;
  const targetCount = preserveCount ? Math.max(BATCH_SIZE, state.renderedCount) : BATCH_SIZE;

  els.activeHeading.textContent = `${yearObj.year} Philippine Fiesta`;
  els.activeMeta.textContent = formatGalleryMeta(yearObj, basePhotos);

  disconnectSentinel();

  const grid = document.createElement('div');
  grid.id = 'photo-grid';
  state.gridEl = grid;
  state.renderedCount = 0;
  state.colCount = getTargetColumnCount();

  if (state.layoutMode === 'grid') {
    grid.className = 'photo-uniform-grid';
    state.colEls = [];
    state.colHeights = [];
  } else {
    grid.className = 'masonry-columns';
    state.colEls = [];
    state.colHeights = [];
    for (let c = 0; c < state.colCount; c++) {
      const col = document.createElement('div');
      col.className = 'masonry-col';
      state.colEls.push(col);
      state.colHeights.push(0);
      grid.append(col);
    }
  }

  const sentinel = document.createElement('div');
  sentinel.className = 'gallery-sentinel';
  sentinel.setAttribute('aria-hidden', 'true');
  state.sentinelEl = sentinel;

  const moreWrap = document.createElement('div');
  moreWrap.className = 'gallery-more';
  const status = document.createElement('span');
  status.className = 'gallery-more__status';
  state.statusEl = status;

  const loadBtn = document.createElement('button');
  loadBtn.type = 'button';
  loadBtn.className = 'btn';
  loadBtn.addEventListener('click', () => appendBatch(BATCH_SIZE));
  state.loadBtnEl = loadBtn;

  moreWrap.append(status, loadBtn);

  const stageNodes = [];
  const videos = yearObj.highlightVideos?.length ? yearObj.highlightVideos : (yearObj.highlightVideo ? [yearObj.highlightVideo] : []);
  if (videos.length > 0) {
    stageNodes.push(createHighlightSection(yearObj, videos));
  }
  stageNodes.push(grid, sentinel, moreWrap);
  els.galleryStage.replaceChildren(...stageNodes);

  appendBatch(targetCount);
  setupSentinel();
}

function createHighlightSection(yearObj, videos) {
  const list = Array.isArray(videos) && videos.length
    ? videos
    : (yearObj.highlightVideos?.length ? yearObj.highlightVideos : (yearObj.highlightVideo ? [yearObj.highlightVideo] : []));
  const idx = Math.min(state.activeVideoIndex, list.length - 1);
  const currentVideo = list[idx];

  const wrap = document.createElement('div');
  wrap.className = 'year-highlight';

  const player = document.createElement('div');
  player.className = 'year-highlight__player';

  const video = document.createElement('video');
  video.controls = true;
  video.setAttribute('controlsList', 'nodownload noplaybackrate');
  video.disablePictureInPicture = true;
  video.playsInline = true;
  video.preload = state.autoplayVideo ? 'auto' : 'metadata';
  video.muted = !state.soundEnabled;
  video.addEventListener('contextmenu', (e) => e.preventDefault());
  const altPoster = yearObj.photos?.find((p, i) => i > 0 && p.width > p.height && p.src !== yearObj.photos[0]?.src && p.src !== yearObj.cover?.src);
  const posterPhoto = idx === 0 ? (altPoster || yearObj.cover) : null;
  if (posterPhoto) {
    video.poster = `./${posterPhoto.src}?thumb=1`;
  }
  const source = document.createElement('source');
  source.src = posterPhoto ? `./${currentVideo.src}` : `./${currentVideo.src}#t=0.5`;
  source.type = 'video/mp4';
  video.append(source);
  player.append(video);

  const info = document.createElement('div');
  info.className = 'year-highlight__info';

  const title = document.createElement('h4');
  title.textContent = currentVideo.label
    ? (currentVideo.label.startsWith(String(yearObj.year)) ? currentVideo.label : `${yearObj.year} ${currentVideo.label}`)
    : (list.length > 1 ? `${yearObj.year} Highlight Film ${idx + 1} of ${list.length}` : `${yearObj.year} Highlight Film`);

  const desc = document.createElement('p');
  desc.textContent = yearObj.summary;

  const credit = currentVideo.credit ? document.createElement('span') : null;
  if (credit) {
    credit.className = 'year-highlight__credit';
    credit.textContent = `Video by ${currentVideo.credit}`;
  }

  const meta = document.createElement('span');
  meta.className = 'year-highlight__meta';
  meta.textContent = list.length > 1
    ? `${yearObj.venue}, Film ${idx + 1} of ${list.length}`
    : `${yearObj.venue}, Official Fiesta Highlight`;

  if (list.length > 1) {
    const switcher = document.createElement('div');
    switcher.className = 'video-switcher';
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', `${yearObj.year} highlight videos`);
    list.forEach((v, vIdx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'filter-chip';
      chip.setAttribute('aria-pressed', String(vIdx === idx));
      chip.textContent = v.label
        ? v.label
        : (v.credit ? `Film ${vIdx + 1}: ${v.credit}` : `Film ${vIdx + 1}`);
      chip.addEventListener('click', () => {
        state.activeVideoIndex = vIdx;
        state.autoplayVideo = true;
        rebuildGalleryStage(true);
      });
      switcher.append(chip);
    });
    if (credit) {
      info.append(title, credit, switcher, desc, meta);
    } else {
      info.append(title, switcher, desc, meta);
    }
  } else if (credit) {
    info.append(title, credit, desc, meta);
  } else {
    info.append(title, desc, meta);
  }

  const actions = document.createElement('div');
  actions.className = 'year-highlight__actions';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'btn btn--primary btn--small';
  playBtn.textContent = 'Play highlight';
  playBtn.addEventListener('click', () => {
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });

  const soundBtn = document.createElement('button');
  soundBtn.type = 'button';
  soundBtn.className = 'btn btn--small';
  soundBtn.textContent = video.muted ? 'Unmute' : 'Mute';
  soundBtn.addEventListener('click', () => {
    video.muted = !video.muted;
    state.soundEnabled = !video.muted;
    soundBtn.textContent = video.muted ? 'Unmute' : 'Mute';
  });

  video.addEventListener('volumechange', () => {
    state.soundEnabled = !video.muted;
    soundBtn.textContent = video.muted ? 'Unmute' : 'Mute';
  });
  video.addEventListener('play', () => { playBtn.textContent = 'Pause highlight'; });
  video.addEventListener('pause', () => { playBtn.textContent = 'Play highlight'; });
  video.addEventListener('ended', () => { playBtn.textContent = 'Replay highlight'; });

  if (state.autoplayVideo) {
    state.autoplayVideo = false;
    video.autoplay = true;
    queueMicrotask(() => {
      video.play().catch(() => {
        video.muted = true;
        soundBtn.textContent = 'Unmute';
        video.play().catch(() => {});
      });
    });
  }

  if (yearObj.photoCount > 0) {
    const jumpLink = document.createElement('a');
    jumpLink.className = 'text-link';
    jumpLink.href = '#photo-grid';
    jumpLink.textContent = `Browse ${fmtNum(yearObj.photoCount)} photos`;
    actions.append(playBtn, soundBtn, jumpLink);
  } else {
    actions.append(playBtn, soundBtn);
  }
  info.append(actions);
  wrap.append(player, info);
  return wrap;
}

function stopSlideshow() {
  if (state.slideshowTimer) {
    clearInterval(state.slideshowTimer);
    state.slideshowTimer = null;
  }
  if (els.lightboxSlideshow) {
    els.lightboxSlideshow.textContent = 'Play slideshow';
    els.lightboxSlideshow.setAttribute('aria-pressed', 'false');
  }
}

function toggleSlideshow() {
  if (state.slideshowTimer) {
    stopSlideshow();
    return;
  }
  if (els.lightboxSlideshow) {
    els.lightboxSlideshow.textContent = 'Pause slideshow';
    els.lightboxSlideshow.setAttribute('aria-pressed', 'true');
  }
  state.slideshowTimer = setInterval(() => {
    if (!els.lightbox?.open) { stopSlideshow(); return; }
    const next = state.lightboxIndex + 1;
    if (next < state.filteredPhotos.length) {
      openLightbox(next);
    } else {
      stopSlideshow();
    }
  }, 4000);
}

function openLightbox(index) {
  const photo = state.filteredPhotos[index];
  if (!photo || !els.lightbox) return;
  state.lightboxIndex = index;
  els.lightboxImg.src = `./${photo.src}`;
  els.lightboxImg.alt = `${state.activeYear} Philippine Fiesta, ${photo.album}, ${photo.name}`;
  const yearObj = state.manifest?.years?.find((y) => y.year === state.activeYear);
  const photoCredit = photo.credit || yearObj?.photoCredit;
  if (photoCredit && photo.album !== photoCredit) {
    els.lightboxTitle.textContent = `${state.activeYear} Fiesta, ${photo.album} — Photo by ${photoCredit}`;
  } else if (photoCredit) {
    els.lightboxTitle.textContent = `${state.activeYear} Fiesta — Photo by ${photoCredit}`;
  } else {
    els.lightboxTitle.textContent = `${state.activeYear} Fiesta, ${photo.album}`;
  }
  els.lightboxCaption.textContent = `${photo.name} (${fmtNum(index + 1)} of ${fmtNum(state.filteredPhotos.length)})`;
  if (els.lightboxOriginal) {
    els.lightboxOriginal.href = `./${photo.src}?download=1`;
    els.lightboxOriginal.download = photo.fileName || `${photo.name}.jpg`;
  }
  els.lightboxPrev.disabled = index <= 0;
  els.lightboxNext.disabled = index >= state.filteredPhotos.length - 1;
  if (!els.lightbox.open) els.lightbox.showModal();
}

function stepLightbox(delta) {
  const next = state.lightboxIndex + delta;
  if (next >= 0 && next < state.filteredPhotos.length) {
    openLightbox(next);
  }
}

function selectYear(year, scroll = false, autoplay = true) {
  const num = Number(year);
  if (!state.manifest?.years.some((y) => y.year === num)) return;
  state.activeYear = num;
  state.activeAlbum = 'All';
  state.activeVideoIndex = 0;
  state.autoplayVideo = autoplay;
  history.replaceState(null, '', `#year=${num}`);
  rebuildGalleryStage(false);
  if (scroll) {
    document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' });
  }
}

function syncCuratorBanner() {
  if (!els.curatorBanner) return;
  const count = state.deletedHistory.length;
  if (els.curatorUndo) els.curatorUndo.disabled = count === 0 || state.deleting;
  if (els.curatorStatus) {
    els.curatorStatus.textContent = count > 0
      ? `Moved ${fmtNum(count)} photo${count === 1 ? '' : 's'} to .deleted-media/.`
      : 'Click Delete on any photo card or press Delete in lightbox. Removed files move safely to .deleted-media/.';
  }
}

async function detectCuratorMode() {
  if (!els.galleryStage || state.curating) return;
  const wantCurate = new URLSearchParams(window.location.search).get('curate') === '1';
  if (!wantCurate) return;
  try {
    const res = await fetch('/api/curator-status', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (!data?.enabled) return;
    state.curating = true;
    if (els.curatorBanner) els.curatorBanner.hidden = false;
    if (els.lightboxDelete) els.lightboxDelete.hidden = false;
    syncCuratorBanner();
  } catch {
    // Static host — curator stays off
  }
}

async function curatorDeletePhoto(photo, cardEl = null) {
  if (!state.curating || !photo || state.deleting) return;
  state.deleting = true;
  if (els.lightboxDelete) els.lightboxDelete.disabled = true;
  if (els.curatorUndo) els.curatorUndo.disabled = true;
  try {
    const res = await fetch('/api/curator/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ src: photo.src })
    });
    const out = await res.json();
    if (!res.ok || !out?.ok) throw new Error(out?.error || 'Could not delete photo.');

    const filteredIdx = state.filteredPhotos.indexOf(photo);
    const wasRendered = filteredIdx !== -1 && filteredIdx < state.renderedCount;
    if (filteredIdx !== -1) state.filteredPhotos.splice(filteredIdx, 1);
    if (wasRendered && state.renderedCount > 0) state.renderedCount--;

    const yearObj = state.manifest?.years?.find((y) => y.year === state.activeYear);
    if (yearObj) {
      const yIdx = yearObj.photos.indexOf(photo);
      if (yIdx !== -1) yearObj.photos.splice(yIdx, 1);
      yearObj.photoCount = yearObj.photos.length;
      const alb = yearObj.albums?.find((a) => a.name === photo.album);
      if (alb && alb.count > 0) alb.count--;
      const tabCountEl = document.querySelector(`#tab-${yearObj.year} .year-tab__count`);
      if (tabCountEl) tabCountEl.textContent = fmtNum(yearObj.photoCount);
      if (els.activeMeta) els.activeMeta.textContent = formatGalleryMeta(yearObj, state.filteredPhotos);
    }

    const domCard = cardEl || [...(state.gridEl?.querySelectorAll('.masonry-item') || [])].find((n) => n.dataset.photoSrc === photo.src);
    if (domCard) domCard.remove();
    if (state.renderedCount < state.filteredPhotos.length) {
      appendBatch(1);
    } else {
      updateLoadFooter();
    }

    state.deletedHistory.push({ photo, year: state.activeYear });
    syncCuratorBanner();

    if (els.lightbox?.open) {
      stopSlideshow();
      if (state.filteredPhotos.length === 0) {
        els.lightbox.close();
      } else {
        const nextIdx = Math.min(Math.max(filteredIdx, 0), state.filteredPhotos.length - 1);
        openLightbox(nextIdx);
      }
    }
  } catch (err) {
    if (els.curatorStatus) els.curatorStatus.textContent = err.message;
  } finally {
    state.deleting = false;
    if (els.lightboxDelete) els.lightboxDelete.disabled = false;
    syncCuratorBanner();
  }
}

async function curatorUndoLast() {
  if (!state.curating || state.deleting || state.deletedHistory.length === 0) return;
  const last = state.deletedHistory.pop();
  state.deleting = true;
  if (els.curatorUndo) els.curatorUndo.disabled = true;
  try {
    const res = await fetch('/api/curator/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ src: last.photo.src })
    });
    const out = await res.json();
    if (!res.ok || !out?.ok) throw new Error(out?.error || 'Could not restore photo.');
    state.activeYear = last.year;
    await reloadGallery(true);
    if (els.curatorStatus) {
      els.curatorStatus.textContent = `Restored ${last.photo.name}.`;
    }
  } catch (err) {
    state.deletedHistory.push(last);
    if (els.curatorStatus) els.curatorStatus.textContent = err.message;
  } finally {
    state.deleting = false;
    if (els.curatorUndo) els.curatorUndo.disabled = state.deletedHistory.length === 0;
  }
}

async function reloadGallery(refresh = false) {
  await detectCuratorMode();
  const data = await fetchManifest(refresh);
  state.manifest = data;
  if (!state.activeYear || !data.years.some((y) => y.year === state.activeYear)) {
    state.activeYear = getInitialYear(data.years);
  }
  updateHeroCounts(data.years);
  renderEditions(data.years);
  if (els.galleryStage) {
    rebuildGalleryStage(false);
    if (/year=20\d{2}/.test(window.location.hash)) {
      document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' });
    }
  }
}

function wireHeroVideo() {
  const video = els.heroVideo;
  if (!video) return;

  video.addEventListener('contextmenu', (e) => e.preventDefault());

  let userHeld = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let inView = true;

  const syncPlayState = () => {
    if (userHeld || !inView) {
      video.pause();
    } else {
      video.play().catch(() => {});
    }
    if (els.heroVideoToggle) {
      els.heroVideoToggle.textContent = userHeld ? 'Play film' : 'Pause film';
    }
  };

  if (els.heroVideoToggle) {
    els.heroVideoToggle.addEventListener('click', () => {
      userHeld = !userHeld;
      syncPlayState();
    });
  }

  if (els.heroSoundToggle) {
    els.heroSoundToggle.addEventListener('click', () => {
      video.muted = !video.muted;
      els.heroSoundToggle.textContent = video.muted ? 'Unmute' : 'Mute';
    });
  }

  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncPlayState();
  }, { threshold: 0.15 }).observe(video);

  syncPlayState();
}

function wireEvents() {
  wireHeroVideo();
  initSiteNav();

  window.addEventListener('resize', () => {
    const nextCols = getTargetColumnCount();
    if (state.layoutMode === 'masonry' && nextCols !== state.colCount && state.manifest) {
      rebuildGalleryStage(true);
    }
  });

  document.addEventListener('click', (e) => {
    const yearTrigger = e.target.closest('[data-select-year]');
    if (yearTrigger && els.galleryStage) {
      e.preventDefault();
      selectYear(yearTrigger.dataset.selectYear, true);
      return;
    }
    const tabTrigger = e.target.closest('[data-tab-year]');
    if (tabTrigger) {
      selectYear(tabTrigger.dataset.tabYear, false);
    }
  });

  window.addEventListener('hashchange', () => {
    if (!els.galleryStage) return;
    const match = /year=(20\d{2})/.exec(window.location.hash);
    if (match) {
      selectYear(match[1], true);
    }
  });

  els.yearTabs?.addEventListener('keydown', (e) => {
    const tabs = [...els.yearTabs.querySelectorAll('[role="tab"]')];
    const current = tabs.indexOf(document.activeElement);
    if (current < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = (current + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      selectYear(tabs[next].dataset.tabYear, false);
    }
  });

  els.layoutToggle?.addEventListener('click', () => {
    state.layoutMode = state.layoutMode === 'masonry' ? 'grid' : 'masonry';
    const isUniform = state.layoutMode === 'grid';
    els.layoutToggle.setAttribute('aria-pressed', String(isUniform));
    els.layoutToggle.textContent = isUniform ? 'Masonry view' : 'Uniform grid';
    rebuildGalleryStage(true);
  });

  els.shuffleToggle?.addEventListener('click', () => {
    state.shuffled = !state.shuffled;
    els.shuffleToggle.setAttribute('aria-pressed', String(state.shuffled));
    els.shuffleToggle.textContent = state.shuffled ? 'Reset order' : 'Shuffle';
    rebuildGalleryStage(false);
  });

  els.lightboxSlideshow?.addEventListener('click', toggleSlideshow);
  els.lightboxDelete?.addEventListener('click', () => {
    const cur = state.filteredPhotos[state.lightboxIndex];
    if (cur) curatorDeletePhoto(cur);
  });
  els.curatorUndo?.addEventListener('click', curatorUndoLast);
  els.lightboxClose?.addEventListener('click', () => { stopSlideshow(); els.lightbox.close(); });
  els.lightbox?.addEventListener('close', stopSlideshow);
  els.lightboxPrev?.addEventListener('click', () => { stopSlideshow(); stepLightbox(-1); });
  els.lightboxNext?.addEventListener('click', () => { stopSlideshow(); stepLightbox(1); });
  els.lightbox?.addEventListener('click', (e) => {
    if (e.target === els.lightbox) { stopSlideshow(); els.lightbox.close(); }
  });

  // Touch swipe inside lightbox
  let touchStartX = 0;
  els.lightboxStage?.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0]?.clientX || 0;
  }, { passive: true });
  els.lightboxStage?.addEventListener('touchend', (e) => {
    const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
    if (Math.abs(dx) > 48) {
      stopSlideshow();
      stepLightbox(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (!els.lightbox?.open) return;
    if (e.key === 'ArrowLeft') { stopSlideshow(); stepLightbox(-1); }
    if (e.key === 'ArrowRight') { stopSlideshow(); stepLightbox(1); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.curating) {
      e.preventDefault();
      const cur = state.filteredPhotos[state.lightboxIndex];
      if (cur) curatorDeletePhoto(cur);
    }
  });
}

wireEvents();
reloadGallery(false).catch((err) => {
  if (els.activeMeta) els.activeMeta.textContent = err.message;
});
