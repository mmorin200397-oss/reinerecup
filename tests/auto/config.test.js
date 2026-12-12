// DC-100 : la page publiée vise la vraie base ; servie ailleurs (127.0.0.1, recette), elle vise le dev.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'js', 'config.js'), 'utf8');
const URL_DEV = 'https://lpfahmedmotrgrfxqlnh.supabase.co';
const URL_REEL = 'https://buifwwpdryabpjxsglkx.supabase.co';

function charger(hostname) {
  const window = {};
  vm.runInNewContext(SOURCE, { window, location: { hostname } });
  return window.CONFIG;
}

test('servie en local, la page vise le dev', () => {
  for (const h of ['127.0.0.1', 'localhost', '']) {
    const c = charger(h);
    assert.strictEqual(c.supabaseUrl, URL_DEV, h);
    assert.match(c.clePublique, /^sb_publishable_/);
  }
});

test('publiée sur GitHub Pages, la page vise la vraie base, administratrice Lys', () => {
  const c = charger('mmorin200397-oss.github.io');
  assert.strictEqual(c.supabaseUrl, URL_REEL);
  assert.strictEqual(c.clePublique, 'sb_publishable_kMDRMh3jd4r52v6nQeMVyA_DprIh-yX');
  assert.strictEqual(c.administratrice, 'Lys');
});

test('un hôte proche mais différent reste sur le dev', () => {
  for (const h of ['autre.github.io', 'mmorin200397-oss.github.io.exemple.fr']) {
    assert.strictEqual(charger(h).supabaseUrl, URL_DEV, h);
  }
});
