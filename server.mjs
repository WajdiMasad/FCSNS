import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, renameSync, copyFileSync, unlinkSync } from 'node:fs';
import { join, extname, resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { scanGallery, writeGalleryManifest } from './scripts/sync-gallery.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const WEB_MEDIA_ROOT = resolve(ROOT, 'media-web');
const DELETED_MEDIA_ROOT = resolve(ROOT, '.deleted-media');
const THUMB_DIR = join(ROOT, '.thumb-cache');
const CURATOR_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const PORT = Number(process.env.PORT || 4173);

mkdirSync(THUMB_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/mp4',
  '.webm': 'video/webm',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const PRESS_SOURCES = {
  'coast-2026': {
    outlet: 'The Coast',
    url: 'https://www.thecoast.ca/news-opinion/from-fiesta-stage-to-festival-headliner-filipino-talent-takes-centre-stage-in-halifax/'
  },
  'coast-2025': {
    outlet: 'The Coast',
    url: 'https://www.thecoast.ca/news-opinion/philippine-fiesta-halifax-returns-with-message-of-unity-after-vancouver-tragedy-34972786/'
  },
  'cbc-2024': {
    outlet: 'CBC News Nova Scotia',
    url: 'https://www.cbc.ca/player/play/video/9.6418722'
  },
  'yt-2024': {
    outlet: 'YouTube Community',
    url: 'https://www.youtube.com/watch?v=L7H-sHnTzU8'
  },
  'cbc-2023': {
    outlet: 'CBC News Nova Scotia',
    url: 'https://www.cbc.ca/news/canada/nova-scotia/filipino-fiesta-celebration-heritage-culture-1.6888093'
  },
  'global-2023': {
    outlet: 'Global News Morning Halifax',
    url: 'https://globalnews.ca/video/9777703/filipino-cultural-society-will-host-philippine-fiesta'
  }
};

function decodeHtmlEntities(str) {
  return str
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, '’')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rdquo;/g, '”')
    .replace(/&ldquo;/g, '“')
    .replace(/&hellip;/g, '...')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchArticleSummary(id) {
  const entry = PRESS_SOURCES[id];
  if (!entry) return null;
  const r = await fetch(entry.url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
  });
  if (!r.ok) {
    return { id, outlet: entry.outlet, url: entry.url, status: r.status, title: '', description: '', image: '', paragraphs: [] };
  }
  const html = await r.text();
  const title = decodeHtmlEntities(
    /<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i.exec(html)?.[1]
    || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
    || ''
  );
  const description = decodeHtmlEntities(
    /<meta[^>]+(?:name="description"|property="og:description")[^>]+content="([^"]*)"/i.exec(html)?.[1] || ''
  );
  const image = /<meta[^>]+property="og:image"[^>]+content="([^"]*)"/i.exec(html)?.[1] || '';
  const published = /<meta[^>]+(?:property="article:published_time"|itemprop="datePublished")[^>]+content="([^"]*)"/i.exec(html)?.[1] || '';

  const stripped = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(?:header|nav|footer)\b[^>]*>[\s\S]*?<\/(?:header|nav|footer)>/gi, ' ');
  const bodySlice = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(stripped)?.[1]
    || /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(stripped)?.[1]
    || stripped;

  const skipPattern = /^(Menu|Sign In|Social Sharing|Estimated \d+ minute|The audio version|©|Copyright|All rights reserved|Subscribe|Advertisement|[.#@]|\w+\s*\{)/i;
  const paragraphs = [];
  const seen = new Set();
  for (const match of bodySlice.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const clean = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, ' '));
    if (clean.length < 55 || skipPattern.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    paragraphs.push(clean);
    if (paragraphs.length >= 10) break;
  }

  return { id, outlet: entry.outlet, url: entry.url, status: r.status, title, description, image, published, paragraphs };
}

let cachedManifest = null;
let cachedAt = 0;

function isLocalCuratorRequest(req) {
  if (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID) {
    return false;
  }
  const host = String(req.headers.host || '').toLowerCase();
  if (!host.startsWith('localhost:') && !host.startsWith('127.0.0.1:')) {
    return false;
  }
  const remote = req.socket?.remoteAddress || '';
  return remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
}

