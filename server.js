const express = require('express');
const sharp = require('sharp');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true, limit: '12mb' }));

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'alleycat2026';
const COUNTER_BG_URL = 'https://files.catbox.moe/gmanxs.png';

const DEFAULT_CREATIONS = [
  { id: 'init-1', title: 'Signature Showcase I', url: 'https://files.catbox.moe/53yznd.png', createdAt: 'Featured' },
  { id: 'init-2', title: 'Signature Showcase II', url: 'https://files.catbox.moe/31q3ah.png', createdAt: 'Featured' },
  { id: 'init-3', title: 'Animated Signature I', url: 'https://files.catbox.moe/rfiu5j.gif', createdAt: 'Animated' },
  { id: 'init-4', title: 'Signature Showcase III', url: 'https://files.catbox.moe/qncta8.png', createdAt: 'Featured' },
  { id: 'init-5', title: 'Signature Showcase IV', url: 'https://files.catbox.moe/otnhgr.png', createdAt: 'Featured' },
  { id: 'init-6', title: 'Animated Signature II', url: 'https://files.catbox.moe/chuqit.gif', createdAt: 'Animated' }
];

const DEFAULT_FEATURED = [
  { id: 'feat-1', badge: 'FEATURED WORK', name: 'AlleyCat0101 Signature Showcase', url: 'https://files.catbox.moe/53yznd.png', note: 'Bespoke Torn City profile artwork & animated banners.' }
];

const DEFAULT_TRADERS = [
  { id: 'tt-1', badge: 'VERIFIED PARTNER', name: 'Trusted Trader I', url: 'https://files.catbox.moe/cspqmx.png', note: '100% Mug-Free & Verified by AlleyCat0101' },
  { id: 'tt-2', badge: 'VERIFIED PARTNER', name: 'Trusted Trader II', url: 'https://files.catbox.moe/gnupi1.png', note: '100% Mug-Free & Verified by AlleyCat0101' }
];

const DEFAULT_HOF = [
  { id: 'hof-1', badge: 'MILESTONE ARCHIVE', name: 'AlleyCat0101 Hall of Fame', url: 'https://files.catbox.moe/nym3mt.png', note: 'Memorable Torn City achievements, top commissions & community moments.' }
];

const memoryStore = {
  alleycat_creations: [...DEFAULT_CREATIONS],
  alleycat_featured: [...DEFAULT_FEATURED],
  alleycat_traders: [...DEFAULT_TRADERS],
  alleycat_hof: [...DEFAULT_HOF],
  alleycat_visitors: 0
};

let cachedCounterBase = null;

async function getCounterBase() {
  if (cachedCounterBase) return cachedCounterBase;
  const response = await fetch(COUNTER_BG_URL, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!response.ok) throw new Error('Failed to fetch counter base (' + response.status + ')');
  const rawBuffer = Buffer.from(await response.arrayBuffer());

  const { data, info } = await sharp(rawBuffer)
    .resize({ width: 700, withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const visited = new Uint8Array(w * h);
  const stack = [0, w - 1, (h - 1) * w, h * w - 1];

  // Flood-fill only from the 4 outer corners so bright gold highlights inside the frame stay untouched
  while (stack.length > 0) {
    const idx = stack.pop();
    if (idx < 0 || idx >= w * h || visited[idx]) continue;
    visited[idx] = 1;
    const p = idx * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (r > 210 && g > 210 && b > 210) {
      data[p + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) stack.push(idx - 1);
      if (x < w - 1) stack.push(idx + 1);
      if (y > 0) stack.push(idx - w);
      if (y < h - 1) stack.push(idx + w);
    }
  }

  const cleanBuffer = await sharp(data, {
    raw: { width: w, height: h, channels: 4 }
  }).png().toBuffer();

  cachedCounterBase = { buffer: cleanBuffer, width: w, height: h };
  return cachedCounterBase;
}


async function incrementVisitors() {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    const res = await fetch(`${UPSTASH_URL}/incr/alleycat_visitors`, {
      headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` }
    });
    if (!res.ok) throw new Error('Upstash error: ' + res.status);
    const data = await res.json();
    return data.result;
  }
  memoryStore.alleycat_visitors += 1;
  return memoryStore.alleycat_visitors;
}

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function getList(key, fallback) {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    try {
      const res = await fetch(`${UPSTASH_URL}/get/${key}`, { headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` } });
      const data = await res.json();
      if (data && data.result) {
        const parsed = JSON.parse(data.result);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      await saveList(key, fallback);
      return fallback;
    } catch (e) {
      console.error('Upstash read error:', e.message);
    }
  }
  return memoryStore[key];
}

