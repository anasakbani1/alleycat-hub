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
const PLAQUE_FILES = [
  '4edjcn.webp',
  'p89q15.webp',
  'ofnp89.webp',
  'c2bnkg.webp',
  'drzuc4.webp',
  'kpur4k.webp'
];

const DEFAULT_CREATIONS = [
  { id: 'init-1', title: 'Signature Showcase I', url: 'https://files.catbox.moe/53yznd.png', createdAt: 'Featured' },
  { id: 'init-2', title: 'Signature Showcase II', url: 'https://files.catbox.moe/31q3ah.png', createdAt: 'Featured' },
  { id: 'init-3', title: 'Animated Signature I', url: 'https://files.catbox.moe/rfiu5j.gif', createdAt: 'Animated' },
  { id: 'init-4', title: 'Signature Showcase III', url: 'https://files.catbox.moe/qncta8.png', createdAt: 'Featured' },
  { id: 'init-5', title: 'Signature Showcase IV', url: 'https://files.catbox.moe/otnhgr.png', createdAt: 'Featured' },
  { id: 'init-6', title: 'Animated Signature II', url: 'https://files.catbox.moe/chuqit.gif', createdAt: 'Animated' }
];

const DEFAULT_TRADERS = [
  { id: 'tt-1', badge: 'VERIFIED PARTNER', name: 'Trusted Trader I', url: 'https://files.catbox.moe/cspqmx.png', note: '100% Mug-Free & Verified by AlleyCat0101' },
  { id: 'tt-2', badge: 'VERIFIED PARTNER', name: 'Trusted Trader II', url: 'https://files.catbox.moe/gnupi1.png', note: '100% Mug-Free & Verified by AlleyCat0101' }
];

const memoryStore = {
  alleycat_creations: [...DEFAULT_CREATIONS],
  alleycat_traders: [...DEFAULT_TRADERS]
};

let cachedPlaque = null;
const finalPlaqueCache = new Map();

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

