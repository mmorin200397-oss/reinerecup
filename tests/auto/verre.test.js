// US-17 : essai du look « verre », activé seulement par ?verre dans l'adresse.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../../docs/js/calculs.js');

const css = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'style.css'), 'utf8');
const appli = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'js', 'appli.js'), 'utf8');

test('US-17.1 : sans ?verre dans l\'adresse, le look reste celui d\'avant', () => {
  assert.strictEqual(C.verreDemande(''), false);
  assert.strictEqual(C.verreDemande('?v=15'), false);
  assert.strictEqual(C.verreDemande('?verrerie=1'), false);
});

test('US-17.2 : ?verre (seul, avec valeur ou avec d\'autres paramètres) active le verre', () => {
  assert.strictEqual(C.verreDemande('?verre'), true);
  assert.strictEqual(C.verreDemande('?v=15&verre'), true);
  assert.strictEqual(C.verreDemande('?verre=1'), true);
  assert.strictEqual(C.verreDemande('?verre=0'), false);
});

test('US-17.2 : la page pose la classe « verre » sur <html> quand c\'est demandé', () => {
  assert.match(appli, /verreDemande\(location\.search\)/);
  assert.match(appli, /classList\.add\('verre'\)/);
});

// Règles du style « verre » : chaque bloc .verre ... { ... } du CSS.
const blocs = [...css.matchAll(/(\.verre[^{]*)\{([^}]*)\}/g)].map((m) => ({ sel: m[1], corps: m[2] }));
const regle = (motif) => blocs.filter((b) => motif.test(b.sel)).map((b) => b.corps).join(';');

test('US-17.2 : bandeau et onglets sont translucides et floutés, Safari compris', () => {
  for (const zone of [/\.entete/, /\.onglets\b/]) {
    const r = regle(zone);
    assert.match(r, /-webkit-backdrop-filter:\s*blur/, `${zone} : flou Safari`);
    assert.match(r, /(^|[;\s])backdrop-filter:\s*blur/, `${zone} : flou standard`);
    assert.match(r, /position:\s*sticky/, `${zone} : reste en haut`);
  }
});

test('US-17.3 : le verre reste blanc à 70 % au moins, et plein si le flou manque', () => {
  const alphas = [...css.matchAll(/\.verre[^{]*\{[^}]*background:\s*rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
  assert.ok(alphas.length >= 2, 'fonds de verre trouvés');
  for (const a of alphas) assert.ok(a >= 0.7, `opacité ${a} >= 0,7`);
  assert.match(css, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/);
});

test('US-17.4 : listes, montants et formulaires ne passent jamais en verre', () => {
  for (const b of blocs) {
    if (!/backdrop-filter/.test(b.corps)) continue;
    assert.doesNotMatch(b.sel, /stock-article|achat|article|formulaire|liste|ligne|phrase/, `pas de verre sur ${b.sel.trim()}`);
  }
});

test('US-17.5 : le verre ne touche que l\'apparence, jamais la base', () => {
  const lignes = appli.split('\n').filter((l) => /verre/i.test(l));
  assert.strictEqual(lignes.length, 1, 'une seule ligne d\'activation');
  assert.doesNotMatch(lignes[0], /db\.|rpc\(|from\(/);
});
