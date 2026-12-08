import { readdirSync, existsSync, openSync, readSync, closeSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, relative, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = join(ROOT, 'data', 'gallery.json');
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.m4v']);
const SKIP_EXTS = new Set(['.crdownload', '.tmp', '.part']);

const YEAR_NOTES = {
  2022: {
    venue: 'Garrison Grounds, Halifax',
    photoCredit: 'Will Film',
    summary: 'Photography by Will Film. Sinulog street parade, Sto. Niño procession, and community vendor booths on Citadel hill.',
    preferredCover: 'DSC01145.jpg',
    videoCredits: {
      '2022 Video.mp4': 'Will Film'
    }
  },
  2023: {
    venue: 'Garrison Grounds, Halifax',
    dateLabel: 'June 24, 2023',
    photoCredit: 'Will Film',
    summary: 'Photography by Will Film. Flag raising ceremony, main stage cultural showcase, and community booths at Garrison Grounds.',
    preferredCover: 'Philippine Fiesta-1.jpg',
    videoCredits: {
      '2023 Video.mp4': 'Will Film'
    }
  },
  2024: {
    venue: 'Garrison Grounds, Halifax',
    photoCredit: 'Will Film',
    summary: 'Photography by Will Film. Santacruzan procession, main stage music, traditional dance, and food tents on Citadel hill.',
    preferredCover: 'pf-12.jpg',
    videoCredits: {
      '2024 Video.mov': 'NAD Films',
      '2024 Video.mp4': 'NAD Films'
    }
  },
  2025: {
    venue: 'Garrison Grounds, Halifax',
    dateLabel: 'June 22, 2025',
    photoCredit: 'Will Film',
    summary: 'Photography by Will Film with aerial drone coverage, main stage performances, and community gathering at Garrison Grounds.',
    preferredCover: '_NAD7787.jpg',
    videoOrder: ['2025 Video #2.mp4', '2025 Video #2.mov', '2025 Video.mp4'],
    videoCredits: {
      '2025 Video #2.mov': 'NAD Films',
      '2025 Video #2.mp4': 'NAD Films',
      '2025 Video.mp4': 'Will Film'
    }
  },
  2026: {
    venue: 'Garrison Grounds, Halifax',
    dateLabel: 'June 2026',
    photoCredit: 'Ashley Cecilia Photography & Jeremy Buehler',
    summary: 'Main fiesta coverage by Ashley Cecilia Photography and Jeremy Buehler (Howling Wind Images), flag raising ceremony, 2026 highlight film, and after-party recap.',
    preferredCover: 'phfiesta2026day1-33.jpg',
    videoOrder: ['2026 Video.mp4', '2026 Video.mov', '2026 After Party Video.mp4'],
    videoLabels: {
      '2026 Video.mov': 'Highlight Film',
      '2026 Video.mp4': 'Highlight Film',
      '2026 After Party Video.mp4': '2026 After Party Video'
    },
    videoCredits: {
      '2026 After Party Video.mp4': 'Maki Studio'
    }
  }
};

function readImageDimensions(filePath, ext) {
  let fd;
  try {
    const fileSize = statSync(filePath).size;
    const readLen = Math.min(fileSize, 262144);
    const buf = Buffer.alloc(readLen);
    fd = openSync(filePath, 'r');
    const bytesRead = readSync(fd, buf, 0, readLen, 0);

    if (ext === '.png' && bytesRead >= 24) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }

    if (ext === '.jpg' || ext === '.jpeg') {
      let i = 2;
      let orientation = 1;
      let width = 0;
      let height = 0;

      while (i + 9 < bytesRead) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        if (marker === 0xe1 && i + 10 < bytesRead && buf.toString('ascii', i + 4, i + 8) === 'Exif') {
          const tiff = i + 10;
          if (tiff + 8 < bytesRead) {
            const le = buf.toString('ascii', tiff, tiff + 2) === 'II';
            const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
            const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
            const ifd = tiff + u32(tiff + 4);
            if (ifd + 2 < bytesRead) {
              const count = u16(ifd);
              for (let k = 0; k < count; k++) {
                const ent = ifd + 2 + k * 12;
                if (ent + 12 <= bytesRead && u16(ent) === 0x0112) {
                  orientation = u16(ent + 8);
                  break;
                }
              }
            }
          }
        }
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          height = buf.readUInt16BE(i + 5);
          width = buf.readUInt16BE(i + 7);
          break;
        }
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
          i += 2;
          continue;
        }
        const len = buf.readUInt16BE(i + 2);
        if (len < 2) break;
        i += 2 + len;
      }

      if (width > 0 && height > 0) {
        if (orientation >= 5 && orientation <= 8) {
          return { width: height, height: width };
        }
        return { width, height };
      }
    }
  } catch {
    // Fall back to default dimensions
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  return { width: 1600, height: 1067 };
}