function resolveCuratorPaths(rawSrc) {
  const clean = String(rawSrc || '').split('?')[0].replace(/^\.?\/+/, '');
  if (!clean) return null;
  let segments;
  try {
    segments = clean.split('/').map((s) => decodeURIComponent(s));
  } catch {
    return null;
  }
  if (segments.length < 2 || segments[0] !== 'media-web') return null;
  if (segments.some((s) => !s || s === '.' || s === '..')) return null;

  const mediaPath = resolve(ROOT, ...segments);
  const relInMedia = relative(WEB_MEDIA_ROOT, mediaPath);
  if (!relInMedia || relInMedia.startsWith('..') || isAbsolute(relInMedia)) return null;
  if (!CURATOR_IMAGE_EXTS.has(extname(mediaPath).toLowerCase())) return null;

  const trashPath = resolve(DELETED_MEDIA_ROOT, relInMedia);
  const relInTrash = relative(DELETED_MEDIA_ROOT, trashPath);
  if (!relInTrash || relInTrash.startsWith('..') || isAbsolute(relInTrash)) return null;

  return { mediaPath, trashPath, relInMedia };
}

function moveFileSafe(srcPath, dstPath) {
  mkdirSync(dirname(dstPath), { recursive: true });
  try {
    renameSync(srcPath, dstPath);
  } catch {
    copyFileSync(srcPath, dstPath);
    unlinkSync(srcPath);
  }
}

function readJsonBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 32768) {
        rejectBody(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        rejectBody(new Error('Invalid JSON'));
      }
    });
    req.on('error', rejectBody);
  });
}

function getManifest(force = false) {
  const now = Date.now();
  if (force || !cachedManifest || now - cachedAt > 15000) {
    cachedManifest = scanGallery(ROOT);
    cachedAt = now;
  }
  return cachedManifest;
}

const thumbInFlight = new Map();
const workerQueue = [];
let psWorker = null;
let busy = false;

function ensureWorker() {
  if (psWorker && !psWorker.killed) return psWorker;
  const script = `
Add-Type -AssemblyName System.Drawing
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]82)
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $parts = $line -split '\\|', 3
  if ($parts.Length -lt 3) { [Console]::Out.WriteLine("ERR|bad"); continue }
  $src = $parts[0]; $dst = $parts[1]; $maxW = [int]$parts[2]
  try {
    $img = [System.Drawing.Image]::FromFile($src)
    try {
      $prop = $img.PropertyItems | Where-Object { $_.Id -eq 0x0112 } | Select-Object -First 1
      if ($prop) {
        $ori = [BitConverter]::ToUInt16($prop.Value, 0)
        if ($ori -eq 3) { $img.RotateFlip([System.Drawing.RotateFlipType]::Rotate180FlipNone) }
        elseif ($ori -eq 6) { $img.RotateFlip([System.Drawing.RotateFlipType]::Rotate90FlipNone) }
        elseif ($ori -eq 8) { $img.RotateFlip([System.Drawing.RotateFlipType]::Rotate270FlipNone) }
      }
      if ($img.Width -le $maxW -and $img.Height -le $maxW) {
        $img.Save($dst, $jpegCodec, $encParams)
      } else {
        $scale = [Math]::Min($maxW / [double]$img.Width, $maxW / [double]$img.Height)
        $nw = [Math]::Max(1, [int][Math]::Round($img.Width * $scale))
        $nh = [Math]::Max(1, [int][Math]::Round($img.Height * $scale))
        $bmp = New-Object System.Drawing.Bitmap($nw, $nh)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($img, 0, 0, $nw, $nh)
        $bmp.Save($dst, $jpegCodec, $encParams)
        $g.Dispose()
        $bmp.Dispose()
      }
      [Console]::Out.WriteLine("OK")
    } finally {
      $img.Dispose()
    }
  } catch {
    [Console]::Out.WriteLine("ERR|" + $_.Exception.Message)
  }
}
`;
  psWorker = spawn('powershell', ['-NoProfile', '-Command', script], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buffer = '';
  psWorker.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      const current = workerQueue.shift();
      busy = false;
      if (current) current.resolve(line.startsWith('OK'));
      pumpQueue();
    }
  });
  psWorker.on('error', () => {
    psWorker = null;
    busy = false;
    while (workerQueue.length) {
      workerQueue.shift().resolve(false);
    }
  });
  psWorker.on('exit', () => {
    psWorker = null;
    busy = false;
    while (workerQueue.length) {
      workerQueue.shift().resolve(false);
    }
  });
  return psWorker;
}

function pumpQueue() {
  if (busy || workerQueue.length === 0) return;
  const item = workerQueue[0];
  busy = true;
  const proc = ensureWorker();
  proc.stdin.write(`${item.src}|${item.dst}|${item.maxW}\n`);
}

