// Dessine l'icône de l'appli (couronne dorée sur fond framboise) en PNG, sans bibliothèque.
// Usage : node outils/icones.js   (écrit docs/icones/icone-180.png, -192.png, -512.png)
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const FOND = [0xc2, 0x18, 0x5b];
const OR = [0xf2, 0xb7, 0x05];
const BLANC = [0xff, 0xf6, 0xf0];

// Formes en coordonnées 0..1 (zone sûre centrale pour les icônes « maskable »).
const COURONNE = [[0.27, 0.66], [0.27, 0.38], [0.385, 0.52], [0.5, 0.3], [0.615, 0.52], [0.73, 0.38], [0.73, 0.66]];
const BANDEAU = { x0: 0.27, x1: 0.73, y0: 0.66, y1: 0.73 };
const PERLES = [[0.27, 0.36, 0.035], [0.5, 0.28, 0.04], [0.73, 0.36, 0.035]];
const JOYAU = [0.5, 0.565, 0.035];

function dansPolygone(x, y, pts) {
  let dedans = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}
const dansCercle = (x, y, [cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

function couleur(x, y) {
  if (dansCercle(x, y, JOYAU)) return BLANC;
  if (dansPolygone(x, y, COURONNE)) return OR;
  if (x >= BANDEAU.x0 && x <= BANDEAU.x1 && y >= BANDEAU.y0 && y <= BANDEAU.y1) return OR;
  if (PERLES.some((p) => dansCercle(x, y, p))) return OR;
  return FOND;
}

function dessiner(cote) {
  const S = 4; // sur-échantillonnage pour lisser les bords
  const lignes = Buffer.alloc(cote * (cote * 3 + 1));
  for (let py = 0; py < cote; py++) {
    lignes[py * (cote * 3 + 1)] = 0; // filtre PNG : aucun
    for (let px = 0; px < cote; px++) {
      const somme = [0, 0, 0];
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const c = couleur((px + (sx + 0.5) / S) / cote, (py + (sy + 0.5) / S) / cote);
          somme[0] += c[0]; somme[1] += c[1]; somme[2] += c[2];
        }
      }
      const o = py * (cote * 3 + 1) + 1 + px * 3;
      for (let k = 0; k < 3; k++) lignes[o + k] = Math.round(somme[k] / (S * S));
    }
  }
  return png(cote, cote, lignes);
}

const TABLE_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABLE_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloc(type, donnees) {
  const longueur = Buffer.alloc(4);
  longueur.writeUInt32BE(donnees.length);
  const corps = Buffer.concat([Buffer.from(type, 'ascii'), donnees]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corps));
  return Buffer.concat([longueur, corps, crc]);
}
function png(l, h, brut) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8 bits par canal
  ihdr[9] = 2; // couleurs RVB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc('IHDR', ihdr),
    bloc('IDAT', zlib.deflateSync(brut, { level: 9 })),
    bloc('IEND', Buffer.alloc(0)),
  ]);
}

const dossier = path.join(__dirname, '..', 'docs', 'icones');
fs.mkdirSync(dossier, { recursive: true });
for (const cote of [180, 192, 512]) {
  fs.writeFileSync(path.join(dossier, `icone-${cote}.png`), dessiner(cote));
}
console.log('Icônes écrites dans docs/icones/');
