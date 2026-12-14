// Aides du lot 8b (US-15, photos). Boîte noire : écran + API publique de la base et du stockage de dev.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('./lot8a-lib.js');
const PH = path.join(L.r.RACINE, 'tests', 'donnees-test', 'photos');
// Fabrique un JPEG au canvas du navigateur (taille l x h, bruit optionnel pour peser lourd).
async function fabriquer(page, nom, l, h, bruit = false) {
  const f = path.join(PH, nom);
  const b64 = await page.evaluate(({ l, h, bruit }) => {
    const c = document.createElement('canvas'); c.width = l; c.height = h; const x = c.getContext('2d');
    if (bruit) { const id = x.createImageData(l, h); for (let i = 0; i < id.data.length; i += 4) { id.data[i] = Math.random() * 256; id.data[i + 1] = Math.random() * 256; id.data[i + 2] = Math.random() * 256; id.data[i + 3] = 255; } x.putImageData(id, 0, 0); }
    else { const g = x.createLinearGradient(0, 0, l, h); g.addColorStop(0, '#c33'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, l, h); x.fillStyle = '#fff'; x.font = Math.floor(h / 8) + 'px sans-serif'; x.fillText(l + 'x' + h, l / 10, h / 2); }
    return c.toDataURL('image/jpeg', bruit ? 1 : 0.92).split(',')[1];
  }, { l, h, bruit });
  fs.writeFileSync(f, Buffer.from(b64, 'base64')); return f;
}
const storage = (cfg, chemin, o = {}) => require('../supabase-dev.js').appel(cfg, chemin, o);
// Appel brut au stockage (fetch) : corps binaire.
async function stockage(cfg, methode, chemin, { jeton, corps, type = 'image/jpeg', cle = true } = {}) {
  const h = {}; if (cle) h.apikey = cfg.publique; if (jeton) h.Authorization = 'Bearer ' + jeton; if (type) h['Content-Type'] = type;
  const x = await fetch(cfg.url + '/storage/v1/' + chemin, { method: methode, headers: h, body: corps });
  const t = await x.text(); let d = t; try { d = JSON.parse(t); } catch {} return { status: x.status, data: typeof d === 'string' ? d.slice(0, 200) : d, type: x.headers.get('content-type') };
}
// Liste le contenu du bucket « photos » (clé secrète) : tableau de noms complets.
async function listerBucket(cfg) {
  const out = []; const rec = async (prefixe) => {
    const x = await fetch(cfg.url + '/storage/v1/object/list/photos', { method: 'POST', headers: { apikey: cfg.secrete, Authorization: 'Bearer ' + cfg.secrete, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: prefixe, limit: 1000, offset: 0 }) });
    const d = await x.json(); for (const e of d) { if (e.id === null) await rec(prefixe + e.name + '/'); else out.push(prefixe + e.name + '|' + (e.metadata && e.metadata.size)); }
  }; await rec(''); return out.sort();
}
module.exports = { ...L, PH, fabriquer, stockage, listerBucket, fs, path };
// Dimensions d'un JPEG (marqueur SOF).
function dimsJpeg(buf) { let i = 2; while (i < buf.length) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + buf.readUInt16BE(i + 2); } return null; }
async function lireFichier(cfg, chemin) { const x = await fetch(cfg.url + '/storage/v1/object/photos/' + chemin, { headers: { apikey: cfg.secrete, Authorization: 'Bearer ' + cfg.secrete } }); const b = Buffer.from(await x.arrayBuffer()); return { status: x.status, taille: b.length, dims: x.status === 200 ? dimsJpeg(b) : null }; }
async function effacerFichiers(cfg, chemins) { if (!chemins.length) return null; const x = await fetch(cfg.url + '/storage/v1/object/photos', { method: 'DELETE', headers: { apikey: cfg.secrete, Authorization: 'Bearer ' + cfg.secrete, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: chemins }) }); return x.status; }
const photoDe = async (id) => ((await L.S(L.cfg, `/rest/v1/articles_etat?id=eq.${id}&select=photo`)).data[0] || {}).photo;
module.exports = { ...module.exports, dimsJpeg, lireFichier, effacerFichiers, photoDe };
