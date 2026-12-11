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
      const res = await fetch(`${UPSTASH_URL}/get/${key}`, { headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` }
      });
      const data = await res.json();
      if (data && data.result) {
        const parsed = JSON.parse(data.result);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      await saveList(key, fallback);
      return fallback;
    } catch (e) {
      console.error(`Upstash read fallback (${key}):`, e.message); } } return memoryStore[key]; }  async function saveList(key, list) { memoryStore[key] = list; if (UPSTASH_URL && UPSTASH_TOKEN) { await fetch(`${UPSTASH_URL}/set/${key}`, { method: 'POST', headers: { Authorization: `Bearer ${UPSTASH_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(list)
    });
  }
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Fetch failed (${res.status}) for ${url}`); return Buffer.from(await res.arrayBuffer()); }  async function buildPlaqueBuffer(file) { if (finalPlaqueCache.has(file)) return finalPlaqueCache.get(file);  if (!cachedPlaque) { const rawPlaque = await fetchBuffer(PLAQUE_URL); cachedPlaque = await sharp(rawPlaque) .trim() .resize({ width: 560, height: 132, fit: 'fill' }) .png() .toBuffer(); }  const rawText = await fetchBuffer(`https://files.catbox.moe/${file}`);
  const textOverlay = await sharp(rawText)
    .trim()
    .resize({ width: 395, height: 84, fit: 'inside' })
    .png()
    .toBuffer();

  const meta = await sharp(textOverlay).metadata();
  const left = Math.round((560 - meta.width) / 2);
  const top = Math.max(12, Math.round((132 - meta.height) / 2) - 4);

  const output = await sharp(cachedPlaque)
    .composite([{ input: textOverlay, left, top }])
    .webp({ quality: 88 })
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
      color: #f3b
      