async function getList(key, fallback) {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    try {
      const res = await fetch(`${UPSTASH_URL}/get/${key}`, {
        headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` }
      });
      const data = await res.json();
      if (data && data.result) {
        const parsed = JSON.parse(data.result);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      await saveList(key, fallback);
      return fallback;
    } catch (e) {
      console.error(`Upstash read fallback (${key}):`, e.message);
    }
  }
  return memoryStore[key];
}

async function saveList(key, list) {
  memoryStore[key] = list;
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    await fetch(`${UPSTASH_URL}/set/${key}`, {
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
async function buildPlaqueBuffer(file) {
  if (finalPlaqueCache.has(file)) return finalPlaqueCache.get(file);

  if (!cachedPlaque) {
    const rawPlaque = await fetchBuffer(PLAQUE_URL);
    const trimmed = await sharp(rawPlaque).trim().ensureAlpha().toBuffer();

    // Remove light-grey outer matte pixels around the curved plaque so corners stay transparent
    const { data, info } = await sharp(trimmed).raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 185 && g > 185 && b > 185 && Math.abs(r - g) < 18 && Math.abs(g - b) < 18) {
        data[i + 3] = 0;
      }
    }

    cachedPlaque = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 }
    })
      .trim()
      .resize({ width: 560, height: 112, fit: 'fill' })
      // Brighten the dark crimson interior to a lighter, richer ruby red
      .modulate({ brightness: 1.55, saturation: 1.25 })
      .linear(1.08, 12)
      .png()
      .toBuffer();
  }

  const rawText = await fetchBuffer(`https://files.catbox.moe/${file}`);
  const textOverlay = await sharp(rawText)
    .trim()
    .resize({ width: 345, height: 66, fit: 'inside' })
    .png()
    .toBuffer();

  const meta = await sharp(textOverlay).metadata();
  const left = Math.round((560 - meta.width) / 2);
  const top = Math.round((112 - meta.height) / 2);

  const output = await sharp(cachedPlaque)
    .composite([{ input: textOverlay, left, top }])
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();

  finalPlaqueCache.set(file, output);
  return output;
}




app.get('/ping', (req, res) => res.status(200).send('OK'));

app.get('/plaque', async (req, res) => {
  try {
    const file = String(req.query.text || '').trim();
    if (!/^[a-zA-Z0-9_-]+\.(webp|png)$/.test(file)) {
      return res.status(400).send('Invalid text asset filename');
    }
    const output = await buildPlaqueBuffer(file);
    res.set({
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=604800, immutable'
    });
    res.send(output);
  } catch (err) {
    console.error('Plaque error:', err.message);
    res.status(500).send('Plaque generation error');
  }
});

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
    .subtitle { max-width: 600px; margin: 0 auto; font-size: 14px; line-height: 1.6; color: #e5b8c0; }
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
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; }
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
    .footer-note { margin-top: 34px; text-align: center; font-size: 12px; color: #b8828d; }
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

app.get('/latest-creations', async (req, res) => {
  const creations = await getList('alleycat_creations', DEFAULT_CREATIONS);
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

app.get('/trusted-traders', async (req, res) => {
  const traders = await getList('alleycat_traders', DEFAULT_TRADERS);
  const cardsHtml = traders.map((trader) => `
    <article class="card">
      <img src="${escapeHtml(trader.url)}" alt="${escapeHtml(trader.name)}" loading="lazy" />
      <div class="card-badge">${escapeHtml(trader.badge || 'VERIFIED PARTNER')}</div>
      <h3>${escapeHtml(trader.name)}</h3>
      <p>${escapeHtml(trader.note || '100% Mug-Free & Verified by AlleyCat0101')}</p>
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

app.get('/admin', async (req, res) => {
  const creations = await getList('alleycat_creations', DEFAULT_CREATIONS);
  const traders = await getList('alleycat_traders', DEFAULT_TRADERS);

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AlleyCat0101 — Hub Manager</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #0d0306; color: #fce7eb; font-family: Arial, Helvetica, sans-serif; padding: 24px 14px 48px; }
    .box { max-width: 680px; margin: 0 auto; background: #1c040a; border: 2px solid #d48c70; border-radius: 16px; padding: 22px; }
    h1 { font-family: Georgia, serif; color: #ffd7c2; font-size: 24px; margin-bottom: 6px; text-align: center; }
    p.sub { text-align: center; color: #d8a6b0; font-size: 13px; margin-bottom: 18px; }
    label { display: block; font-size: 12px; font-weight: bold; color: #f3b59b; margin: 12px 0 6px; }
    select, input[type="text"], input[type="password"], input[type="file"] {
      width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #d48c70;
      background: #100205; color: #ffffff; font-size: 14px;
    }
    button {
      margin-top: 16px; width: 100%; padding: 12px; border-radius: 999px; border: 1px solid #d48c70;
      background: linear-gradient(180deg, #590d22, #2b0510); color: #ffd7c2; font-weight: bold; font-size: 14px; cursor: pointer;
    }
    .status { margin-top: 12px; text-align: center; font-size: 13px; color: #86efac; }
    .err { color: #fda4af; }
    .list { margin-top: 24px; border-top: 1px solid rgba(212,140,112,0.3); padding-top: 16px; }
    .item { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #120206; border: 1px solid rgba(212,140,112,0.4); border-radius: 10px; padding: 8px 12px; margin-bottom: 10px; }
    .item img { width: 64px; height: 42px; object-fit: cover; border-radius: 6px; }
    .item-title { flex: 1; font-size: 13px; color: #ffd7c2; }
    .del-btn { width: auto; margin: 0; padding: 6px 12px; font-size: 12px; background: #4c0519; }
  </style>
</head>
<body>
  <div class="box">
    <h1>AlleyCat0101 Hub Manager</h1>
    <p class="sub">Add new artwork to Latest Creations or add partners to Trusted Traders.</p>

    <label>Dashboard Password</label>
    <input type="password" id="pw" placeholder="Enter password" />

    <label>Target Page</label>
    <select id="section" onchange="toggleNote()">
      <option value="creations">Latest Creations (/latest-creations)</option>
      <option value="traders">Trusted Traders (/trusted-traders)</option>
    </select>

    <label id="titleLabel">Creation Title</label>
    <input type="text" id="title" placeholder="e.g., Custom Animated Signature" />

    <div id="noteWrap" style="display:none;">
      <label>Trader Note / Description</label>
      <input type="text" id="note" placeholder="e.g., 100% Mug-Free & Verified by AlleyCat0101" />
    </div>

    <label>Option A: Choose Image / GIF from Device</label>
    <input type="file" id="fileInput" accept="image/*" />

    <label>Option B: Or Paste Direct Image URL (Catbox / ImgBB)</label>
    <input type="text" id="urlInput" placeholder="https://files.catbox.moe/..." />

    <button onclick="publishItem()">Publish Now</button>
    <div id="status" class="status"></div>

    <div class="list">
      <label style="margin-bottom:10px;">Latest Creations (${creations.length})</label>
      ${creations.map((c) => `
        <div class="item">
          <img src="${escapeHtml(c.url)}" alt="" />
          <div class="item-title">${escapeHtml(c.title)}</div>
          <button class="del-btn" onclick="deleteItem('creations','${escapeHtml(c.id)}')">Delete</button>
        </div>
      `).join('')}
    </div>

    <div class="list">
      <label style="margin-bottom:10px;">Trusted Traders (${traders.length})</label>
      ${traders.map((t) => `
        <div class="item">
          <img src="${escapeHtml(t.url)}" alt="" />
          <div class="item-title">${escapeHtml(t.name)}</div>
          <button class="del-btn" onclick="deleteItem('traders','${escapeHtml(t.id)}')">Delete</button>
        </div>
      `).join('')}
    </div>
  </div>

  <script>
    function toggleNote() {
      const sec = document.getElementById('section').value;
      document.getElementById('noteWrap').style.display = sec === 'traders' ? 'block' : 'none';
      document.getElementById('titleLabel').textContent = sec === 'traders' ? 'Trader Name & ID' : 'Creation Title';
    }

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
        const section = document.getElementById('section').value;
        const title = document.getElementById('title').value.trim() || (section === 'traders' ? 'Verified Trader' : 'New Creation');
        const note = document.getElementById('note').value.trim() || '100% Mug-Free & Verified by AlleyCat0101';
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

        const res = await fetch('/api/' + section, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, title, note, url: imageUrl })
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

    async function deleteItem(section, id) {
      const password = document.getElementById('pw').value.trim();
      const status = document.getElementById('status');
      if (!password) {
        status.className = 'status err';
        status.textContent = 'Enter your password above before deleting.';
        return;
      }
      const res = await fetch('/api/' + section + '/' + encodeURIComponent(id), {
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

app.post('/api/creations', async (req, res) => {
  const { password, title, url } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong password' });
  if (!url) return res.status(400).json({ error: 'Image URL is required' });
  const list = await getList('alleycat_creations', DEFAULT_CREATIONS);
  const entry = {
    id: 'c-' + Date.now(),
    title: String(title || 'New Creation').slice(0, 80),
    url: String(url),
    createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  };
  await saveList('alleycat_creations', [entry, ...list]);
  res.json({ ok: true });
});

app.delete('/api/creations/:id', async (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong password' });
  const list = await getList('alleycat_creations', DEFAULT_CREATIONS);
  await saveList('alleycat_creations', list.filter((item) => item.id !== req.params.id));
  res.json({ ok: true });
});

app.post('/api/traders', async (req, res) => {
  const { password, title, note, url } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong password' });
  if (!url) return res.status(400).json({ error: 'Image URL is required' });
  const list = await getList('alleycat_traders', DEFAULT_TRADERS);
  const entry = {
    id: 'tt-' + Date.now(),
    badge: 'VERIFIED PARTNER',
    name: String(title || 'Verified Trader').slice(0, 80),
    note: String(note || '100% Mug-Free & Verified by AlleyCat0101').slice(0, 140),
    url: String(url)
  };
  await saveList('alleycat_traders', [entry, ...list]);
  res.json({ ok: true });
});

app.delete('/api/traders/:id', async (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong password' });
  const list = await getList('alleycat_traders', DEFAULT_TRADERS);
  await saveList('alleycat_traders', list.filter((item) => item.id !== req.params.id));
  res.json({ ok: true });
});

app.get('/', (req, res) => res.redirect('/latest-creations'));

Promise.all(PLAQUE_FILES.map((f) => buildPlaqueBuffer(f).catch(() => null)))
  .then(() => console.log('All 6 plaques pre-warmed in RAM'));

app.listen(PORT, () => {
  console.log(`AlleyCat0101 Hub running on port ${PORT}`);
});
