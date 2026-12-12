// Test du script tests/outils/cahier.js (skill plan-de-tests, section 4) :
// un cahier d'exemple fautif doit être signalé, le vrai cahier V1 doit passer.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { lancer, idsDuTitre, lireSpec, debut } = require('../outils/cahier.js');

const SPEC = `# Spec d'exemple
## US-1 : Se connecter
- [ ] La connexion se fait par mail et mot de passe.
- [ ] Un mauvais mot de passe affiche un message.

## Exigences générales
- [ ] **EG-1 Volume** : l'appli reste utilisable avec 5 000 articles.
- **EG-2 Accessibilité** : textes de 16 px au moins.

## Choix par défaut (à contester !)
1. **Appli web installable** : un seul code pour tous les téléphones.
`;
const TEXTE = {
  'US-1.1': 'La connexion se fait par mail et mot de passe.',
  'US-1.2': 'Un mauvais mot de passe affiche un message.',
  'EG-1': "Volume** : l'appli reste utilisable avec 5 000 articles.",
  'EG-2': 'Accessibilité** : textes de 16 px au moins.',
  'CD-1': 'Appli web installable** : un seul code pour tous les téléphones.',
};
const ligneMatrice = (id, crit, cas, auto, couv) => `| ${id} | ${debut(TEXTE[id])} | ${crit} | ${cas} | ${auto} | ${couv} |`;
const MATRICE = [
  ligneMatrice('US-1.1', 'haute', 'CT-1', '1 : exemple', 'complète'),
  ligneMatrice('US-1.2', 'moyenne', 'CT-1, CT-2', '', 'complète'),
  ligneMatrice('EG-1', 'moyenne', 'CT-3', 'manuel : mesure hors suite', 'partielle'),
  ligneMatrice('EG-2', 'basse', 'CT-3', '', 'complète'),
  ligneMatrice('CD-1', 'basse', 'CT-3', '', 'complète'),
];
const CAS = [
  '| CT-1 | Connexion | US-1.1, US-1.2 | nominal | Lys | ouvrir | US-1.1 : connectée. US-1.2 : message affiché | OK | |',
  '| CT-2 | Mauvais mot de passe | US-1.2 | erreur | Lys | se tromper | Message affiché (H-1) | | |',
  '| CT-3 | Général | EG-1, EG-2, CD-1 | général | volume | mesurer | EG-1 : sous 3 s. EG-2 : 16 px. CD-1 : un seul code | | |',
];
const QUESTIONS = ['- **Q-1** (H-1) Quel message exactement ?'];
const AUTO = "test('US-1.1 : connexion par mail', () => {});\n";

function projet({ spec = SPEC, matrice = MATRICE, cas = CAS, questions = QUESTIONS, auto = AUTO } = {}) {
  const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'cahier-test-'));
  fs.mkdirSync(path.join(racine, 'tests', 'auto'), { recursive: true });
  fs.writeFileSync(path.join(racine, 'SPEC.md'), spec);
  const entete = '| Exigence | Début du critère | Criticité | Cas | Auto | Couverture |\n|---|---|---|---|---|---|';
  const enteteCas = '| CT | Titre | Exigences | Type | Données | Étapes | Attendu | Verdict | Preuve |\n|---|---|---|---|---|---|---|---|---|';
  fs.writeFileSync(path.join(racine, 'tests', 'PLAN-DE-TESTS-V1.md'), `# Cahier\n${entete}\n${matrice.join('\n')}\n`);
  fs.writeFileSync(path.join(racine, 'tests', 'PLAN-DE-TESTS-V1-A-lot.md'), `# Lot A\n${enteteCas}\n${cas.join('\n')}\n\n${questions.join('\n')}\n`);
  fs.writeFileSync(path.join(racine, 'tests', 'auto', 'exemple.test.js'), auto);
  return racine;
}
const jouer = (racine, ...opts) => lancer(['--racine', racine, ...opts]);
const remplacer = (liste, avant, apres) => liste.map((l) => l.replace(avant, apres));
const nettoyer = (racine) => fs.rmSync(racine, { recursive: true, force: true });

test('un petit cahier correct passe, avec ses taux', () => {
  const racine = projet();
  try {
    const r = jouer(racine);
    assert.deepStrictEqual(r.defauts, []);
    assert.strictEqual(r.code, 0);
    assert.match(r.texte, /Taux 1, exigences avec au moins un cas : 5\/5/);
    assert.match(r.texte, /Taux 2, exigences complètes : 4\/5/);
    assert.match(r.texte, /Taux 3, exigences protégées par un test automatique : 1\/5.*criticité haute : 1\/1/);
    assert.match(r.texte, /nominal 1 ; limite 0 ; erreur 1 ; robustesse 0 ; général 1/);
    assert.match(r.texte, /OK 1 ; KO 0 ; non joué 0 ; à jouer 2/);
  } finally { nettoyer(racine); }
});