function getThumbnail(absPath, mtimeMs, maxW = 900) {
  if (process.platform !== 'win32') return Promise.resolve(null);
  const key = createHash('sha1').update(`${absPath}:${mtimeMs}:${maxW}`).digest('hex');
  const dst = join(THUMB_DIR, `${key}.jpg`);
  if (existsSync(dst)) return Promise.resolve(dst);
  if (thumbInFlight.has(dst)) return thumbInFlight.get(dst);

  const p = new Promise((resolveThumb) => {
    workerQueue.push({
      src: absPath,
      dst,
      maxW,
      resolve: (ok) => {
        thumbInFlight.delete(dst);
        resolveThumb(ok && existsSync(dst) ? dst : null);
      }
    });
    pumpQueue();
  });
  thumbInFlight.set(dst, p);
  return p;
}

const server = createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/api/gallery') {
    const refresh = reqUrl.searchParams.get('refresh') === '1';
    const data = getManifest(refresh);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify(data));
    return;
  }

  if (pathname === '/api/curator-status') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ enabled: isLocalCuratorRequest(req) }));
    return;
  }

  if ((pathname === '/api/curator/delete' || pathname === '/api/curator/restore') && req.method === 'POST') {
    if (!isLocalCuratorRequest(req)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Local curator endpoints are only available on localhost.' }));
      return;
    }
    try {
      const body = await readJsonBody(req);
      const paths = resolveCuratorPaths(body?.src);
      if (!paths) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Invalid photo path.' }));
        return;
      }
      const isRestore = pathname === '/api/curator/restore';
      const fromPath = isRestore ? paths.trashPath : paths.mediaPath;
      const toPath = isRestore ? paths.mediaPath : paths.trashPath;
      if (!existsSync(fromPath)) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Photo file not found.' }));
        return;
      }
      moveFileSafe(fromPath, toPath);
      cachedManifest = writeGalleryManifest(ROOT);
      cachedAt = Date.now();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, src: body.src, action: isRestore ? 'restored' : 'deleted' }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err.message || 'Curator operation failed.' }));
    }
    return;
  }

  if (pathname === '/api/article') {
    const id = reqUrl.searchParams.get('id') || '';
    if (!PRESS_SOURCES[id]) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Unknown article id' }));
      return;
    }
    try {
      const article = await fetchArticleSummary(id);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
      res.end(JSON.stringify(article));
    } catch {
      const fallback = PRESS_SOURCES[id];
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ id, outlet: fallback.outlet, url: fallback.url, status: 0, title: '', description: '', image: '', paragraphs: [] }));
    }
    return;
  }

  let relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const absPath = resolve(ROOT, relPath);

  if (!absPath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  if (!existsSync(absPath) || statSync(absPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = extname(absPath).toLowerCase();
  const isImage = ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp';
  const isVideo = ext === '.mp4' || ext === '.mov' || ext === '.webm' || ext === '.m4v';
  const stat = statSync(absPath);

  if (isImage && reqUrl.searchParams.get('thumb') === '1' && stat.size > 350000) {
    const thumbPath = await getThumbnail(absPath, stat.mtimeMs, 900);
    if (thumbPath) {
      const tStat = statSync(thumbPath);
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': tStat.size,
        'Cache-Control': 'public, max-age=86400'
      });
      createReadStream(thumbPath).pipe(res);
      return;
    }
  }

  const type = MIME[ext] || 'application/octet-stream';

  if (isVideo) {
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? Math.min(parseInt(parts[1], 10), stat.size - 1) : stat.size - 1;
      if (Number.isNaN(start) || start >= stat.size || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': type,
        'Cache-Control': 'public, max-age=86400'
      });
      if (req.method === 'HEAD') { res.end(); return; }
      const stream = createReadStream(absPath, { start, end });
      res.on('close', () => stream.destroy());
      stream.pipe(res);
      return;
    }
    res.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': stat.size,
      'Content-Type': type,
      'Cache-Control': 'public, max-age=86400'
    });
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = createReadStream(absPath);
    res.on('close', () => stream.destroy());
    stream.pipe(res);
    return;
  }

  const headers = {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': isImage ? 'public, max-age=86400' : 'no-cache'
  };
  if (isImage && reqUrl.searchParams.get('download') === '1') {
    const cleanName = relPath.split(/[\\/]/).pop().replace(/["\r\n]/g, '_');
    headers['Content-Disposition'] = `attachment; filename="${cleanName}"`;
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(absPath).pipe(res);
});

server.listen(PORT, () => {
  const m = getManifest(true);
  console.log(`FCSNS Philippine Fiesta gallery running at http://localhost:${PORT}`);
  for (const y of m.years) {
    const vid = y.highlightVideos?.length ? ` + ${y.highlightVideos.map((v) => v.fileName).join(', ')}` : '';
    console.log(`  ${y.year} (${y.folder}): ${y.photoCount} photos${vid} [${y.status}]`);
  }
});
