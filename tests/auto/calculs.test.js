// Tranche 1 : fonctions pures de docs/js/calculs.js (coûts, montants, noms, dates, échappement).
const test = require('node:test');
const assert = require('node:assert');
const C = require('../../docs/js/calculs.js');

test('US-2.5 : le coût du lot est réparti, la somme fait le prix, les centimes restants vont aux premiers', () => {
  assert.deepStrictEqual(C.repartirCout(1000, 3), [334, 333, 333]);
  assert.deepStrictEqual(C.repartirCout(1001, 3), [334, 334, 333]);
  assert.deepStrictEqual(C.repartirCout(1200, 4), [300, 300, 300, 300]);
  assert.deepStrictEqual(C.repartirCout(2, 3), [1, 1, 0]);
  assert.deepStrictEqual(C.repartirCout(0, 2), [0, 0]);
  assert.deepStrictEqual(C.repartirCout(500, 0), []);
  for (const [p, n] of [[999, 7], [12345, 13], [1, 100]]) {
    assert.strictEqual(C.repartirCout(p, n).reduce((a, b) => a + b, 0), p);
  }
});

test('US-2.5 / US-2.6 : chaque article reçoit le coût de sa place, triée par rang puis date puis id (rangs à trous)', () => {
  const articles = [
    { id: 'c', rang: 5, cree_le: '2026-12-11T10:00:00Z' },
    { id: 'a', rang: 1, cree_le: '2026-12-11T10:00:00Z' },
    { id: 'b', rang: 5, cree_le: '2026-12-11T09:00:00Z' },
  ];
  const couts = C.coutsDesArticles(1000, articles);
  assert.deepStrictEqual(couts, { a: 334, b: 333, c: 333 });
  // ajouter un article recalcule tout
  articles.push({ id: 'd', rang: 9, cree_le: '2026-12-11T11:00:00Z' });
  assert.deepStrictEqual(C.coutsDesArticles(1000, articles), { a: 250, b: 250, c: 250, d: 250 });
  // départage par id quand rang et date sont égaux
  const egaux = [{ id: 'y', rang: 1, cree_le: 't' }, { id: 'x', rang: 1, cree_le: 't' }];
  assert.deepStrictEqual(C.coutsDesArticles(3, egaux), { x: 2, y: 1 });
});

test('US-2.3 : le prix accepte la virgule ou le point, refuse négatif, trop de décimales, texte et plafond', () => {
  const ok = (t, c) => assert.deepStrictEqual(C.lireMontant(t), { centimes: c }, t);
  ok('12,50', 1250); ok('12.50', 1250); ok('12,5', 1250); ok('12', 1200); ok(' 7 ', 700);
  ok('0', 0); ok('0,07', 7); ok(',5', 50); ok('100000', 10000000);
  // Espace des milliers (ordinaire, insécable ou fine insécable, selon le clavier) : SPEC choix 16.
  ok('1 000', 100000); ok('1 000,50', 100050); ok('1 000', 100000); ok('100 000', 10000000);
  for (const t of ['-1', '12,505', '1.2.3', 'abc', '', '  ', '12,', '1e3', '100000,01', '12 50', '+3',
    '1 00', '10 0000', '1  000', '1 000 0', '1 000,5 0']) {
    assert.ok(C.lireMontant(t).erreur, `devrait refuser « ${t} »`);
  }
  assert.match(C.lireMontant('-1').erreur, /négatif/);
  assert.match(C.lireMontant('12,505').erreur, /deux chiffres/);
  assert.match(C.lireMontant('100000,01').erreur, /100 000/);
});

test('Affichage : montants « 12,50 € » (espaces insécables) et dates JJ/MM/AAAA', () => {
  const ins = (t) => t.replace(/ /g, '\u00a0');
  assert.strictEqual(C.formatMontant(1250), ins('12,50 €'));
  assert.strictEqual(C.formatMontant(7), ins('0,07 €'));
  assert.strictEqual(C.formatMontant(123456), ins('1 234,56 €'));
  assert.strictEqual(C.formatDate('2026-03-09'), '09/03/2026');
});

test('US-2.1 : la date par défaut est la date locale du téléphone, pas l\'heure UTC', () => {
  // 1 h du matin le 12 en heure locale : la date est le 12 quel que soit le fuseau
  assert.strictEqual(C.dateDuJour(new Date(2026, 11, 12, 1, 0)), '2026-12-12');
  assert.strictEqual(C.dateDuJour(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('US-7.5 : la clé d\'un nom ignore majuscules, accents, espaces en trop et apostrophe typographique', () => {
  assert.strictEqual(C.cleNom('  L’École   des Loisirs '), "l'ecole des loisirs");
  assert.strictEqual(C.cleNom('Éveil'), C.cleNom('eveil'));
  assert.strictEqual(C.cleNom('Lego '), C.cleNom('lego'));
  assert.strictEqual(C.cleNom('   '), '');
});

test('Sécurité : echapper() neutralise le HTML, guillemets compris', () => {
  assert.strictEqual(C.echapper('<script>"a" & \'b\'</script>'),
    '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
  assert.strictEqual(C.echapper(null), '');
  assert.strictEqual(C.echapper(12), '12');
});

test('EG-3 : un identifiant d\'envoi est un UUID v4, même sans crypto.randomUUID', () => {
  const forme = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(C.nouvelId(), forme);
  const sansRandomUUID = { getRandomValues: (t) => require('node:crypto').getRandomValues(t) };
  const id = C.nouvelId(sansRandomUUID);
  assert.match(id, forme);
  assert.notStrictEqual(id, C.nouvelId(sansRandomUUID));
});
