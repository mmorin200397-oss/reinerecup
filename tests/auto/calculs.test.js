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
  assert.deepStrictEqual(C.repartirCout(500, 1), [500]); // lot d'un seul article (M2)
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
  // Relecture R-5 : mêmes lettres liées que unaccent() en base.
  assert.strictEqual(C.cleNom('Cœur ŒUF Æsop Straße Ørsted Łódź'), 'coeur oeuf aesop strasse orsted lodz');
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

// ---------- Tranche 2 : stock et ventes (DC-35) ----------

test('US-4.1 : jours en stock, en jours de calendrier (heure d\'été et 29 février sans effet)', () => {
  assert.strictEqual(C.joursEnStock('2026-12-11', '2026-12-11'), 0);
  assert.strictEqual(C.joursEnStock('2026-12-10', '2026-12-11'), 1);
  assert.strictEqual(C.joursEnStock('2026-03-28', '2026-03-30'), 2);
  assert.strictEqual(C.joursEnStock('2028-02-28', '2028-03-01'), 2);
  assert.strictEqual(C.joursEnStock('2025-12-11', '2026-12-11'), 365);
  assert.strictEqual(C.joursEnStock('2026-12-12', '2026-12-11'), 0, 'date d\'achat future : 0');
  assert.strictEqual(C.texteJours(0), '0 jour');
  assert.strictEqual(C.texteJours(1), '1 jour');
  assert.strictEqual(C.texteJours(12), '12 jours');
});

test('US-3.3 : bénéfice = prix − frais − coût, peut être négatif ; montants négatifs affichés', () => {
  assert.strictEqual(C.benefice(1250, 200, 125), 925);
  assert.strictEqual(C.benefice(100, 0, 125), -25);
  assert.strictEqual(C.benefice(0, 0, 0), 0);
  assert.strictEqual(C.formatMontant(-925), '-9,25 €');
  assert.strictEqual(C.formatMontant(-5), '-0,05 €');
  assert.strictEqual(C.formatMontant(-123456), '-1 234,56 €');
  assert.strictEqual(C.formatMontant(0), '0,00 €');
  assert.strictEqual(C.formatMontant(123456), '1 234,56 €');
});

test('US-3.2 : frais : vide = 0, même lecture que le prix, messages propres aux frais', () => {
  assert.deepStrictEqual(C.lireFrais(''), { centimes: 0 });
  assert.deepStrictEqual(C.lireFrais('   '), { centimes: 0 });
  assert.deepStrictEqual(C.lireFrais(null), { centimes: 0 });
  assert.deepStrictEqual(C.lireFrais('2,50'), { centimes: 250 });
  assert.deepStrictEqual(C.lireFrais('1 000'), { centimes: 100000 });
  assert.match(C.lireFrais('-1').erreur, /frais/i);
  assert.match(C.lireFrais('2,505').erreur, /deux chiffres/);
  assert.match(C.lireFrais('100000,01').erreur, /frais.*100 000/i);
  assert.match(C.lireFrais('abc').erreur, /frais/i);
  // Le prix garde ses messages de la tranche 1.
  assert.strictEqual(C.lireMontant('').erreur, 'Indique un prix');
});

const STOCK = [
  { id: 'a1', achat_id: 'L1', date_achat: '2026-11-01', rang: 1, cree_le: '2026-11-01T10:00:00Z', categorie_id: 'cJ', categorie_nom: 'Jeux', sous_categorie_id: 'sP', sous_categorie_nom: 'Puzzles', marque_id: 'mR', marque_nom: 'Ravensburger', detail: 'Puzzle 1000 pièces', cout_centimes: 300 },
  { id: 'a2', achat_id: 'L1', date_achat: '2026-11-01', rang: 2, cree_le: '2026-11-01T10:00:00Z', categorie_id: 'cE', categorie_nom: 'Éveil', sous_categorie_id: null, sous_categorie_nom: null, marque_id: null, marque_nom: null, detail: 'Hochet bleu', cout_centimes: 250 },
  { id: 'a3', achat_id: 'L2', date_achat: '2026-10-15', rang: 1, cree_le: '2026-10-15T09:00:00Z', categorie_id: 'cD', categorie_nom: 'Déguisements', sous_categorie_id: 'sF', sous_categorie_nom: 'Fée', marque_id: null, marque_nom: null, detail: 'Robe de fée (rose) taille 6 ans', cout_centimes: 500 },
  { id: 'a4', achat_id: 'L3', date_achat: '2026-12-01', rang: 1, cree_le: '2026-12-01T09:00:00Z', categorie_id: 'cJ', categorie_nom: 'Jeux', sous_categorie_id: 'sB', sous_categorie_nom: 'Boîtes', marque_id: 'mH', marque_nom: 'Hasbro', detail: 'Monopoly', cout_centimes: 125 },
  { id: 'a5', achat_id: 'L3', date_achat: '2026-12-01', rang: 2, cree_le: '2026-12-01T09:00:00Z', categorie_id: 'cJ', categorie_nom: 'Jeux', sous_categorie_id: null, sous_categorie_nom: null, marque_id: 'mA', marque_nom: 'Asmodee', detail: 'Dobble', cout_centimes: 125 },
  { id: 'a6', achat_id: 'L3', date_achat: '2026-12-01', rang: 3, cree_le: '2026-12-01T09:00:00Z', categorie_id: 'cJ', categorie_nom: 'Jeux', sous_categorie_id: 'sB', sous_categorie_nom: 'Boîtes', marque_id: 'mA', marque_nom: 'Asmodee', detail: 'Dixit', emplacement: 'Garage, carton 3', cout_centimes: 125 },
];
const ids = (l) => l.map((a) => a.id);

test('US-2.12 : le filtre texte du stock cherche aussi dans l\'emplacement', () => {
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'garage' })), ['a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'carton 3 dixit' })), ['a6']);
});

test('US-4.2 : filtres par catégorie, sous-catégorie et marque, seuls ou combinés', () => {
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, {})), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { categorie: 'cJ' })), ['a1', 'a4', 'a5', 'a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { categorie: 'cJ', sousCategorie: 'sB' })), ['a4', 'a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { marque: 'mA' })), ['a5', 'a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { categorie: 'cJ', sousCategorie: 'sB', marque: 'mA' })), ['a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { categorie: 'cE', marque: 'mA' })), []);
});

test('US-4.2 : texte libre sans majuscules ni accents, chaque mot doit se trouver, caractères spéciaux pris tels quels', () => {
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'EVEIL' })), ['a2']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'deguisements' })), ['a3']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'fée rose' })), ['a3']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'fée vert' })), []);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'asmodee' })), ['a5', 'a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: 'boites' })), ['a4', 'a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: '(rose)' })), ['a3']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: '*' })), []);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { texte: '   ' })), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  assert.deepStrictEqual(ids(C.filtrerStock(STOCK, { categorie: 'cJ', texte: 'dixit' })), ['a6']);
});

