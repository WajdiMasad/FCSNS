function resolveCssColor(tokenName, fallbackHex) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(tokenName).trim();
  if (!raw) return fallbackHex;
  const cvs = document.createElement('canvas');
  cvs.width = 1;
  cvs.height = 1;
  const ctx = cvs.getContext('2d');
  if (!ctx) return fallbackHex;
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function buildJeepneySvg(flipLeft) {
  const blue = resolveCssColor('--ph-blue', '#0038a8');
  const red = resolveCssColor('--ph-red', '#ce1126');
  const sun = resolveCssColor('--ph-sun', '#fcd116');
  const white = resolveCssColor('--ph-white', '#f7f5f0');
  const dark = resolveCssColor('--color-paper', '#1d1916');
  const glass = resolveCssColor('--color-paper-2', '#28231f');
  const flipAttr = flipLeft ? ' transform="translate(112,0) scale(-1,1)"' : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="24" viewBox="0 0 112 48"><g${flipAttr}>`
    + `<rect x="14" y="6" width="54" height="2.5" rx="1" fill="${white}"/>`
    + `<path d="M12 11 H73 L76 14 H10 Z" fill="${white}"/>`
    + `<path d="M12 14 H76 L83 24 H10 V16 Z" fill="${blue}"/>`
    + `<rect x="15" y="16" width="13" height="7" rx="1" fill="${glass}"/>`
    + `<rect x="31" y="16" width="13" height="7" rx="1" fill="${glass}"/>`
    + `<rect x="47" y="16" width="13" height="7" rx="1" fill="${glass}"/>`
    + `<path d="M63 16 H74 L79 23 H63 Z" fill="${glass}"/>`
    + `<path d="M10 24 H84 L101 25 C103 25 104 27 104 30 V36 H10 Z" fill="${red}"/>`
    + `<path d="M72 24 L95 30 L72 36 Z" fill="${white}"/>`
    + `<circle cx="80" cy="30" r="3" fill="${sun}"/>`
    + `<circle cx="74.5" cy="26.5" r="1" fill="${sun}"/>`
    + `<circle cx="74.5" cy="33.5" r="1" fill="${sun}"/>`
    + `<circle cx="88.5" cy="30" r="1" fill="${sun}"/>`
    + `<rect x="12" y="23.5" width="60" height="2" fill="${sun}"/>`
    + `<rect x="12" y="26.5" width="56" height="1.5" fill="${white}"/>`
    + `<rect x="101" y="27" width="3" height="4" rx="1" fill="${sun}"/>`
    + `<rect x="102" y="33" width="5" height="3.5" rx="1.5" fill="${white}"/>`
    + `<rect x="7" y="33" width="4" height="3" rx="1" fill="${white}"/>`
    + `<circle cx="29" cy="38" r="6.5" fill="${dark}" stroke="${white}" stroke-width="2"/>`
    + `<circle cx="29" cy="38" r="2.2" fill="${sun}"/>`
    + `<circle cx="84" cy="38" r="6.5" fill="${dark}" stroke="${white}" stroke-width="2"/>`
    + `<circle cx="84" cy="38" r="2.2" fill="${sun}"/>`
    + `</g></svg>`;
}

function svgToPngCursor(svg, hx, hy) {
  return new Promise((resolve) => {
    const img = new Image();
    const b64 = `data:image/svg+xml;base64,${btoa(svg)}`;
    img.onload = () => {
      const cvs = document.createElement('canvas');
      cvs.width = 56;
      cvs.height = 24;
      const ctx = cvs.getContext('2d');
      if (!ctx) {
        resolve(`url("${b64}") ${hx} ${hy}`);
        return;
      }
      ctx.drawImage(img, 0, 0, 56, 24);
      resolve(`url("${cvs.toDataURL('image/png')}") ${hx} ${hy}`);
    };
    img.onerror = () => resolve(`url("${b64}") ${hx} ${hy}`);
    img.src = b64;
  });
}

export function wireJeepneyCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const svgRight = buildJeepneySvg(false);
  const svgLeft = buildJeepneySvg(true);

  let cursorRight = `url("data:image/svg+xml;base64,${btoa(svgRight)}") 52 14`;
  let cursorLeft = `url("data:image/svg+xml;base64,${btoa(svgLeft)}") 4 14`;
  let facingLeft = false;
  let lastX = null;

  const applyCursor = () => {
    document.documentElement.style.setProperty('--jeepney-cursor', facingLeft ? cursorLeft : cursorRight);
  };

  applyCursor();

  // Upgrade to raster PNG cursor for guaranteed support across Windows Chromium & Edge
  svgToPngCursor(svgRight, 52, 14).then((val) => { cursorRight = val; applyCursor(); });
  svgToPngCursor(svgLeft, 4, 14).then((val) => { cursorLeft = val; applyCursor(); });

  window.addEventListener('pointermove', (e) => {
    if (lastX !== null) {
      const dx = e.clientX - lastX;
      if (dx < -6 && !facingLeft) {
        facingLeft = true;
        applyCursor();
      } else if (dx > 6 && facingLeft) {
        facingLeft = false;
        applyCursor();
      }
    }
    lastX = e.clientX;
  }, { passive: true });
}