async function saveList(key, list) {
  memoryStore[key] = list;
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    await fetch(`${UPSTASH_URL}/set/${key}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${UPSTASH_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(list)
    });
  }
}

function renderPage(title, eyebrow, heading, subtitle, cardsHtml) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{min-height:100vh;background:#0d0306;color:#fce7eb;font-family:Georgia,serif;padding:24px 14px 48px}.wrap{max-width:900px;margin:0 auto}.hero{background:linear-gradient(160deg,#24050d,#130206);border:2px solid #d48c70;border-radius:16px;padding:24px 18px;text-align:center;margin-bottom:22px}.eye{display:inline-block;font:bold 11px Arial,sans-serif;letter-spacing:2px;color:#f3b59b;border:1px solid #d48c70;padding:4px 12px;border-radius:99px;margin-bottom:10px}h1{font-size:30px;color:#ffd7c2;margin-bottom:8px}.sub{max-width:580px;margin:0 auto;font-size:14px;line-height:1.5;color:#e5b8c0}.btns{margin-top:16px;display:flex;flex-wrap:wrap;justify-content:center;gap:10px}.btn{padding:8px 16px;border-radius:99px;border:1px solid #d48c70;background:#2b0510;color:#ffd7c2;text-decoration:none;font:bold 12px Arial,sans-serif}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}.card{background:#180308;border:1.5px solid #d48c70;border-radius:14px;padding:14px;text-align:center}.card img{width:100%;height:auto;border-radius:10px;display:block;margin:0 auto 10px}.badge{display:inline-block;font:bold 10px Arial,sans-serif;letter-spacing:1.2px;color:#f3b59b;background:rgba(212,140,112,0.15);padding:3px 10px;border-radius:99px;margin-bottom:6px}.card h3{font-size:16px;color:#ffd7c2;margin-bottom:4px}.card p{font-size:12.5px;color:#d8a6b0}</style></head><body><div class="wrap"><div class="hero"><div class="eye">${esc(eyebrow)}</div><h1>${esc(heading)}</h1><p class="sub">${esc(subtitle)}</p><div class="btns"><a class="btn" href="https://www.torn.com/profiles.php?XID=4382051" target="_blank">AlleyCat0101 Profile</a><a class="btn" href="https://www.torn.com/forums.php#/p=threads&f=23&t=16614507&b=0&a=0" target="_blank">Commission Design</a></div></div><div class="grid">${cardsHtml}</div></div></body></html>`;
}

app.get('/ping', (req, res) => res.status(200).send('OK'));
app.get('/lucky-counter.webp', async (req, res) => {
  try {
    const [base, count] = await Promise.all([getCounterBase(), incrementVisitors()]);
    const digits = String(count).padStart(6, '0').slice(-6).split('');
    const { width, height } = base;

    // Exact center X of each of the 6 crimson boxes and vertical center inside the box interior
    const boxCentersX = [0.161, 0.297, 0.433, 0.568, 0.704, 0.840];
    const baselineY = Math.round(height * 0.855);
    const fontSize = Math.round(height * 0.31);

    const textNodes = boxCentersX.map((rx, idx) => {
      const cx = Math.round(width * rx);
      return `<text x="${cx}" y="${baselineY + 3}" text-anchor="middle" font-family="serif" font-weight="bold" font-size="${fontSize}px" fill="#260403" opacity="0.9">${digits[idx]}</text><text x="${cx}" y="${baselineY}" text-anchor="middle" font-family="serif" font-weight="bold" font-size="${fontSize}px" fill="url(#roseGold)" stroke="#6e2416" stroke-width="1.5">${digits[idx]}</text>`;
    }).join('');

    const svgOverlay = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="roseGold" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#fff7f2"/><stop offset="32%" stop-color="#f5bca3"/><stop offset="68%" stop-color="#c46850"/><stop offset="100%" stop-color="#ffe2d4"/></linearGradient></defs>${textNodes}</svg>`;

    const out = await sharp(base.buffer).composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }]).webp({ quality: 90 }).toBuffer();
    res.set({
      'Content-Type': 'image/webp',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      'Pragma': 'no-cache',
      'Expires': '0',
      'Surrogate-Control': 'no-store'
    });
    res.send(out);
  } catch (err) {
    console.error('Counter error:', err.message);
    res.status(500).send('Counter error');
  }
});
app.get('/latest-creations', async (req, res) => {
  const list = await getList('alleycat_creations', DEFAULT_CREATIONS);
  const cards = list.map((c) => `<div class="card"><img src="${esc(c.url)}" alt="${esc(c.title)}"><div class="badge">${esc(c.createdAt || 'PORTFOLIO')}</div><h3>${esc(c.title)}</h3></div>`).join('');
  res.send(renderPage('AlleyCat0101 - Latest Creations', 'ALLEY CAT LUCKY DESIGN', 'Latest Creations', 'Custom Torn City profile signatures and gothic-luxury artwork by AlleyCat0101.', cards));
});