test('US-4.2 : tri « plus ancien d\'abord » = date d\'achat, puis ordre dans le lot', () => {
  assert.deepStrictEqual(ids(C.trierStock(STOCK, 'ancien')), ['a3', 'a1', 'a2', 'a4', 'a5', 'a6']);
  const meme = [
    { ...STOCK[3], id: 'z', rang: 1, cree_le: '2026-12-01T09:00:01Z' },
    { ...STOCK[3], id: 'y', rang: 1, cree_le: '2026-12-01T09:00:00Z' },
    { ...STOCK[3], id: 'x', rang: 0, cree_le: '2026-12-01T09:00:09Z' },
  ];
  assert.deepStrictEqual(ids(C.trierStock(meme, 'ancien')), ['x', 'y', 'z']);
  assert.deepStrictEqual(ids(STOCK), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'], 'la liste d\'origine n\'est pas modifiée');
});

test('US-4.2 : tri « par catégorie » = catégorie, sous-catégorie, marque (vides en fin de niveau), puis plus ancien', () => {
  // Déguisements < Éveil < Jeux ; dans Jeux : Boîtes (Asmodee < Hasbro), Puzzles, puis sans sous-catégorie.
  assert.deepStrictEqual(ids(C.trierStock(STOCK, 'categorie')), ['a3', 'a2', 'a6', 'a4', 'a1', 'a5']);
  const marques = [
    { ...STOCK[3], id: 'm1', marque_id: null, marque_nom: null },
    { ...STOCK[3], id: 'm2', marque_nom: 'Zebra' },
    { ...STOCK[3], id: 'm3', marque_nom: 'abc' },
  ];
  assert.deepStrictEqual(ids(C.trierStock(marques, 'categorie')), ['m3', 'm2', 'm1']);
});

test('US-4.3 : nombre et valeur du stock (somme exacte des coûts), stock vide', () => {
  assert.deepStrictEqual(C.resumeStock(STOCK), { nombre: 6, valeurCentimes: 1425 });
  assert.deepStrictEqual(C.resumeStock([]), { nombre: 0, valeurCentimes: 0 });
});

test('US-4.2 : choix des filtres = valeurs présentes dans le stock, avec leur nombre, sous-catégories de la catégorie choisie', () => {
  const ch = C.choixFiltres(STOCK, '');
  assert.deepStrictEqual(ch.categories, [
    { id: 'cD', nom: 'Déguisements', nombre: 1 }, { id: 'cE', nom: 'Éveil', nombre: 1 }, { id: 'cJ', nom: 'Jeux', nombre: 4 },
  ]);
  assert.deepStrictEqual(ch.sousCategories, [], 'sous-catégorie choisie après la catégorie');
  assert.deepStrictEqual(ch.marques, [
    { id: 'mA', nom: 'Asmodee', nombre: 2 }, { id: 'mH', nom: 'Hasbro', nombre: 1 }, { id: 'mR', nom: 'Ravensburger', nombre: 1 },
  ]);
  assert.deepStrictEqual(C.choixFiltres(STOCK, 'cJ').sousCategories, [
    { id: 'sB', nom: 'Boîtes', nombre: 2 }, { id: 'sP', nom: 'Puzzles', nombre: 1 },
  ]);
});

test('choix 21 : un filtre dont la valeur a disparu revient à « tous » ; changer de catégorie vide la sous-catégorie', () => {
  const f = { categorie: 'cJ', sousCategorie: 'sB', marque: 'mH', texte: 'x', tri: 'categorie' };
  assert.deepStrictEqual(C.ajusterFiltres(f, STOCK), f);
  const sansHasbro = STOCK.filter((a) => a.id !== 'a4');
  assert.deepStrictEqual(C.ajusterFiltres(f, sansHasbro), { ...f, marque: '' });
  assert.deepStrictEqual(C.ajusterFiltres({ ...f, categorie: 'cE', sousCategorie: 'sB' }, STOCK), { ...f, categorie: 'cE', sousCategorie: '' });
  assert.deepStrictEqual(C.ajusterFiltres({ ...f, categorie: 'zz' }, STOCK), { ...f, categorie: '', sousCategorie: '' });
  assert.strictEqual(C.filtreActif({ categorie: '', sousCategorie: '', marque: '', texte: '  ' }), false);
  assert.strictEqual(C.filtreActif({ texte: 'a' }), true);
});

test('US-3.3 / US-4.4 : texte du bandeau après une vente ou une sortie', () => {
  assert.strictEqual(C.texteBandeau({ motif: 'vendu', prix_centimes: 1250, frais_centimes: 200, cout_centimes: 125 }),
    'Vendu 12,50 € − 2,00 € de frais − 1,25 € de coût = 9,25 € de bénéfice');
  assert.strictEqual(C.texteBandeau({ motif: 'vendu', prix_centimes: 100, frais_centimes: 0, cout_centimes: 125 }),
    'Vendu 1,00 € − 0,00 € de frais − 1,25 € de coût = -0,25 € de bénéfice');
  assert.strictEqual(C.texteBandeau({ motif: 'donne', cout_centimes: 125 }), 'Sorti du stock (donné), coût 1,25 €');
  assert.strictEqual(C.libelleMotif('vendu'), 'vendu');
  assert.strictEqual(C.libelleMotif('perdu'), 'perdu');
  assert.strictEqual(C.libelleMotif('garde'), 'gardé');
});

// ---------- Tranche 3 (DC-46) ----------
const PROFILS = [{ id: 'u-lys', prenom: 'Lys' }, { id: 'u-lea', prenom: 'Léa' }];

