const express = require('express');
const sharp = require('sharp');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true, limit: '12mb' }));

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'alleycat2026';

const PLAQUE_URL = 'https://files.catbox.moe/bwzxxx.png';

const DEFAULT_CREATIONS = [
  { id: 'init-1', title: 'Signature Showcase I', url: 'https://files.catbox.moe/53yznd.png', createdAt: 'Featured' },
  { id: 'init-2', title: 'Signature Showcase II', url: 'https://files.catbox.moe/31q3ah.png', createdAt: 'Featured' },
  { id: 'init-3', title: 'Animated Signature I', url: 'https://files.catbox.moe/rfiu5j.gif', createdAt: 'Animated' },
  { id: 'init-4', title: 'Signature Showcase III', url: 'https://files.catbox.moe/qncta8.png', createdAt: 'Featured' },
  { id: 'init-5', title: 'Signature Showcase IV', url: 'https://files.catbox.moe/otnhgr.png', createdAt: 'Featured' },
  { id: 'init-6', title: 'Animated Signature II', url: 'https://files.catbox.moe/chuqit.gif', createdAt: 'Animated' }
];

const TRUSTED_TRADERS = [
  { id: 'tt-1', badge: 'VERIFIED PARTNER', name: 'Trusted Trader I', url: 'https://files.catbox.moe/cspqmx.png', note: '100% Mug-Free & Verified by AlleyCat0101' },
  { id: 'tt-2', badge: 'VERIFIED PARTNER', name: 'Trusted Trader II', url: 'https://files.catbox.moe/gnupi1.png', note: '100% Mug-Free & Verified by AlleyCat0101' }
];

let memoryCreations = [...DEFAULT_CREATIONS];
let cachedPlaque = null;
const textBufferCache = new Map();

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