function deriveAlbum(relPath) {
  const parts = relPath.split(/[\\/]/).slice(0, -1);
  for (const seg of parts) {
    const clean = seg.trim().toUpperCase();
    if (clean === 'JEREMY BUEHLER' || clean.includes('HOWLING WIND')) return 'Jeremy Buehler';
    if (clean === 'FLAG RAISING' || clean.startsWith('FLAG RAISING')) return 'Flag Raising';
    if (clean === 'WATERFRONT') return 'Waterfront';
    if (clean === 'NAD FILMS') return 'Aerial Drone';
    if (clean === 'ZOOM CALL SCREENSHOTS') return 'Community';
  }
  return 'Fiesta Grounds';
}

function priorityScore(relPath) {
  const upper = relPath.toUpperCase();
  if (upper.includes('NAD FILMS')) return 0;
  if (upper.includes('FIESTA') && upper.includes('PART 3')) return 0;
  if (upper.includes('FIESTA') && upper.includes('PART 1')) return 1;
  if (upper.includes('WILL_S PHOTOS')) return 1;
  if (upper.includes('JEREMY BUEHLER') || upper.includes('HOWLING WIND')) return 2;
  if (upper.includes('FIESTA')) return 2;
  if (upper.includes('FLAG RAISING')) return 3;
  if (upper.includes('WATERFRONT')) return 4;
  if (upper.includes('ZOOM')) return 6;
  return 5;
}

function derivePhotoCredit(year, album, yearCredit) {
  if (year === 2026) {
    return album === 'Jeremy Buehler' ? 'Jeremy Buehler' : 'Ashley Cecilia Photography';
  }
  return yearCredit || null;
}

function toWebPath(relFromRoot) {
  return relFromRoot.split(/[\\/]/).map((s) => encodeURIComponent(s)).join('/');
}