test('US-5.5 : jourLocal donne la date du téléphone, pas la date UTC', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'Europe/Paris';
  try {
    assert.strictEqual(C.jourLocal('2026-12-11T23:30:00+00:00'), '2026-12-12');
    assert.strictEqual(C.jourLocal('2026-12-11T10:00:00Z'), '2026-12-11');
    assert.strictEqual(C.jourLocal(null), '');
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

test('US-2.8 / US-5.5 : qui a saisi, qui a modifié et quand', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'Europe/Paris';
  try {
    assert.strictEqual(C.texteQui(PROFILS, { cree_par: 'u-lys', cree_le: '2026-12-11T10:00:00Z' }), 'Saisi par Lys le 11/12/2026 à 11 h 00');
    assert.strictEqual(C.texteQui(PROFILS, { cree_par: 'u-lys', cree_le: '2026-12-11T10:00:00Z', modifie_par: 'u-lea', modifie_le: '2026-12-12T08:00:00Z' }),
      'Saisi par Lys le 11/12/2026 à 11 h 00 · modifié par Léa le 12/12/2026 à 9 h 00');
    assert.strictEqual(C.texteQui(PROFILS, { cree_par: 'u-x', cree_le: '2026-12-11T10:00:00Z' }), 'Saisi par ? le 11/12/2026 à 11 h 00');
    // ANO-1 (recette V1) : minutes sur deux chiffres, minuit écrit 0 h
    assert.strictEqual(C.texteQui(PROFILS, { cree_par: 'u-lys', cree_le: '2026-12-10T23:07:00Z' }), 'Saisi par Lys le 11/12/2026 à 0 h 07');
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

test('US-5.2 / US-5.3 : la confirmation dit ce qui sera supprimé, avec les nombres', () => {
  const d = '2026-12-11';
  assert.strictEqual(C.texteConfirmationAchat(d, 3, 2), 'Supprimer cet achat du 11/12/2026, ses 3 articles et 2 ventes ou sorties ? C\'est définitif.');
  assert.strictEqual(C.texteConfirmationAchat(d, 3, 1), 'Supprimer cet achat du 11/12/2026, ses 3 articles et 1 vente ou sortie ? C\'est définitif.');
  assert.strictEqual(C.texteConfirmationAchat(d, 1, 0), 'Supprimer cet achat du 11/12/2026, son article (aucune vente) ? C\'est définitif.');
  assert.strictEqual(C.texteConfirmationAchat(d, 0, 0), 'Supprimer cet achat du 11/12/2026 (aucun article) ? C\'est définitif.');
  assert.strictEqual(C.texteConfirmationArticle(null), 'Supprimer cet article ? C\'est définitif.');
  assert.strictEqual(C.texteConfirmationArticle({ motif: 'vendu' }), 'Supprimer cet article et sa vente ? C\'est définitif.');
  assert.strictEqual(C.texteConfirmationArticle({ motif: 'donne' }), 'Supprimer cet article et sa sortie (donné) ? C\'est définitif.');
  assert.strictEqual(C.texteConfirmationAnnulation({ motif: 'vendu' }), 'Annuler la vente de cet article ? Il revient en stock.');
  assert.strictEqual(C.texteConfirmationAnnulation({ motif: 'perdu' }), 'Annuler la sortie (perdu) de cet article ? Il revient en stock.');
});

test('US-5 : état d\'un article dans sa fiche', () => {
  assert.strictEqual(C.texteSortie(null, PROFILS), 'En stock');
  assert.strictEqual(C.texteSortie({ motif: 'vendu', date_sortie: '2026-12-12', prix_centimes: 1250, frais_centimes: 200, encaisse_par: 'u-lea' }, PROFILS),
    'Vendu le 12/12/2026 : 12,50\u00a0€ − 2,00\u00a0€ de frais, encaissé par Léa');
  assert.strictEqual(C.texteSortie({ motif: 'garde', date_sortie: '2026-12-12' }, PROFILS), 'Gardé le 12/12/2026');
  // ANO-4 (recette V1, US-3.3, CD-24) : le bénéfice se lit sur la fiche, avec le coût du moment
  assert.strictEqual(C.texteSortie({ motif: 'vendu', date_sortie: '2026-12-12', prix_centimes: 1000, frais_centimes: 0, encaisse_par: 'u-lys' }, PROFILS, 250),
    'Vendu le 12/12/2026 : 10,00\u00a0€ − 0,00\u00a0€ de frais, encaissé par Lys · bénéfice 7,50\u00a0€');
  assert.strictEqual(C.texteSortie({ motif: 'vendu', date_sortie: '2026-12-12', prix_centimes: 500, frais_centimes: 800, encaisse_par: 'u-lys' }, PROFILS, 500),
    'Vendu le 12/12/2026 : 5,00\u00a0€ − 8,00\u00a0€ de frais, encaissé par Lys · bénéfice ' + C.formatMontant(-800));
  assert.strictEqual(C.texteSortie({ motif: 'garde', date_sortie: '2026-12-12' }, PROFILS, 250), 'Gardé le 12/12/2026');
});

test('US-9.4 : une base en pause (HTTP 540) est reconnue, et le message nomme l\'administratrice', () => {
  assert.strictEqual(C.estSommeil({ status: 540 }), true);
  assert.strictEqual(C.estSommeil({ message: 'Project paused' }), true);
  assert.strictEqual(C.estSommeil({ status: 500, message: 'boom' }), false);
  assert.strictEqual(C.estSommeil(null), false);
  assert.strictEqual(C.messageSommeil('Lys'), 'La base est en sommeil : demande à Lys de la réveiller');
});

test('US-9.2 : brouillon par personne, relu tel quel, effacé ; stockage cassé ou illisible = pas de brouillon', () => {
  const m = new Map();
  const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const b = { type: 'achat', id: 'x1', champs: { prix: '12,50', lieu: 'Brocante <b>' } };
  assert.strictEqual(C.lireBrouillon(st, 'u-lys'), null);
  assert.strictEqual(C.ecrireBrouillon(st, 'u-lys', b), true);
  assert.deepStrictEqual(C.lireBrouillon(st, 'u-lys'), b);
  assert.strictEqual(C.lireBrouillon(st, 'u-lea'), null, 'le brouillon de Lys n\'est pas celui de Léa');
  C.effacerBrouillon(st, 'u-lys');
  assert.strictEqual(C.lireBrouillon(st, 'u-lys'), null);
  m.set('rr-brouillon-u-lys', '{pas du json');
  assert.strictEqual(C.lireBrouillon(st, 'u-lys'), null);
  const casse = { getItem() { throw new Error('interdit'); }, setItem() { throw new Error('plein'); }, removeItem() { throw new Error('x'); } };
  assert.strictEqual(C.lireBrouillon(casse, 'u-lys'), null);
  assert.strictEqual(C.ecrireBrouillon(casse, 'u-lys', b), false);
  C.effacerBrouillon(casse, 'u-lys'); // ne lève pas
  assert.strictEqual(C.lireBrouillon(null, 'u-lys'), null);
});

test('US-5 : un montant enregistré se remet dans un champ et se relit à l\'identique', () => {
  assert.strictEqual(C.montantSaisie(1250), '12,50');
  assert.strictEqual(C.montantSaisie(0), '0,00');
  assert.strictEqual(C.montantSaisie(123456), '1234,56');
  assert.strictEqual(C.montantSaisie(null), '');
  for (const c of [0, 5, 1250, 123456, 10000000]) assert.strictEqual(C.lireMontant(C.montantSaisie(c)).centimes, c);
});

test('US-9.2 / RD-9 : un brouillon relu n\'est repris que s\'il a la bonne forme', () => {
  const ligne = { categorie: 'Livres', sous_categorie: '', marque: '', quantite: '2', detail: '<b>x</b>' };
  assert.strictEqual(C.brouillonValide({ type: 'achat', id: 'a1', champs: { lieu: 'Brocante', prix: '12,50', lignes: [ligne] } }), true);
  assert.strictEqual(C.brouillonValide({ type: 'articles', id: 'e1', cible: 'a1', champs: { lignes: [] } }), true);
  assert.strictEqual(C.brouillonValide({ type: 'vente', id: 's1', cible: 'r1', champs: { motif: 'vendu', prix: '3' } }), true);
  for (const b of [null, 'texte', [], {}, { type: 'autre', id: 'x', champs: {} },
    { type: 'achat', champs: {} }, { type: 'achat', id: 3, champs: {} },
    { type: 'vente', id: 's1', champs: {} }, { type: 'articles', id: 'e1', cible: 'a1' },
    { type: 'achat', id: 'a1', champs: { prix: 12 } }, { type: 'achat', id: 'a1', champs: { lieu: { html: '<b>' } } },
    { type: 'achat', id: 'a1', champs: { lignes: 'x' } }, { type: 'achat', id: 'a1', champs: { lignes: [{ categorie: 1 }] } },
    { type: 'achat', id: 'a1', champs: { lignes: [null] } }, { type: 'achat', id: 'a1', champs: [] }]) {
    assert.strictEqual(C.brouillonValide(b), false, JSON.stringify(b));
  }
});

// Tranche 5 : dette entre Lys et Léa (US-8, choix 7, 40, 41).
const ligne = (profil, paye, encaisse = 0, verse = 0, recu = 0) =>
  ({ profil, paye_centimes: paye, encaisse_centimes: encaisse, verse_centimes: verse, recu_centimes: recu });

test('US-8.1 / US-8.2 : Lys a payé 100 €, rien d\'autre : Léa doit 50 € à Lys', () => {
  assert.deepStrictEqual(C.dette([ligne('lys', 10000), ligne('lea', 0)]), { de: 'lea', a: 'lys', centimes: 5000 });
});

test('US-8.1 / choix 7 : encaissé net (prix − frais) d\'une vente, à la charge de celle qui encaisse', () => {
  // Lys a payé 30 € ; Léa a encaissé 50 € net : soldes 30 et −50, écart 80, Léa doit 40 € à Lys.
  assert.deepStrictEqual(C.dette([ligne('lys', 3000), ligne('lea', 0, 5000)]), { de: 'lea', a: 'lys', centimes: 4000 });
  // L'inverse : Lys encaisse plus qu'elle n'a payé, c'est Lys qui doit.
  assert.deepStrictEqual(C.dette([ligne('lys', 0, 2000), ligne('lea', 1000)]), { de: 'lys', a: 'lea', centimes: 1500 });
});

test('US-8.3 : un règlement remet la dette à 0 ; versé et reçu comptent dans le solde', () => {
  assert.strictEqual(C.dette([ligne('lys', 10000, 0, 0, 5000), ligne('lea', 0, 0, 5000, 0)]), null);
  // Un nouvel achat de Léa après le règlement : Lys doit la moitié.
  assert.deepStrictEqual(C.dette([ligne('lys', 10000, 0, 0, 5000), ligne('lea', 2000, 0, 5000, 0)]), { de: 'lys', a: 'lea', centimes: 1000 });
});

test('choix 41 : dette arrondie au centime inférieur ; quittes sous 2 centimes d\'écart', () => {
  assert.deepStrictEqual(C.dette([ligne('lys', 1001), ligne('lea', 0)]), { de: 'lea', a: 'lys', centimes: 500 });
  assert.strictEqual(C.dette([ligne('lys', 1), ligne('lea', 0)]), null);
  assert.strictEqual(C.dette([ligne('lys', 0), ligne('lea', 0)]), null);
  assert.strictEqual(C.dette([ligne('lys', 700), ligne('lea', 700)]), null);
});

test('US-8 : moins de deux personnes connues, pas de dette', () => {
  assert.strictEqual(C.dette([]), null);
  assert.strictEqual(C.dette([ligne('lys', 5000)]), null);
});

test('US-8.2 : la phrase de l\'écran « Comptes entre nous »', () => {
  const prenoms = [{ id: 'lys', prenom: 'Lys' }, { id: 'lea', prenom: 'Léa' }];
  assert.strictEqual(C.phraseDette({ de: 'lea', a: 'lys', centimes: 1250 }, prenoms).replace(/\s/g, ' '), 'Léa doit 12,50 € à Lys');
  assert.strictEqual(C.phraseDette(null, prenoms), 'Vous êtes quittes');
});

// Tranche 6 : page mensuelle et graphiques (US-10, US-11, choix 28, 47 à 49, DC-74). Données inventées.
const ACHATS6 = [
  { id: 'a1', date_achat: '2025-01-31', prix_centimes: 1000 },
  { id: 'a2', date_achat: '2025-03-01', prix_centimes: 2550 },
  { id: 'a3', date_achat: '2025-12-31', prix_centimes: 300 },
  { id: 'a4', date_achat: '2026-01-01', prix_centimes: 700 },
];
const SORTIES6 = [
  { article_id: 'r1', motif: 'vendu', date_sortie: '2025-02-01', prix_centimes: 1500, frais_centimes: 200 },
  { article_id: 'r2', motif: 'vendu', date_sortie: '2025-03-15', prix_centimes: 0, frais_centimes: 0 },
  { article_id: 'r3', motif: 'vendu', date_sortie: '2025-03-20', prix_centimes: 400, frais_centimes: 600 },
  { article_id: 'd1', motif: 'donne', date_sortie: '2025-03-02', prix_centimes: null, frais_centimes: null },
  { article_id: 'p1', motif: 'perdu', date_sortie: '2025-03-03', prix_centimes: null, frais_centimes: null },
  { article_id: 'g1', motif: 'garde', date_sortie: '2025-04-04', prix_centimes: null, frais_centimes: null },
  { article_id: 'r4', motif: 'vendu', date_sortie: '2026-01-01', prix_centimes: 900, frais_centimes: 0 },
];
const COUTS6 = { r1: 500, r2: 100, r3: 250, d1: 375, p1: 125, g1: 333, r4: 700 };
const CATS6 = { r1: 'Robes', r2: 'Jouets', r3: 'Robes', r4: 'Jouets', d1: 'Robes', p1: 'Livres', g1: 'Livres' };

test('US-10.1 : par mois, dépensé, encaissé net, bénéfice = encaissé net − dépensé', () => {
  const b = C.bilanMensuel(2025, ACHATS6, SORTIES6, COUTS6);
  assert.strictEqual(b.mois.length, 12);
  assert.deepStrictEqual(b.mois[0], { mois: 1, depense: 1000, encaisse: 0, benefice: -1000, sansVente: 0 });
  assert.deepStrictEqual(b.mois[1], { mois: 2, depense: 0, encaisse: 1300, benefice: 1300, sansVente: 0 });
  // Mars : vente à 0 €, vente à frais plus grands que le prix (encaissé −2 €), un donné et un perdu.
  assert.deepStrictEqual(b.mois[2], { mois: 3, depense: 2550, encaisse: -200, benefice: -2750, sansVente: 500 });
  assert.deepStrictEqual(b.mois[3], { mois: 4, depense: 0, encaisse: 0, benefice: 0, sansVente: 333 });
  assert.deepStrictEqual(b.mois[11], { mois: 12, depense: 300, encaisse: 0, benefice: -300, sansVente: 0 });
});

test('US-10.2 / choix 47 : mois sans mouvement à 0 ; le 31/12 et le 01/01 tombent dans leur année', () => {
  const b = C.bilanMensuel(2025, ACHATS6, SORTIES6, COUTS6);
  for (const m of [5, 6, 7, 8, 9, 10, 11]) assert.deepStrictEqual(b.mois[m - 1], { mois: m, depense: 0, encaisse: 0, benefice: 0, sansVente: 0 });
  const b26 = C.bilanMensuel(2026, ACHATS6, SORTIES6, COUTS6);
  assert.deepStrictEqual(b26.mois[0], { mois: 1, depense: 700, encaisse: 900, benefice: 200, sansVente: 0 });
  const vide = C.bilanMensuel(2019, ACHATS6, SORTIES6, COUTS6);
  assert.ok(vide.mois.every((m) => m.depense === 0 && m.encaisse === 0 && m.benefice === 0 && m.sansVente === 0));
  assert.deepStrictEqual(vide.total, { depense: 0, encaisse: 0, benefice: 0, sansVente: 0 });
});

test('US-10.3 / choix 28 : total de l\'année ; le coût des sorties sans vente est à part, pas retiré du bénéfice', () => {
  const b = C.bilanMensuel(2025, ACHATS6, SORTIES6, COUTS6);
  assert.deepStrictEqual(b.total, { depense: 3850, encaisse: 1100, benefice: -2750, sansVente: 833 });
  assert.strictEqual(b.total.benefice, b.mois.reduce((s, m) => s + m.benefice, 0));
});

test('choix 47 : années proposées, décroissantes, avec l\'année en cours même sans mouvement', () => {
  assert.deepStrictEqual(C.anneesBilan(ACHATS6, SORTIES6, 2027), [2027, 2026, 2025]);
  assert.deepStrictEqual(C.anneesBilan([], [], 2026), [2026]);
  assert.deepStrictEqual(C.anneesBilan([{ date_achat: '2024-06-01' }], [{ date_sortie: '2026-02-01' }], 2026), [2026, 2024]);
});

test('US-11.2 / US-11.3 / choix 49 : bénéfice cumulé = cumul des bénéfices de la page mensuelle', () => {
  const b = C.bilanMensuel(2025, ACHATS6, SORTIES6, COUTS6);
  const c = C.beneficeCumule(b, 12);
  assert.strictEqual(c.length, 12);
  assert.deepStrictEqual(c.slice(0, 4), [{ mois: 1, cumul: -1000 }, { mois: 2, cumul: 300 }, { mois: 3, cumul: -2450 }, { mois: 4, cumul: -2450 }]);
  assert.strictEqual(c[11].cumul, b.total.benefice);
  assert.deepStrictEqual(C.beneficeCumule(b, 3).map((x) => x.mois), [1, 2, 3]); // année en cours : jusqu'au mois en cours
});

test('US-11.1 / choix 48 : ventes par catégorie, période tout, année, mois ; tri par nombre puis nom', () => {
  assert.deepStrictEqual(C.ventesParCategorie(SORTIES6, CATS6, null), [{ categorie: 'Jouets', n: 2 }, { categorie: 'Robes', n: 2 }]);
  assert.deepStrictEqual(C.ventesParCategorie(SORTIES6, CATS6, { annee: 2025 }), [{ categorie: 'Robes', n: 2 }, { categorie: 'Jouets', n: 1 }]);
  assert.deepStrictEqual(C.ventesParCategorie(SORTIES6, CATS6, { annee: 2025, mois: 3 }), [{ categorie: 'Jouets', n: 1 }, { categorie: 'Robes', n: 1 }]);
  assert.deepStrictEqual(C.ventesParCategorie(SORTIES6, CATS6, { annee: 2025, mois: 4 }), []); // « gardé » n'est pas une vente
});

// ---------- Tranche 7 : statistiques (US-12, choix 51 à 58, DC-80) ----------
const ACHATS7 = [
  { id: 'A1', date_achat: '2025-01-10', lieu: 'Emmaüs Nord', prix_centimes: 1000 },
  { id: 'A2', date_achat: '2025-03-05', lieu: 'emmaus  nord', prix_centimes: 600 },
  { id: 'A3', date_achat: '2024-11-20', lieu: null, prix_centimes: 300 },
  { id: 'A4', date_achat: '2025-06-01', lieu: 'Vide-grenier', prix_centimes: 900 },
];
const art7 = (id, achat, cat, sc, m, cout, enStock) => ({ id, achat_id: achat, date_achat: ACHATS7.find((a) => a.id === achat).date_achat,
  categorie_nom: cat, sous_categorie_nom: sc, marque_nom: m, detail: `détail ${id}`, cout_centimes: cout, en_stock: enStock });
const ARTICLES7 = [
  art7('a1', 'A1', 'Livres', 'BD', 'Dupuis', 500, false),
  art7('a2', 'A1', 'Livres', null, null, 500, false),
  art7('a3', 'A2', 'Puzzles', 'Cadre', 'Djeco', 300, false),
  art7('a4', 'A2', 'Puzzles', 'Cadre', 'Djeco', 300, true),
  art7('a5', 'A3', 'Livres', 'BD', 'Dupuis', 300, false),
  art7('a6', 'A4', 'Puzzles', null, 'Janod', 450, true),
  art7('a7', 'A4', 'Puzzles', null, 'Janod', 450, false),
];
const SORTIES7 = [
  { id: 's1', article_id: 'a1', motif: 'vendu', date_sortie: '2025-02-10', prix_centimes: 1500, frais_centimes: 200 },
  { id: 's2', article_id: 'a2', motif: 'vendu', date_sortie: '2025-03-10', prix_centimes: 400, frais_centimes: null },
  { id: 's3', article_id: 'a3', motif: 'vendu', date_sortie: '2025-03-25', prix_centimes: 700, frais_centimes: 100 },
  { id: 's5', article_id: 'a5', motif: 'vendu', date_sortie: '2025-02-01', prix_centimes: 800, frais_centimes: 0 },
  { id: 's7', article_id: 'a7', motif: 'perdu', date_sortie: '2025-07-01', prix_centimes: null, frais_centimes: null },
];
const V7 = C.ventesDetaillees(SORTIES7, ARTICLES7, ACHATS7);

test('US-12 / choix 52 : une ligne par vente (pas les sorties sans vente), bénéfice = prix − frais − coût', () => {
  assert.strictEqual(V7.length, 4);
  const s1 = V7.find((v) => v.id === 's1');
  assert.deepStrictEqual(s1, { id: 's1', article_id: 'a1', date_vente: '2025-02-10', date_achat: '2025-01-10', prix: 1500, frais: 200, cout: 500,
    benefice: 800, categorie: 'Livres', sous_categorie: 'BD', marque: 'Dupuis', lieu: 'Emmaüs Nord' });
  assert.strictEqual(V7.find((v) => v.id === 's2').benefice, -100); // vente à perte, frais absents = 0
  assert.strictEqual(V7.find((v) => v.id === 's5').lieu, null);
});

test('US-12 / choix 51 : filtre de période (tout, année, mois) et de catégorie', () => {
  const ids = (l) => l.map((v) => v.id).sort();
  assert.deepStrictEqual(ids(C.filtrerVentes(V7, null, null)), ['s1', 's2', 's3', 's5']);
  assert.deepStrictEqual(ids(C.filtrerVentes(V7, { annee: 2025, mois: 3 }, null)), ['s2', 's3']);
  assert.deepStrictEqual(ids(C.filtrerVentes(V7, { annee: 2024 }, null)), []);
  assert.deepStrictEqual(ids(C.filtrerVentes(V7, null, 'Puzzles')), ['s3']);
  assert.deepStrictEqual(ids(C.filtrerVentes(V7, { annee: 2025 }, 'Livres')), ['s1', 's2', 's5']);
});

test('US-12.1 / choix 52 : rentables par catégorie, sous-catégorie, marque ; « Sans … » ; tri bénéfice puis nom', () => {
  assert.deepStrictEqual(C.rentables(V7, 'categorie'), [
    { nom: 'Livres', n: 3, benefice: 1200, marge: 400 }, { nom: 'Puzzles', n: 1, benefice: 300, marge: 300 }]);
  assert.deepStrictEqual(C.rentables(V7, 'sous_categorie'), [
    { nom: 'BD', n: 2, benefice: 1300, marge: 650 }, { nom: 'Cadre', n: 1, benefice: 300, marge: 300 },
    { nom: 'Sans sous-catégorie', n: 1, benefice: -100, marge: -100 }]);
  assert.deepStrictEqual(C.rentables(V7, 'marque').map((x) => x.nom), ['Dupuis', 'Djeco', 'Sans marque']);
  // Égalité de bénéfice : par nom ; marge arrondie au centime le plus proche, symétrique pour une perte.
  const v = (categorie, benefice) => ({ categorie, benefice });
  assert.deepStrictEqual(C.rentables([v('Zèbre', 1), v('Zèbre', 2), v('Âne', 3)], 'categorie'),
    [{ nom: 'Âne', n: 1, benefice: 3, marge: 3 }, { nom: 'Zèbre', n: 2, benefice: 3, marge: 2 }]);
  assert.strictEqual(C.rentables([v('X', -1), v('X', -2)], 'categorie')[0].marge, -2);
});

test('US-12.2 / choix 53 : délai moyen de vente par catégorie, arrondi au jour, du plus rapide au plus lent', () => {
  assert.deepStrictEqual(C.delaisDeVente(V7), [{ nom: 'Puzzles', n: 1, jours: 20 }, { nom: 'Livres', n: 3, jours: 54 }]); // (31+59+73)/3
});

test('US-12.5 / choix 56 : prix de vente moyen par catégorie, frais non déduits, du plus cher au moins cher', () => {
  assert.deepStrictEqual(C.prixMoyens(V7), [{ nom: 'Livres', n: 3, prix: 900 }, { nom: 'Puzzles', n: 1, prix: 700 }]);
});

test('US-12.6 / choix 57 : saisonnalité, douze mois toutes années confondues', () => {
  const s = C.saisonnalite([...V7, { ...V7[0], id: 'x', date_vente: '2023-02-14', benefice: 50 }]);
  assert.strictEqual(s.length, 12);
  assert.deepStrictEqual(s[1], { mois: 2, n: 3, benefice: 1350 });
  assert.deepStrictEqual(s[2], { mois: 3, n: 2, benefice: 200 });
  assert.deepStrictEqual(s[0], { mois: 1, n: 0, benefice: 0 });
});

test('US-12.4 / choix 55 : meilleurs lieux, regroupés sans accents ni espaces, « Lieu non noté », période et catégorie', () => {
  assert.deepStrictEqual(C.meilleursLieux(V7, ARTICLES7, ACHATS7, null, null), [
    { nom: 'Emmaüs Nord', achetes: 4, vendus: 3, benefice: 1000 },
    { nom: 'Lieu non noté', achetes: 1, vendus: 1, benefice: 500 },
    { nom: 'Vide-grenier', achetes: 2, vendus: 0, benefice: 0 }]);
  assert.deepStrictEqual(C.meilleursLieux(V7, ARTICLES7, ACHATS7, { annee: 2025, mois: 3 }, null),
    [{ nom: 'Emmaüs Nord', achetes: 2, vendus: 2, benefice: 200 }]);
  assert.deepStrictEqual(C.meilleursLieux(V7, ARTICLES7, ACHATS7, { annee: 2025 }, null).find((l) => l.nom === 'Lieu non noté'),
    { nom: 'Lieu non noté', achetes: 0, vendus: 1, benefice: 500 }); // acheté en 2024, vendu en 2025
  assert.deepStrictEqual(C.meilleursLieux(V7, ARTICLES7, ACHATS7, null, 'Puzzles'), [
    { nom: 'Emmaüs Nord', achetes: 2, vendus: 1, benefice: 300 }, { nom: 'Vide-grenier', achetes: 2, vendus: 0, benefice: 0 }]);
});

test('US-12.3 / choix 54 : stock qui dort, strictement plus de N jours, plus anciens d\'abord, filtre de catégorie', () => {
  const r = C.stockQuiDort(ARTICLES7, 90, '2025-06-15', null);
  assert.deepStrictEqual({ n: r.n, valeur: r.valeur, ids: r.articles.map((a) => a.id), jours: r.articles[0].jours }, { n: 1, valeur: 300, ids: ['a4'], jours: 102 });
  assert.strictEqual(C.stockQuiDort(ARTICLES7, 102, '2025-06-15', null).n, 0); // 102 jours n'est pas « plus de 102 »
  assert.deepStrictEqual(C.stockQuiDort(ARTICLES7, 10, '2025-06-15', null).articles.map((a) => a.id), ['a4', 'a6']);
  assert.strictEqual(C.stockQuiDort(ARTICLES7, 10, '2025-06-15', 'Livres').n, 0);
});

test('choix 54 : nombre de jours du stock qui dort, de 1 à 3 650', () => {
  assert.deepStrictEqual(C.lireJours('90'), { jours: 90 });
  assert.deepStrictEqual(C.lireJours(' 3650 '), { jours: 3650 });
  for (const t of ['', '0', '3651', 'abc', '12,5', '-4']) assert.deepStrictEqual(C.lireJours(t), { erreur: 'Indique un nombre de jours entre 1 et 3 650' }, t);
});

test('US-12.7 / choix 58 : seuil de 3 ventes', () => {
  assert.strictEqual(C.ASSEZ_DE_VENTES, 3);
});

test('US-12 / DC-81 : textes des lignes de statistiques (pluriels, montants)', () => {
  const nb = (s) => s.replace(/\s/g, ' ');
  assert.strictEqual(nb(C.texteStat('rentables', { n: 3, benefice: 1200, marge: 400 })), '3 vendus · bénéfice 12,00 € · marge 4,00 €');
  assert.strictEqual(nb(C.texteStat('rentables', { n: 1, benefice: -100, marge: -100 })), '1 vendu · bénéfice -1,00 € · marge -1,00 €');
  assert.strictEqual(nb(C.texteStat('delais', { n: 1, jours: 1 })), '1 vente · 1 jour en moyenne');
  assert.strictEqual(nb(C.texteStat('delais', { n: 3, jours: 54 })), '3 ventes · 54 jours en moyenne');
  assert.strictEqual(nb(C.texteStat('prix', { n: 2, prix: 900 })), '2 ventes · 9,00 € en moyenne');
  assert.strictEqual(nb(C.texteStat('lieux', { achetes: 1, vendus: 0, benefice: 0 })), '1 acheté · 0 vendu · bénéfice 0,00 €');
  assert.strictEqual(nb(C.texteStat('lieux', { achetes: 4, vendus: 3, benefice: 1000 })), '4 achetés · 3 vendus · bénéfice 10,00 €');
  assert.strictEqual(nb(C.texteStat('saison', { n: 0, benefice: 0 })), '0 vente · bénéfice 0,00 €');
  assert.strictEqual(nb(C.texteStat('dort', { jours: 102 })), '102 jours');
  assert.strictEqual(nb(C.texteStat('dort-total', { n: 2, valeur: 750 })), '2 articles · valeur 7,50 €');
  assert.strictEqual(C.nomArticleDort({ categorie_nom: 'Livres', sous_categorie_nom: null, marque_nom: 'Dupuis', detail: 'Tintin' }), 'Livres · Dupuis · Tintin');
});

// ---------- Tranche 8 : export CSV (US-13.1, choix 59 à 61, DC-87) ----------
const BOM = '\uFEFF';
const PROFILS8 = [{ id: 'p-lys', prenom: 'Lys' }, { id: 'p-lea', prenom: 'Léa' }];
const lignesCsv = (t) => t.slice(1).split('\r\n');

test('US-13.1 : champ CSV entre guillemets si ; " ou retour à la ligne, guillemets doublés', () => {
  assert.strictEqual(C.champCsv('Djeco'), 'Djeco');
  assert.strictEqual(C.champCsv('a;b'), '"a;b"');
  assert.strictEqual(C.champCsv('dit "neuf"'), '"dit ""neuf"""');
  assert.strictEqual(C.champCsv('ligne1\nligne2'), '"ligne1\nligne2"');
  assert.strictEqual(C.champCsv('Éveil bébé'), 'Éveil bébé');
  assert.strictEqual(C.champCsv(null), '');
  assert.strictEqual(C.champCsv(undefined), '');
  assert.strictEqual(C.champCsv(3), '3');
});

test('US-13.1 / choix 60 : un texte saisi qui ressemble à une formule est précédé d\'une apostrophe', () => {
  assert.strictEqual(C.champCsv('=1+1'), "'=1+1");
  assert.strictEqual(C.champCsv('+33 6'), "'+33 6");
  assert.strictEqual(C.champCsv('-moitié'), "'-moitié");
  assert.strictEqual(C.champCsv('@lys'), "'@lys");
  assert.strictEqual(C.champCsv('\tx'), "'\tx");
  assert.strictEqual(C.champCsv('=A1;B1'), '"\'=A1;B1"');
  assert.strictEqual(C.champCsv('a=b'), 'a=b');
});

test('US-13.1 / choix 60 : montant « 12,50 » sans €, négatif non protégé (c\'est un nombre)', () => {
  assert.strictEqual(C.champCsv(C.montantCsv(1250)), '12,50');
  assert.strictEqual(C.champCsv(C.montantCsv(0)), '0,00');
  assert.strictEqual(C.champCsv(C.montantCsv(5)), '0,05');
  assert.strictEqual(C.champCsv(C.montantCsv(-300)), '-3,00');
  assert.strictEqual(C.champCsv(C.montantCsv(123456789)), '1234567,89');
});

test('US-13.1 / choix 60 : fichier avec BOM, point-virgule, fins de ligne Windows, ligne de titres', () => {
  const t = C.versCsv(['Nom', 'Prix'], [['a;b', C.montantCsv(150)], ['c', C.montantCsv(0)]]);
  assert.ok(t.startsWith(BOM));
  assert.strictEqual(t, `${BOM}Nom;Prix\r\n"a;b";1,50\r\nc;0,00\r\n`);
  assert.strictEqual(C.versCsv(['A'], []), `${BOM}A\r\n`);
});

test('US-13.1 / choix 59 : nom du fichier avec la date locale du jour', () => {
  assert.strictEqual(C.nomFichierCsv('achats', new Date(2026, 0, 5, 0, 30)), 'reines-recup-achats-2026-01-05.csv');
});

test('US-13.1 / choix 61 / US-14.5 : fichier des achats, consommables dits « oui »', () => {
  const t = C.csvAchats([
    { id: 'a1', date_achat: '2026-03-02', lieu: 'Brocante de Vertou', prix_centimes: 1250, paye_par: 'p-lea', nb_articles: 3, detail: 'lot "jouets"', cree_par: 'p-lys', cree_le: '2026-03-02T10:00:00Z' },
    { id: 'a2', date_achat: '2026-03-01', lieu: null, prix_centimes: 0, paye_par: 'p-lys', nb_articles: 0, consommable: true, detail: null, cree_par: 'p-lys', cree_le: '2026-03-01T10:00:00Z' },
  ], PROFILS8);
  const l = lignesCsv(t);
  assert.strictEqual(l[0], "Date;Lieu;Prix payé;Payé par;Nombre d'articles;Consommables;Détail;Saisi par;Saisi le;Identifiant");
  assert.strictEqual(l[1], '01/03/2026;;0,00;Lys;0;oui;;Lys;01/03/2026;a2'); // du plus ancien au plus récent
  assert.strictEqual(l[2], '02/03/2026;Brocante de Vertou;12,50;Léa;3;non;"lot ""jouets""";Lys;02/03/2026;a1');
  assert.strictEqual(l[3], '');
});

test('US-13.1 / choix 61 : fichier des articles, tous, avec leur état', () => {
  const achats = [{ id: 'a1', lieu: 'Vertou' }];
  const articles = [
    { id: 'r2', achat_id: 'a1', date_achat: '2026-03-02', categorie_nom: 'Livres', sous_categorie_nom: null, marque_nom: null, detail: null, cout_centimes: 417, en_stock: true },
    { id: 'r1', achat_id: 'a1', date_achat: '2026-03-02', categorie_nom: 'Puzzles', sous_categorie_nom: 'Cadre', marque_nom: 'Djeco', detail: '=SOMME(A1)', emplacement: 'Carton 3', cout_centimes: 417, en_stock: false },
    { id: 'r3', achat_id: 'a1', date_achat: '2026-03-02', categorie_nom: 'Livres', sous_categorie_nom: 'BD', marque_nom: null, detail: null, cout_centimes: 416, en_stock: false },
  ];
  const sorties = [
    { id: 's1', article_id: 'r1', motif: 'vendu', date_sortie: '2026-04-01' },
    { id: 's3', article_id: 'r3', motif: 'donne', date_sortie: '2026-04-02' },
  ];
  const l = lignesCsv(C.csvArticles(articles, sorties, achats));
  assert.strictEqual(l[0], "Date d'achat;Lieu;Catégorie;Sous-catégorie;Marque;Détail;Emplacement;Coût;État;Date de sortie;Identifiant de l'achat;Identifiant");
  assert.deepStrictEqual(l.slice(1, 4), [
    "02/03/2026;Vertou;Puzzles;Cadre;Djeco;'=SOMME(A1);Carton 3;4,17;vendu;01/04/2026;a1;r1",
    '02/03/2026;Vertou;Livres;;;;;4,17;en stock;;a1;r2',
    '02/03/2026;Vertou;Livres;BD;;;;4,16;donné;02/04/2026;a1;r3',
  ]);
});

test('US-13.1 / choix 61 : fichier des ventes avec bénéfice, ventes seulement', () => {
  const achats = [{ id: 'a1', lieu: 'Vertou' }];
  const articles = [{ id: 'r1', achat_id: 'a1', date_achat: '2026-03-02', categorie_nom: 'Puzzles', sous_categorie_nom: 'Cadre', marque_nom: 'Djeco', detail: 'complet', cout_centimes: 417 }];
  const sorties = [
    { id: 's1', article_id: 'r1', motif: 'vendu', date_sortie: '2026-04-01', prix_centimes: 300, frais_centimes: 50, encaisse_par: 'p-lea' },
    { id: 's2', article_id: 'r9', motif: 'perdu', date_sortie: '2026-04-01', prix_centimes: null, frais_centimes: null, encaisse_par: null },
  ];
  const l = lignesCsv(C.csvVentes(sorties, articles, achats, PROFILS8));
  assert.strictEqual(l[0], "Date de vente;Catégorie;Sous-catégorie;Marque;Détail;Prix;Frais;Coût;Bénéfice;Encaissé par;Date d'achat;Lieu d'achat;Identifiant");
  assert.strictEqual(l[1], '01/04/2026;Puzzles;Cadre;Djeco;complet;3,00;0,50;4,17;-1,67;Léa;02/03/2026;Vertou;s1');
  assert.strictEqual(l.length, 3);
});

test('US-13.1 / choix 61 : fichier des règlements', () => {
  const l = lignesCsv(C.csvReglements([
    { id: 'g2', date_reglement: '2026-05-02', montant_centimes: 1250, de: 'p-lea', a: 'p-lys' },
    { id: 'g1', date_reglement: '2026-05-01', montant_centimes: 99, de: 'p-lys', a: 'p-lea' },
  ], PROFILS8));
  assert.deepStrictEqual(l.slice(0, 3), ['Date;Montant;De;À;Identifiant', '01/05/2026;0,99;Lys;Léa;g1', '02/05/2026;12,50;Léa;Lys;g2']);
});

test('US-13.1 / choix 61 : fichier des listes, masqués compris', () => {
  const l = lignesCsv(C.csvListes(
    [{ id: 2, nom: 'Puzzles', masque: false }, { id: 1, nom: 'Éveil bébé', masque: true }],
    [{ id: 5, categorie_id: 2, nom: 'Cadre', masque: true }, { id: 4, categorie_id: 1, nom: 'Hochets', masque: false }],
    [{ id: 7, nom: 'Djeco', masque: false }],
  ));
  assert.deepStrictEqual(l.slice(0, 7), [
    'Liste;Nom;Catégorie;Masqué',
    'Catégorie;Éveil bébé;;oui',
    'Catégorie;Puzzles;;non',
    'Sous-catégorie;Hochets;Éveil bébé;non',
    'Sous-catégorie;Cadre;Puzzles;oui',
    'Marque;Djeco;;non',
    '',
  ]);
});

test('ANO-2 (recette V1, choix 13) : un texte trop long est refusé avec un message, jamais coupé', () => {
  assert.strictEqual(C.messageLongueur('Le lieu', 'a'.repeat(200), 200), '');
  assert.strictEqual(C.messageLongueur('Le lieu', 'a'.repeat(201), 200), 'Le lieu ne peut pas dépasser 200 caractères (il en a 201)');
  assert.strictEqual(C.messageLongueur('Le détail de l\'achat', 'é'.repeat(1001), 1000), 'Le détail de l\'achat ne peut pas dépasser 1 000 caractères (il en a 1 001)');
  // compté comme la base (char_length) : un émoji vaut un caractère
  assert.strictEqual(C.messageLongueur('Le lieu', '😀'.repeat(200), 200), '');
  assert.strictEqual(C.messageLongueur('Le lieu', null, 200), '');
  assert.strictEqual(C.messageLongueur('Le lieu', '  ' + 'a'.repeat(200) + '  ', 200), '');
  // un nom de liste est resserré par la base (espaces répétés = un seul) : compté de même
  const nom = 'a'.repeat(100) + '     ' + 'b'.repeat(99);
  assert.strictEqual(C.messageLongueur('Le nom', nom, 200, true), '');
  assert.strictEqual(C.messageLongueur('Le détail', nom, 200), 'Le détail ne peut pas dépasser 200 caractères (il en a 204)');
});

test('US-2.9 / US-2.10 / choix 66 : prix des lignes d\'un achat et prix payé calculé seul', () => {
  // Toutes les lignes ont un prix : le prix payé est la somme (prix × quantité).
  assert.deepStrictEqual(C.prixDesLignes([{ prix: '2,50', quantite: '2' }, { prix: '2', quantite: '1' }]),
    { prix: [250, 200], total: 700 });
  // Une ligne sans prix (facultatif) : pas de total, le prix payé se tape.
  assert.deepStrictEqual(C.prixDesLignes([{ prix: '3', quantite: '1' }, { prix: ' ', quantite: '2' }]),
    { prix: [300, null], total: null });
  // Aucune ligne : pas de total.
  assert.deepStrictEqual(C.prixDesLignes([]), { prix: [], total: null });
  // Prix illisible ou négatif : message qui nomme le prix de l'article.
  assert.match(C.prixDesLignes([{ prix: '-1', quantite: '1' }]).erreur, /^Prix de l'article/);
  assert.match(C.prixDesLignes([{ prix: '1,234', quantite: '1' }]).erreur, /^Prix de l'article/);
  // Quantité illisible pendant la frappe : pas de total (le contrôle de la quantité se fait à l'envoi).
  assert.strictEqual(C.prixDesLignes([{ prix: '2', quantite: '' }]).total, null);
});

test('US-14.4 / US-10.1 : un achat de consommables compte dans le « dépensé » de son mois', () => {
  const b = C.bilanMensuel(2026, [
    { date_achat: '2026-04-03', prix_centimes: 1000 },
    { date_achat: '2026-04-20', prix_centimes: 840, consommable: true },
  ], [], {});
  assert.strictEqual(b.mois[3].depense, 1840);
  assert.strictEqual(b.total.depense, 1840);
});

test('US-15.3 : une photo est réduite à son grand côté, sans jamais être agrandie', () => {
  assert.deepStrictEqual(C.tailleReduite(4000, 3000, 1200), { largeur: 1200, hauteur: 900 });
  assert.deepStrictEqual(C.tailleReduite(3000, 4000, 1200), { largeur: 900, hauteur: 1200 });
  assert.deepStrictEqual(C.tailleReduite(4032, 3024, 200), { largeur: 200, hauteur: 150 });
  assert.deepStrictEqual(C.tailleReduite(800, 600, 1200), { largeur: 800, hauteur: 600 }, 'déjà petite : inchangée');
  assert.deepStrictEqual(C.tailleReduite(1000, 333, 200), { largeur: 200, hauteur: 67 }, 'arrondi');
  assert.deepStrictEqual(C.tailleReduite(10000, 10, 200), { largeur: 200, hauteur: 1 }, 'au moins 1 px');
});