async function getCreations() {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    try {
      const res = await fetch(`${UPSTASH_URL}/get/alleycat_creations`, {
        headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` }
      });
      const data = await res.json();
      if (data && data.result) {
        const parsed = JSON.parse(data.result);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      await saveCreations(DEFAULT_CREATIONS);
      return DEFAULT_CREATIONS;
    } catch (e) {
      console.error('Upstash read fallback:', e.message);
    }
  }
  return memoryCreations;
}

async function saveCreations(list) {
  memoryCreations = list;
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    await fetch(`${UPSTASH_URL}/set/alleycat_creations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${UPSTASH_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(list)
    });
  }
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Fetch failed (${res.status}) for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

// Health check for UptimeRobot
app.get('/ping', (req, res) => res.status(200).send('OK'));

// 1. DYNAMIC PLAQUE COMPOSITOR FOR TORN SIGNATURE
app.get('/plaque', async (req, res) => {
  try {
    const file = String(req.query.text || '').trim();
    if (!/^[a-zA-Z0-9_-]+\.(webp|png)$/.test(file)) {
      return res.status(400).send('Invalid text asset filename');
    }

    if (!cachedPlaque) {
      const rawPlaque = await fetchBuffer(PLAQUE_URL);
      cachedPlaque = await sharp(rawPlaque)
        .trim()
        .resize({ width: 640, height: 150, fit: 'fill' })
        .png()
        .toBuffer();
    }

    let textOverlay = textBufferCache.get(file);
    if (!textOverlay) {
      const rawText = await fetchBuffer(`https://files.catbox.moe/${file}`);
      textOverlay = await sharp(rawText)
        .trim()
        .resize({ width: 430, height: 105, fit: 'inside' })
        .png()
        .toBuffer();
      textBufferCache.set(file, textOverlay);
    }

    const output = await sharp(cachedPlaque)
      .composite([{ input: textOverlay, gravity: 'center' }])
      .png()
      .toBuffer();

    res.set({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400'
    });
    res.send(output);
  } catch (err) {
    console.error('Plaque error:', err.message);
    res.status(500).send('Plaque generation error');
  }
});

// SHARED LUXURY CRIMSON & ROSE-GOLD THEME WRAPPER (NO CROSS-PAGE LINKS)
function renderShell({ title, eyebrow, heading, subtitle, bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      background-color: #0d0306;
      background-image:
        radial-gradient(circle at 20% 10%, rgba(190, 24, 60, 0.22) 0%, transparent 45%),
        radial-gradient(circle at 80% 85%, rgba(212, 140, 112, 0.16) 0%, transparent 45%);
      color: #fce7eb;
      font-family: Georgia, "Times New Roman", serif;
      padding: 28px 16px 56px;
    }
    .wrap { max-width: 920px; margin: 0 auto; }
    .hero {
      background: linear-gradient(160deg, #24050d 0%, #130206 100%);
      border: 2px solid #d48c70;
      border-radius: 18px;
      padding: 28px 20px;
      text-align: center;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.7), inset 0 0 24px rgba(212, 140, 112, 0.14);
      margin-bottom: 26px;
    }
    .eyebrow {
      display: inline-block;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11px;
      font-weight: bold;
      letter-spacing: 2px;
      color: #f3b59b;
      border: 1px solid rgba(212, 140, 112, 0.5);
      background: rgba(212, 140, 112, 0.1);
      padding: 4px 14px;
      border-radius: 999px;
      margin-bottom: 12px;
      text-transform: uppercase;
    }
    h1 {
      font-size: clamp(26px, 5vw, 40px);
      color: #ffd7c2;
      text-shadow: 0 2px 14px rgba(212, 140, 112, 0.45);
      letter-spacing: 1px;
      margin-bottom: 8px;
    }
    .subtitle {
      max-width: 600px;
      margin: 0 auto;
      font-size: 14px;
      line-height: 1.6;
      color: #e5b8c0;
    }
    .cta-bar { margin-top: 18px; display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
    .btn {
      display: inline-block;
      padding: 9px 18px;
      border-radius: 999px;
      border: 1px solid #d48c70;
      background: linear-gradient(180deg, #3b0916, #1f040b);
      color: #ffd7c2;
      text-decoration: none;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 12px;
      font-weight: bold;
      letter-spacing: 0.8px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 20px;
    }
    .card {
      background: linear-gradient(180deg, #1f040b 0%, #120206 100%);
      border: 1.5px solid #d48c70;
      border-radius: 14px;
      padding: 14px;
      text-align: center;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
    }
    .card img {
      width: 100%;
      height: auto;
      border-radius: 10px;
      border: 1px solid rgba(212, 140, 112, 0.35);
      display: block;
      margin: 0 auto 12px;
    }
    .card-badge {
      display: inline-block;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10px;
      font-weight: bold;
      letter-spacing: 1.4px;
      color: #f3b59b;
      background: rgba(212, 140, 112, 0.14);
      padding: 3px 10px;
      border-radius: 999px;
      margin-bottom: 6px;
    }
    .card h3 { font-size: 17px; color: #ffd7c2; margin-bottom: 4px; }
    .card p { font-size: 12.5px; color: #d8a6b0; }
    .footer-note {
      margin-top: 34px;
      text-align: center;
      font-size: 12px;
      color: #b8828d;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div class="eyebrow">${escapeHtml(eyebrow)}</div>
      <h1>${escapeHtml(heading)}</h1>
      <p class="subtitle">${escapeHtml(subtitle)}</p>
      <div class="cta-bar">
        <a class="btn" href="https://www.torn.com/profiles.php?XID=4382051" target="_blank">View AlleyCat0101 on Torn</a>
        <a class="btn" href="https://www.torn.com/forums.php#/p=threads&amp;f=23&amp;t=16614507&amp;b=0&amp;a=0" target="_blank">Commission a Design</a>
      </div>
    </header>
    ${bodyHtml}
    <div class="footer-note">AlleyCat0101 (#4382051) &bull; Where Lucky Finds Meet Creative Minds.</div>
  </div>
</body>
</html>`;
}

// 2. STANDALONE LATEST CREATIONS PAGE
app.get('/latest-creations', async (req, res) => {
  const creations = await getCreations();
  const cardsHtml = creations.map((item) => `
    <article class="card">
      <img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.title)}" loading="lazy" />
      <div class="card-badge">${escapeHtml(item.createdAt || 'PORTFOLIO')}</div>
      <h3>${escapeHtml(item.title)}</h3>
    </article>
  `).join('');

  res.send(renderShell({
    title: 'AlleyCat0101 — Latest Creations',
    eyebrow: 'ALLEY CAT’S LUCKY DESIGN • PORTFOLIO',
    heading: 'Latest Creations',
    subtitle: 'Custom Torn City profile signatures, animated banners, and bespoke gothic-luxury graphics crafted by AlleyCat0101.',
    bodyHtml: `<section class="grid">${cardsHtml}</section>`
  }));
});

// 3. STANDALONE TRUSTED TRADERS HALL OF FAME PAGE
app.get('/trusted-traders', (req, res) => {
  const cardsHtml = TRUSTED_TRADERS.map((trader) => `
    <article class="card">
      <img src="${escapeHtml(trader.url)}" alt="${escapeHtml(trader.name)}" />
      <div class="card-badge">${escapeHtml(trader.badge)}</div>
      <h3>${escapeHtml(trader.name)}</h3>
      <p>${escapeHtml(trader.note)}</p>
    </article>
  `).join('');

  res.send(renderShell({
    title: 'AlleyCat0101 — Trusted Traders Hall of Fame',
    eyebrow: 'VERIFIED TRADING PARTNERS • HALL OF FAME',
    heading: "Alley Cat's Trusted Traders",
    subtitle: 'Hand-picked, 100% mug-free Torn City traders personally vouched for by AlleyCat0101 (#4382051).',
    bodyHtml: `<section class="grid">${cardsHtml}</section>`
  }));
});

// 4. PASSWORD-PROTECTED UPLOAD DASHBOARD FOR ALLEY
app.get('/admin', async (req, res) => {
  const creations = await getCreations();
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AlleyCat0101 — Creations Manager</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #0d0306; color: #fce7eb; font-family: Arial, Helvetica, sans-serif; padding: 24px 14px 48px; }
    .box { max-width: 680px; margin: 0 auto; background: #1c040a; border: 2px solid #d48c70; border-radius: 16px; padding: 22px; }
    h1 { font-family: Georgia, serif; color: #ffd7c2; font-size: 24px; margin-bottom: 6px; text-align: center; }
    p.sub { text-align: center; color: #d8a6b0; font-size: 13px; margin-bottom: 18px; }
    label { display: block; font-size: 12px; font-weight: bold; color: #f3b59b; margin: 12px 0 6px; }
    input[type="text"], input[type="password"], input[type="file"] {
      width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #d48c70;
      background: #100205; color: #ffffff; font-size: 14px;
    }
    button {
      margin-top: 16px; width: 100%; padding: 12px; border-radius: 999px; border: 1px solid #d48c70;
      background: linear-gradient(180deg, #590d22, #2b0510); color: #ffd7c2; font-weight: bold; font-size: 14px; cursor: pointer;
    }
    .status { margin-top: 12px; text-align: center; font-size: 13px; color: #86efac; }
    .err { color: #fda4af; }
    .list { margin-top: 26px; border-top: 1px solid rgba(212,140,112,0.3); padding-top: 18px; }
    .item { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #120206; border: 1px solid rgba(212,140,112,0.4); border-radius: 10px; padding: 8px 12px; margin-bottom: 10px; }
    .item img { width: 64px; height: 42px; object-fit: cover; border-radius: 6px; }
    .item-title { flex: 1; font-size: 13px; color: #ffd7c2; }
    .del-btn { width: auto; margin: 0; padding: 6px 12px; font-size: 12px; background: #4c0519; }
  </style>
</head>
<body>
  <div class="box">
    <h1>AlleyCat0101 Creations Upload</h1>
    <p class="sub">Upload a new creation directly from your device or paste a Catbox link.</p>

    <label>Dashboard Password</label>
    <input type="password" id="pw" placeholder="Enter password" />

    <label>Creation Title</label>
    <input type="text" id="title" placeholder="e.g., Custom Animated Signature" />

    <label>Option A: Choose Image / GIF from Device</label>
    <input type="file" id="fileInput" accept="image/*" />

    <label>Option B: Or Paste Direct Image URL (Catbox / ImgBB)</label>
    <input type="text" id="urlInput" placeholder="https://files.catbox.moe/..." />

    <button onclick="publishItem()">Publish to Latest Creations</button>
    <div id="status" class="status"></div>

    <div class="list">
      <label style="margin-bottom:10px;">Published Creations (${creations.length})</label>
      ${creations.map((c) => `
        <div class="item">
          <img src="${escapeHtml(c.url)}" alt="" />
          <div class="item-title">${escapeHtml(c.title)}</div>
          <button class="del-btn" onclick="deleteItem('${escapeHtml(c.id)}')">Delete</button>
        </div>
      `).join('')}
    </div>
  </div>

  <script>
    async function uploadToCatbox(file) {
      const fd = new FormData();
      fd.append('reqtype', 'fileupload');
      fd.append('fileToUpload', file);
      const res = await fetch('https://catbox.moe/user/api.php', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Catbox upload failed');
      const link = (await res.text()).trim();
      if (!link.startsWith('https://')) throw new Error('Invalid Catbox response');
      return link;
    }

    async function publishItem() {
      const status = document.getElementById('status');
      status.className = 'status';
      status.textContent = 'Uploading & saving...';
      try {
        const password = document.getElementById('pw').value.trim();
        const title = document.getElementById('title').value.trim() || 'New Creation';
        const file = document.getElementById('fileInput').files[0];
        let imageUrl = document.getElementById('urlInput').value.trim();

        if (file) {
          try {
            imageUrl = await uploadToCatbox(file);
          } catch (e) {
            imageUrl = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(r.result);
              r.onerror = reject;
              r.readAsDataURL(file);
            });
          }
        }

        if (!imageUrl) throw new Error('Please choose a file or paste an image URL.');

        const res = await fetch('/api/creations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, title, url: imageUrl })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save');

        status.textContent = 'Published! Reloading...';
        setTimeout(() => location.reload(), 700);
      } catch (err) {
        status.className = 'status err';
        status.textContent = err.message;
      }
    }

    async function deleteItem(id) {
      const password = document.getElementById('pw').value.trim();
      const status = document.getElementById('status');
      if (!password) {
        status.className = 'status err';
        status.textContent = 'Enter your password above before deleting.';
        return;
      }
      const res = await fetch('/api/creations/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      if (!res.ok) {
        status.className = 'status err';
        status.textContent = data.error || 'Delete failed';
        return;
      }
      location.reload();
    }
  </script>
</body>
</html>`);
});

// API: ADD CREATION
app.post('/api/creations', async (req, res) => {
  const { password, title, url } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Wrong password' });
  }
  if (!url) {
    return res.status(400).json({ error: 'Image URL is required' });
  }
  const list = await getCreations();
  const entry = {
    id: 'c-' + Date.now(),
    title: String(title || 'New Creation').slice(0, 80),
    url: String(url),
    createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  };
  await saveCreations([entry, ...list]);
  res.json({ ok: true });
});

// API: DELETE CREATION
app.delete('/api/creations/:id', async (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Wrong password' });
  }
  const list = await getCreations();
  const filtered = list.filter((item) => item.id !== req.params.id);
  await saveCreations(filtered);
  res.json({ ok: true });
});

app.get('/', (req, res) => res.redirect('/latest-creations'));

app.listen(PORT, () => {
  console.log(`AlleyCat0101 Hub running on port ${PORT}`);
});