export function scanGallery(rootDir = ROOT) {
  const webMediaDir = join(rootDir, 'media-web');
  const mediaRoot = existsSync(webMediaDir) ? webMediaDir : rootDir;
  const entries = readdirSync(mediaRoot, { withFileTypes: true });
  const yearDirs = [];
  const highlightVideos = new Map();

  for (const ent of entries) {
    if (ent.isFile()) {
      const ext = extname(ent.name).toLowerCase();
      const vMatch = /^(20\d{2})\b[^.]*\.(mp4|mov|webm|m4v)$/i.exec(ent.name);
      if (vMatch && VIDEO_EXTS.has(ext)) {
        const yNum = Number(vMatch[1]);
        const full = join(mediaRoot, ent.name);
        const sizeMB = Number((statSync(full).size / 1048576).toFixed(1));
        const rel = relative(rootDir, full);
        const list = highlightVideos.get(yNum) || [];
        list.push({
          fileName: ent.name,
          src: toWebPath(rel),
          sizeMB
        });
        highlightVideos.set(yNum, list);
      }
      continue;
    }
    if (!ent.isDirectory()) continue;
    const match = /^(20\d{2})\b/.exec(ent.name);
    if (!match) continue;
    if (/images?$/i.test(ent.name.trim()) || /^\d{4}$/.test(ent.name.trim())) {
      yearDirs.push({ year: Number(match[1]), folder: ent.name, fullPath: join(mediaRoot, ent.name) });
    }
  }

  const years = yearDirs.map(({ year, folder, fullPath }) => {
    const photos = [];
    let videoCount = 0;
    let heicCount = 0;
    let pendingFiles = 0;

    function walk(dir) {
      const children = readdirSync(dir, { withFileTypes: true });
      for (const ch of children) {
        const abs = join(dir, ch.name);
        if (ch.isDirectory()) {
          walk(abs);
          continue;
        }
        const ext = extname(ch.name).toLowerCase();
        if (SKIP_EXTS.has(ext)) {
          pendingFiles++;
          continue;
        }
        if (ext === '.mov' || ext === '.mp4') {
          videoCount++;
          continue;
        }
        if (ext === '.heic') {
          heicCount++;
          continue;
        }
        if (!IMAGE_EXTS.has(ext)) continue;

        const relFromYear = relative(fullPath, abs);
        const relFromRoot = relative(rootDir, abs);
        const { width, height } = readImageDimensions(abs, ext);
        const album = deriveAlbum(relFromYear);
        const credit = derivePhotoCredit(year, album, YEAR_NOTES[year]?.photoCredit);
        photos.push({
          id: `${year}-${photos.length + 1}`,
          name: ch.name.replace(/\.[^.]+$/, ''),
          fileName: ch.name,
          src: toWebPath(relFromRoot),
          album,
          ...(credit ? { credit } : {}),
          width,
          height,
          _prio: priorityScore(relFromYear)
        });
      }
    }

    walk(fullPath);
    photos.sort((a, b) => {
      if (a._prio !== b._prio) return a._prio - b._prio;
      return a.src.localeCompare(b.src, undefined, { numeric: true });
    });

    for (const p of photos) delete p._prio;

    const albumCounts = {};
    for (const p of photos) {
      albumCounts[p.album] = (albumCounts[p.album] || 0) + 1;
    }

    const meta = YEAR_NOTES[year] || {
      venue: 'Garrison Grounds, Halifax',
      summary: `Philippine Fiesta ${year} photo archive.`
    };

    const orderList = Array.isArray(meta.videoOrder)
      ? meta.videoOrder.map((n) => n.toLowerCase())
      : [];
    const rawCredits = meta.videoCredits || {};
    const creditByLower = Object.fromEntries(
      Object.entries(rawCredits).map(([k, v]) => [k.toLowerCase(), v])
    );
    const rawLabels = meta.videoLabels || {};
    const labelByLower = Object.fromEntries(
      Object.entries(rawLabels).map(([k, v]) => [k.toLowerCase(), v])
    );
    const videos = (highlightVideos.get(year) || [])
      .map((v) => {
        const credit = rawCredits[v.fileName] || creditByLower[v.fileName.toLowerCase()] || null;
        const label = rawLabels[v.fileName] || labelByLower[v.fileName.toLowerCase()] || null;
        return {
          ...v,
          ...(credit ? { credit } : {}),
          ...(label ? { label } : {})
        };
      })
      .sort((a, b) => {
        const aPos = orderList.indexOf(a.fileName.toLowerCase());
        const bPos = orderList.indexOf(b.fileName.toLowerCase());
        if (aPos !== -1 || bPos !== -1) {
          return (aPos === -1 ? Number.MAX_SAFE_INTEGER : aPos) - (bPos === -1 ? Number.MAX_SAFE_INTEGER : bPos);
        }
        const aNum = /#(\d+)/.exec(a.fileName)?.[1];
        const bNum = /#(\d+)/.exec(b.fileName)?.[1];
        const aOrd = aNum ? Number(aNum) : 1;
        const bOrd = bNum ? Number(bNum) : 1;
        if (aOrd !== bOrd) return aOrd - bOrd;
        return a.fileName.localeCompare(b.fileName, undefined, { numeric: true });
      });
    const highlightVideo = videos[0] || null;
    const status = photos.length > 0 ? 'ready' : (videos.length > 0 ? 'video-only' : 'pending');
    const preferred = meta.preferredCover
      ? photos.find((p) => p.fileName.toLowerCase() === meta.preferredCover.toLowerCase())
      : null;
    const cover = preferred || photos.find((p) => p.width > p.height) || photos[0] || null;

    return {
      year,
      folder,
      status,
      venue: meta.venue,
      ...(meta.photoCredit ? { photoCredit: meta.photoCredit } : {}),
      dateLabel: meta.dateLabel || `Summer ${year}`,
      summary: photos.length > 0
        ? meta.summary
        : (videos.length > 0
          ? `Highlight film from the ${year} Philippine Fiesta at Garrison Grounds. Full photo set coming soon.`
          : 'Photos from this year are not ready yet.'),
      photoCount: photos.length,
      videoCount,
      heicCount,
      pendingFiles,
      highlightVideo,
      highlightVideos: videos,
      albums: Object.entries(albumCounts).map(([name, count]) => ({ name, count })),
      cover,
      photos
    };
  });

  years.sort((a, b) => {
    const aHasPhotos = a.photoCount > 0 ? 0 : 1;
    const bHasPhotos = b.photoCount > 0 ? 0 : 1;
    if (aHasPhotos !== bHasPhotos) return aHasPhotos - bHasPhotos;
    return b.year - a.year;
  });

  return {
    generatedAt: new Date().toISOString(),
    society: 'Filipino Cultural Society of Nova Scotia',
    shortName: 'FCSNS',
    event: 'Philippine Fiesta',
    venue: 'Garrison Grounds, Halifax',
    years
  };
}

export function writeGalleryManifest(rootDir = ROOT) {
  const manifest = scanGallery(rootDir);
  const out = join(rootDir, 'data', 'gallery.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifest = writeGalleryManifest(ROOT);
  for (const y of manifest.years) {
    const vid = y.highlightVideos?.length ? ` + ${y.highlightVideos.map((v) => v.fileName).join(', ')}` : '';
    console.log(`${y.year} (${y.folder}): ${y.photoCount} photos${vid} [${y.status}]`);
  }
}
