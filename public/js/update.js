// New-version indicator: while the app is open, check now and then whether a newer build has been
// deployed. If so, mark the tab (title dot + favicon dot) and show a bar that reloads on tap.
const EVERY = 60 * 1000;
let base = null, flagged = false;

async function current() {
  try {
    const r = await fetch('/api/version', { cache: 'no-store' });
    if (!r.ok) return null;
    return (await r.json()).id || null;
  } catch { return null; }
}

function dotIcon() {
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 64, 64);
    g.beginPath(); g.arc(48, 16, 14, 0, Math.PI * 2); g.fillStyle = '#1f1c26'; g.fill();
    g.beginPath(); g.arc(48, 16, 10, 0, Math.PI * 2); g.fillStyle = '#e0bf7c'; g.fill();
    try { link.href = c.toDataURL('image/png'); } catch { /* leave the plain icon */ }
  };
  img.src = link.href;
}

function flag() {
  if (flagged) return;
  flagged = true;
  document.title = '• Journey';
  dotIcon();
  const bar = document.createElement('button');
  bar.type = 'button';
  bar.className = 'updatebar';
  bar.innerHTML = '<span>Updated</span><b>Tap to reload</b>';
  bar.addEventListener('click', () => location.reload());
  document.body.appendChild(bar);
}

async function check() {
  if (flagged) return;
  const id = await current();
  if (!id) return;
  if (base === null) base = id;
  else if (id !== base) flag();
}

export function watchForUpdates() {
  check();
  setInterval(check, EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}
