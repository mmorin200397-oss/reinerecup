// Tranche 0 : l'appli est installable (manifeste, icônes, balises iPhone) et servie localement.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { demarrer } = require('../serveur.js');

const SITE = path.join(__dirname, '..', '..', 'docs');
const lire = (f) => fs.readFileSync(path.join(SITE, f));

// Largeur et hauteur d'un PNG, lues dans son en-tête IHDR.
function taillePng(fichier) {
  const b = lire(fichier);
  assert.strictEqual(b.subarray(1, 4).toString(), 'PNG', `${fichier} n'est pas un PNG`);
  return { l: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

test('US-1.1 : le manifeste donne le nom, le plein écran et l\'adresse de départ', () => {
  const m = JSON.parse(lire('manifest.webmanifest'));
  assert.strictEqual(m.name, 'Les Reines de la Récup');
  assert.ok(m.short_name && m.short_name.length <= 12, 'nom court de 12 caractères au plus');
  assert.strictEqual(m.display, 'standalone');
  assert.strictEqual(m.start_url, './');
  assert.strictEqual(m.scope, './');
  assert.strictEqual(m.lang, 'fr');
});

test('US-1.1 : le manifeste annonce des icônes 192 et 512 qui existent à la bonne taille', () => {
  const m = JSON.parse(lire('manifest.webmanifest'));
  for (const cote of [192, 512]) {
    const icone = m.icons.find((i) => i.sizes === `${cote}x${cote}`);
    assert.ok(icone, `icône ${cote} annoncée`);
    assert.strictEqual(icone.type, 'image/png');
    assert.deepStrictEqual(taillePng(icone.src), { l: cote, h: cote });
  }
});

test('US-1.1 : la page d\'accueil a les balises pour Android et iPhone', () => {
  const html = lire('index.html').toString();
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<title>Les Reines de la Récup<\/title>/);
  assert.match(html, /<meta name="viewport" content="[^"]*width=device-width/);
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /<meta name="theme-color" content="#[0-9a-f]{6}">/i);
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="[^"]{1,12}">/);
  const lien = html.match(/<link rel="apple-touch-icon" href="([^"]+)">/);
  assert.ok(lien, 'icône iPhone annoncée');
  assert.deepStrictEqual(taillePng(lien[1]), { l: 180, h: 180 });
});

test('Serveur local : sert la page et le manifeste, refuse de sortir du site', async (t) => {
  const serveur = await demarrer(3223);
  t.after(() => serveur.close());
  const base = 'http://127.0.0.1:3223';

  const page = await fetch(`${base}/`);
  assert.strictEqual(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);

  const manif = await fetch(`${base}/manifest.webmanifest`);
  assert.strictEqual(manif.status, 200);
  assert.match(manif.headers.get('content-type'), /application\/manifest\+json/);

  const dehors = await fetch(`${base}/..%2f..%2fCLAUDE.md`);
  assert.strictEqual(dehors.status, 404);
  const absent = await fetch(`${base}/nexistepas.html`);
  assert.strictEqual(absent.status, 404);
});