app.get('/featured-creations', async (req, res) => {
  const list = await getList('alleycat_featured', DEFAULT_FEATURED);
  const cards = list.map((f) => `<div class="card"><img src="${esc(f.url)}" alt="${esc(f.name)}"><div class="badge">${esc(f.badge || 'FEATURED CREATION')}</div><h3>${esc(f.name)}</h3><p>${esc(f.note || '')}</p></div>`).join('');
  res.send(renderPage('AlleyCat0101 - Featured Creations By', 'SIGNATURE SHOWCASE', 'Featured Creations By AlleyCat0101', 'Highlighted custom designs, banners, and commissioned artwork created for Torn City players.', cards));
});

app.get('/trusted-traders', async (req, res) => {
  const list = await getList('alleycat_traders', DEFAULT_TRADERS);
  const cards = list.map((t) => `<div class="card"><img src="${esc(t.url)}" alt="${esc(t.name)}"><div class="badge">${esc(t.badge || 'VERIFIED PARTNER')}</div><h3>${esc(t.name)}</h3><p>${esc(t.note || '')}</p></div>`).join('');
  res.send(renderPage('AlleyCat0101 - Trusted Traders', 'VERIFIED PARTNERS', "Alley Cat's Trusted Traders", '100% mug-free Torn City traders vouched for by AlleyCat0101 (#4382051).', cards));
});

app.get('/hall-of-fame', async (req, res) => {
  const list = await getList('alleycat_hof', DEFAULT_HOF);
  const cards = list.map((h) => `<div class="card"><img src="${esc(h.url)}" alt="${esc(h.name)}"><div class="badge">${esc(h.badge || 'HALL OF FAME')}</div><h3>${esc(h.name)}</h3><p>${esc(h.note || '')}</p></div>`).join('');
  res.send(renderPage('AlleyCat0101 - Hall of Fame', 'MILESTONES & HONORS', "Alley Cat's Hall of Fame", 'Career milestones, notable commissions, and legendary Torn City moments of AlleyCat0101 (#4382051).', cards));
});