test('signale un identifiant orphelin (cité par un cas, absent de la spec)', () => {
  const racine = projet({ cas: remplacer(CAS, 'US-1.1, US-1.2', 'US-1.1, US-9.9, US-1.2') });
  try {
    const r = jouer(racine);
    assert.strictEqual(r.code, 1);
    assert.match(r.defauts.join('\n'), /orphelin : CT-1 cite « US-9\.9 »/);
  } finally { nettoyer(racine); }
});

test('signale une ligne de matrice qui n\'existe pas dans la spec, et un critère oublié', () => {
  const matrice = [...MATRICE.filter((l) => !l.startsWith('| CD-1 ')), ligneMatrice('US-1.2', 'basse', 'CT-2', '', 'complète').replace('US-1.2', 'US-7.7')];
  const racine = projet({ matrice });
  try {
    const t = jouer(racine).defauts.join('\n');
    assert.match(t, /« US-7\.7 » n'existe pas dans la spec/);
    assert.match(t, /spec : « CD-1 » n'a pas de ligne dans la matrice/);
  } finally { nettoyer(racine); }
});

test('signale un texte de critère changé dans la spec depuis la matrice', () => {
  const racine = projet({ spec: SPEC.replace('par mail et mot de passe', 'par code envoyé par SMS') });
  try {
    const r = jouer(racine);
    assert.strictEqual(r.code, 1);
    assert.match(r.defauts.join('\n'), /texte changé : US-1\.1/);
  } finally { nettoyer(racine); }
});

test('signale un numéro de cas en double et un numéro manquant', () => {
  const doublon = jouer(projet({ cas: remplacer(CAS, '| CT-2 |', '| CT-1 |') }));
  const trou = jouer(projet({ cas: remplacer(CAS, '| CT-3 |', '| CT-5 |') }));
  assert.match(doublon.defauts.join('\n'), /CT-1 en double/);
  assert.match(trou.defauts.join('\n'), /numéro CT-3 manquant/);
  assert.match(trou.defauts.join('\n'), /numéro CT-4 manquant/);
});

test('un cas « supprimé » garde son numéro et ne compte pas', () => {
  const cas = [...CAS.slice(0, 2), '| CT-3 | supprimé (critère retiré) |', '| CT-4 | Général | EG-1, EG-2, CD-1 | général | volume | mesurer | EG-1 : a. EG-2 : b. CD-1 : c | | |'];
  const racine = projet({ cas });
  try {
    const r = jouer(racine);
    assert.match(r.texte, /Cas : 3 \(1 supprimés\)/);
    assert.match(r.defauts.join('\n'), /colonne Cas « CT-3 »/);
  } finally { nettoyer(racine); }
});

test('signale une colonne Cas fausse et une exigence qu\'aucun cas ne cite', () => {
  const racine = projet({
    matrice: remplacer(MATRICE, '| CT-1, CT-2 |', '| CT-2 |'),
    cas: CAS.map((l) => l.replace('EG-1, EG-2, CD-1', 'EG-1, EG-2').replace(' CD-1 : un seul code', '')),
  });
  try {
    const t = jouer(racine).defauts.join('\n');
    assert.match(t, /US-1\.2 : colonne Cas « CT-2 », cas qui la citent « CT-1, CT-2 »/);
    assert.match(t, /CD-1 n'est citée par aucun cas/);
  } finally { nettoyer(racine); }
});

test('signale un attendu qui ne découpe pas par exigence, ou qui cite une exigence absente', () => {
  const sans = CAS.map((l) => l.replace('US-1.2 : message affiché', 'message affiché'));
  const en_plus = CAS.map((l) => l.replace('Message affiché (H-1)', 'US-1.1 : message affiché (H-1)'));
  assert.match(jouer(projet({ cas: sans })).defauts.join('\n'), /CT-1 : l'attendu ne dit rien de « US-1\.2 »/);
  assert.match(jouer(projet({ cas: en_plus })).defauts.join('\n'), /CT-2 : l'attendu cite « US-1\.1 » absent de la colonne Exigences/);
});

test('relève la colonne Auto dans les noms de tests, signale un écart, --maj la corrige', () => {
  const racine = projet({ auto: "test('US-1.1 / 1.2 : connexion', () => {});\ntest('EG-2 : 16 px', () => {});\n" });
  try {
    const avant = jouer(racine);
    const t = avant.defauts.join('\n');
    assert.strictEqual(avant.code, 1);
    assert.match(t, /US-1\.2 : colonne Auto vide, tests relevés « 1 : exemple »/);
    assert.doesNotMatch(t, /US-1\.1 : colonne Auto/);
    assert.match(t, /EG-2 : colonne Auto vide, tests relevés « 1 : exemple »/);
    const maj = jouer(racine, '--maj');
    assert.deepStrictEqual(maj.defauts, []);
    assert.match(fs.readFileSync(path.join(racine, 'tests', 'PLAN-DE-TESTS-V1.md'), 'utf8'), /\| US-1\.2 \|[^\n]*\| 1 : exemple \| complète \|/);
    assert.match(maj.texte, /Taux 3, exigences protégées par un test automatique : 3\/5/);
  } finally { nettoyer(racine); }
});

test('une cellule Auto « manuel » est gardée par --maj et comptée non protégée ; sans raison ou avec un test, elle est signalée', () => {
  const racine = projet();
  try {
    const r = jouer(racine, '--maj');
    assert.deepStrictEqual(r.defauts, []);
    assert.match(fs.readFileSync(path.join(racine, 'tests', 'PLAN-DE-TESTS-V1.md'), 'utf8'), /\| EG-1 \|[^\n]*\| manuel : mesure hors suite \| partielle \|/);
    assert.match(r.texte, /exigences protégées par un test automatique : 1\/5/);
  } finally { nettoyer(racine); }
  const sans = projet({ matrice: remplacer(MATRICE, 'manuel : mesure hors suite', 'manuel') });
  const avecTest = projet({ auto: AUTO + "test('EG-1 : volume', () => {});\n" });
  try {
    assert.match(jouer(sans).defauts.join('\n'), /EG-1 : colonne Auto « manuel »/);
    assert.match(jouer(avecTest).defauts.join('\n'), /EG-1 : colonne Auto « manuel : mesure hors suite », tests relevés/);
  } finally { nettoyer(sans); nettoyer(avecTest); }
});

test('criticité haute sans test automatique : alerte, pas un défaut', () => {
  const racine = projet({ auto: '', matrice: remplacer(MATRICE, '| 1 : exemple |', '|  |') });
  try {
    const r = jouer(racine);
    assert.deepStrictEqual(r.defauts, []);
    assert.match(r.texte, /Criticité haute sans test automatique[^\n]*: US-1\.1/);
  } finally { nettoyer(racine); }
});

test('hypothèses et questions : une H sans Q, et une Q sans H, sont signalées', () => {
  const sansQ = projet({ questions: [] });
  const qEnTrop = projet({ questions: [...QUESTIONS, '- **Q-2** (H-2) Autre question ?'] });
  try {
    assert.match(jouer(sansQ).defauts.join('\n'), /H-1 citée, sans question Q-1/);
    assert.match(jouer(qEnTrop).defauts.join('\n'), /Q-2 sans hypothèse/);
  } finally { nettoyer(sansQ); nettoyer(qEnTrop); }
});

test('couverture « aucune » : raison obligatoire, aucun cas permis', () => {
  const sans = projet({ matrice: [...MATRICE.slice(0, 4), ligneMatrice('CD-1', 'basse', 'CT-3', '', 'aucune')] });
  try {
    const t = jouer(sans).defauts.join('\n');
    assert.match(t, /CD-1 : « aucune » sans raison/);
    assert.match(t, /CD-1 : couverture « aucune » mais des cas la citent/);
  } finally { nettoyer(sans); }
});

test('lit les critères de la spec : numéros d\'US, EG avec ou sans case, choix par défaut', () => {
  const ids = [...lireSpec(SPEC).keys()];
  assert.deepStrictEqual(ids, ['US-1.1', 'US-1.2', 'EG-1', 'EG-2', 'CD-1']);
});

test('identifiants cités par un nom de test : listes, plages, « choix », sans confondre DC et CD', () => {
  const ids = (t) => [...idsDuTitre(t)].sort();
  assert.deepStrictEqual(ids('US-8.1 / 8.2 / 8.3 / choix 42 à 44 : phrase'), ['CD-42', 'CD-43', 'CD-44', 'US-8.1', 'US-8.2', 'US-8.3']);
  assert.deepStrictEqual(ids('US-12.1 à 12.3 / choix 50 à 52'), ['CD-50', 'CD-51', 'CD-52', 'US-12.1', 'US-12.2', 'US-12.3']);
  assert.deepStrictEqual(ids('Choix 37 / choix 14 : masqué'), ['CD-14', 'CD-37']);
  assert.deepStrictEqual(ids('choix 34 et 39 : refus'), ['CD-34', 'CD-39']);
  assert.deepStrictEqual(ids('US-2.5 / US-2.6 : coût'), ['US-2.5', 'US-2.6']);
  assert.deepStrictEqual(ids('US-1.6 / US-2 : achat'), ['US-1.6']);
  assert.deepStrictEqual(ids('EG-3 / DC-64 / RD-2 : doublons'), ['EG-3']);
  assert.deepStrictEqual(ids('CD-5 : centimes'), ['CD-5']);
});

test('le vrai cahier V1 couvre toute la spec, sans défaut', () => {
  const r = lancer([]);
  assert.deepStrictEqual(r.defauts, []);
  assert.strictEqual(r.code, 0);
  assert.match(r.texte, /Spec : 137 exigences/);
});