app.get('/admin', async (req, res) => {
  const creations = await getList('alleycat_creations', DEFAULT_CREATIONS);
  const featured = await getList('alleycat_featured', DEFAULT_FEATURED);
  const traders = await getList('alleycat_traders', DEFAULT_TRADERS);
  const hof = await getList('alleycat_hof', DEFAULT_HOF);
  const rows = (sec, arr, key) => arr.map((item) => `<div class="item"><img src="${esc(item.url)}"><div class="t">${esc(item[key])}</div><button class="del" onclick="delItem('${sec}','${esc(item.id)}')">Delete</button></div>`).join('');
  res.send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AlleyCat0101 Hub Manager</title><style>*{box-sizing:border-box;margin:0;padding:0}body{background:#0d0306;color:#fce7eb;font-family:Arial,sans-serif;padding:20px 12px 44px}.box{max-width:640px;margin:0 auto;background:#1c040a;border:2px solid #d48c70;border-radius:14px;padding:20px}h1{font-family:Georgia,serif;color:#ffd7c2;font-size:22px;text-align:center;margin-bottom:14px}label{display:block;font-size:12px;font-weight:bold;color:#f3b59b;margin:10px 0 5px}select,input{width:100%;padding:10px;border-radius:8px;border:1px solid #d48c70;background:#100205;color:#fff;font-size:14px}button{margin-top:14px;width:100%;padding:11px;border-radius:99px;border:1px solid #d48c70;background:#4c0519;color:#ffd7c2;font-weight:bold;font-size:14px}.st{margin-top:10px;text-align:center;font-size:13px;color:#86efac}.list{margin-top:20px;border-top:1px solid rgba(212,140,112,0.3);padding-top:14px}.item{display:flex;align-items:center;gap:10px;background:#120206;border:1px solid rgba(212,140,112,0.4);border-radius:8px;padding:8px;margin-bottom:8px}.item img{width:56px;height:38px;object-fit:cover;border-radius:4px}.t{flex:1;font-size:13px;color:#ffd7c2}.del{width:auto;margin:0;padding:5px 10px;font-size:12px}</style></head><body><div class="box"><h1>AlleyCat0101 Hub Manager</h1><label>Password</label><input type="password" id="pw" placeholder="Enter password"><label>Target Page</label><select id="sec"><option value="creations">Latest Creations</option><option value="featured">Featured Creations By</option><option value="traders">Trusted Traders</option><option value="hof">Hall of Fame</option></select><label>Title / Client Name</label><input type="text" id="title" placeholder="Title or Client Name"><label>Note / Caption</label><input type="text" id="note" placeholder="Optional caption or note"><label>Choose Image / GIF</label><input type="file" id="file" accept="image/*"><label>Or Direct Image URL</label><input type="text" id="url" placeholder="https://files.catbox.moe/..."><button onclick="pub()">Publish Now</button><div id="st" class="st"></div><div class="list"><label>Latest Creations (${creations.length})</label>${rows('creations', creations, 'title')}</div><div class="list"><label>Featured Creations By (${featured.length})</label>${rows('featured', featured, 'name')}</div><div class="list"><label>Trusted Traders (${traders.length})</label>${rows('traders', traders, 'name')}</div><div class="list"><label>Hall of Fame (${hof.length})</label>${rows('hof', hof, 'name')}</div></div><script>async function pub(){const st=document.getElementById("st");st.textContent="Saving...";try{const password=document.getElementById("pw").value.trim();const sec=document.getElementById("sec").value;const title=document.getElementById("title").value.trim()||"New Entry";const note=document.getElementById("note").value.trim();const f=document.getElementById("file").files[0];let imageUrl=document.getElementById("url").value.trim();if(f){const fd=new FormData();fd.append("reqtype","fileupload");fd.append("fileToUpload",f);const r=await fetch("https://catbox.moe/user/api.php",{method:"POST",body:fd});imageUrl=(await r.text()).trim();}const res=await fetch("/api/"+sec,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password,title,note,url:imageUrl})});const d=await res.json();if(!res.ok)throw new Error(d.error||"Failed");st.textContent="Saved!";setTimeout(()=>location.reload(),600);}catch(e){st.textContent=e.message;}}async function delItem(sec,id){const password=document.getElementById("pw").value.trim();const res=await fetch("/api/"+sec+"/"+encodeURIComponent(id),{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});if(res.ok)location.reload();else alert("Wrong password");}</script></body></html>`);
});

app.post('/api/:sec', async (req, res) => {
  const { password, title, note, url } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong password' });
  if (!url) return res.status(400).json({ error: 'Image URL required' });
  const map = {
    creations: ['alleycat_creations', DEFAULT_CREATIONS, { id: 'c-' + Date.now(), title: String(title || 'New Creation').slice(0, 80), url: String(url), createdAt: 'New' }],
    featured: ['alleycat_featured', DEFAULT_FEATURED, { id: 'feat-' + Date.now(), badge: 'FEATURED WORK', name: String(title || 'Featured Creation').slice(0, 80), note: String(note || '').slice(0, 140), url: String(url) }],
    traders: ['alleycat_traders', DEFAULT_TRADERS, { id: 'tt-' + Date.now(), badge: 'VERIFIED PARTNER', name: String(title || 'Verified Trader').slice(0, 80), note: String(note || '100% Mug-Free & Verified by AlleyCat0101').slice(0, 140), url: String(url) }],
    hof: ['alleycat_hof', DEFAULT_HOF, { id: 'hof-' + Date.now(), badge: 'HALL OF FAME', name: String(title || 'Milestone').slice(0, 80), note: String(note || '').slice(0, 140), url: String(url) }]
  };
  const cfg = map[req.params.sec];
  if (!cfg) return res.status(400).json({ error: 'Invalid section' });
  const list = await getList(cfg[0], cfg[1]);
  await saveList(cfg[0], [cfg[2], ...list]);
  res.json({ ok: true });
});

app.delete('/api/:sec/:id', async (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Wrong password' });
  const map = { creations: ['alleycat_creations', DEFAULT_CREATIONS], featured: ['alleycat_featured', DEFAULT_FEATURED], traders: ['alleycat_traders', DEFAULT_TRADERS], hof: ['alleycat_hof', DEFAULT_HOF] };
  const cfg = map[req.params.sec];
  if (!cfg) return res.status(400).json({ error: 'Invalid section' });
  const list = await getList(cfg[0], cfg[1]);
  await saveList(cfg[0], list.filter((i) => i.id !== req.params.id));
  res.json({ ok: true });
});

app.get('/', (req, res) => res.redirect('/latest-creations'));

getCounterBase()
  .then(() => console.log('Lucky counter base pre-warmed'))
  .catch((err) => console.error('Counter pre-warm error:', err.message));

app.listen(PORT, () => console.log('AlleyCat0101 Hub running on ' + PORT));
                                                    
