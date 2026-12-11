#!/usr/bin/env node
// Contrôle du cahier de tests (skill plan-de-tests, section 4). Sans dépendance.
// Usage : node tests/outils/cahier.js [--racine <dossier>] [--version V1] [--maj] [--silencieux]
//   (sans option : contrôle et chiffres ; code de sortie 1 s'il trouve un défaut)
//   --maj : réécrit dans la matrice les colonnes « Début du critère », « Cas » et « Auto »
//           (relevées de la spec, des cas et de tests/auto/) ; Criticité et Couverture restent à la main.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const NB_DEBUT = 50;
const TYPES = ['nominal', 'limite', 'erreur', 'robustesse', 'général', 'non-régression'];
const CRITICITES = ['haute', 'moyenne', 'basse'];
// Fichiers de tests/auto/ qui testent les outils du cahier, pas l'appli : leurs noms citent des identifiants en exemple.
const OUTILS_DE_TEST = /^(cahier|couverture)/;
const RE_ID = /\b(US-\d+\.\d+[a-z]?|EG-\d+|CD-\d+)\b/g;
const RE_ID_UN = /^(US-\d+\.\d+[a-z]?|EG-\d+|CD-\d+)$/;

const norm = (s) => s.replace(/\*\*|`|~~/g, '').replace(/\s+/g, ' ').trim();
function debut(s) {
  const t = norm(s).replace(/\|/g, '/');
  return t.length > NB_DEBUT ? `${t.slice(0, NB_DEBUT).trimEnd()}…` : t;
}
const base = (id) => id.replace(/^(US-\d+\.\d+)[a-z]$/, '$1');
const lire = (f) => fs.readFileSync(f, 'utf8');

// ---------- spec : identifiant -> texte du critère ----------
function lireSpec(texte) {
  const ids = new Map();
  let section = null;
  let k = 0;
  let choix = false;
  for (const ligne of texte.split(/\r?\n/)) {
    let m;
    if ((m = ligne.match(/^## (US-\d+)\b/))) { section = m[1]; k = 0; choix = false; continue; }
    if (/^## Choix par défaut/.test(ligne)) { section = null; choix = true; continue; }
    if (/^## Exigences générales/.test(ligne)) { section = 'EG'; choix = false; continue; }
    if (/^## /.test(ligne)) { section = null; choix = false; continue; }
    if (section && section.startsWith('US-') && (m = ligne.match(/^- \[[ xX]\] (.*)$/))) {
      k += 1; ids.set(`${section}.${k}`, m[1]); continue;
    }
    if (section === 'EG' && (m = ligne.match(/^- (?:\[[ xX]\] )?\*\*(EG-\d+)\s*(.*)$/))) { ids.set(m[1], m[2]); continue; }
    if (choix && (m = ligne.match(/^(\d+)\. (.*)$/))) ids.set(`CD-${m[1]}`, m[2]);
  }
  return ids;
}

// ---------- tests automatiques : identifiants cités par les noms ----------
function idsDuTitre(t) {
  const r = new Set();
  const suite = (reste, n, k, prefixe, fabrique) => {
    let cur = reste; let dernier = k;
    for (;;) {
      let mm;
      if ((mm = cur.match(/^\s*(?:\/|,|et)\s*(?:US-)?(\d+)\.(\d+)/)) && prefixe === 'US') {
        r.add(`US-${mm[1]}.${mm[2]}`); dernier = Number(mm[2]); n = mm[1]; cur = cur.slice(mm[0].length); continue;
      }
      if ((mm = cur.match(/^\s*à\s*(?:US-)?(\d+)\.(\d+)/)) && prefixe === 'US') {
        if (mm[1] === n) for (let i = dernier; i <= Number(mm[2]); i += 1) r.add(`US-${n}.${i}`);
        dernier = Number(mm[2]); cur = cur.slice(mm[0].length); continue;
      }
      if ((mm = cur.match(/^\s*(?:\/|,|et)\s*(\d+)(?![.\d])/)) && prefixe === 'CD') {
        r.add(fabrique(mm[1])); dernier = Number(mm[1]); cur = cur.slice(mm[0].length); continue;
      }
      if ((mm = cur.match(/^\s*à\s*(\d+)(?![.\d])/)) && prefixe === 'CD') {
        for (let i = dernier; i <= Number(mm[1]); i += 1) r.add(fabrique(i)); dernier = Number(mm[1]); cur = cur.slice(mm[0].length); continue;
      }
      break;
    }
  };
  let m;
  const reUS = /US-(\d+)\.(\d+)/g;
  while ((m = reUS.exec(t))) { r.add(`US-${m[1]}.${m[2]}`); suite(t.slice(reUS.lastIndex), m[1], Number(m[2]), 'US'); }
  const reEG = /EG-(\d+)/g;
  while ((m = reEG.exec(t))) r.add(`EG-${m[1]}`);
  const reCD = /(?:[Cc]hoix\s+|CD-)(\d+)/g;
  while ((m = reCD.exec(t))) { r.add(`CD-${m[1]}`); suite(t.slice(reCD.lastIndex), null, Number(m[1]), 'CD', (x) => `CD-${x}`); }
  return r;
}
function titresDeTest(source) {
  const titres = [];
  for (const ligne of source.split(/\r?\n/)) {
    const m = ligne.match(/^\s*(?:test|it)\(\s*(['"`])/);
    if (!m) continue;
    const q = m[1]; let i = ligne.indexOf(q, ligne.indexOf('(')) + 1; let t = '';
    while (i < ligne.length && ligne[i] !== q) { if (ligne[i] === '\\') i += 1; t += ligne[i] || ''; i += 1; }
    titres.push(t);
  }
  return titres;
}
function releverAuto(dossier) {
  const parId = new Map(); // id -> { n, fichiers:Set }
  if (!fs.existsSync(dossier)) return parId;
  for (const f of fs.readdirSync(dossier).filter((x) => x.endsWith('.js') && !OUTILS_DE_TEST.test(x)).sort()) {
    const nom = f.replace(/\.test\.js$|\.js$/g, '');
    for (const t of titresDeTest(lire(path.join(dossier, f)))) {
      for (const id of idsDuTitre(t)) {
        const e = parId.get(id) || { n: 0, fichiers: new Set() };
        e.n += 1; e.fichiers.add(nom); parId.set(id, e);
      }
    }
  }
  return parId;
}
const texteAuto = (e) => (e ? `${e.n} : ${[...e.fichiers].sort().join(', ')}` : '');

// ---------- cahier ----------
const cellules = (ligne) => ligne.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
function lireCahier(fichiers) {
  const matrice = []; const cas = []; const questions = new Map(); const refsH = new Set();
  const defauts = [];
  for (const f of fichiers) {
    const nom = path.basename(f);
    const lignes = lire(f).split(/\r?\n/);
    lignes.forEach((ligne, i) => {
      let m;
      if ((m = ligne.match(/^- \*\*Q-(\d+)\*\*/))) { questions.set(Number(m[1]), nom); }
      else for (const h of ligne.matchAll(/\bH-(\d+)\b/g)) refsH.add(Number(h[1]));
      if (!ligne.trim().startsWith('|')) return;
      const c = cellules(ligne);
      if (RE_ID_UN.test(c[0])) matrice.push({ fichier: f, ligne: i, cells: c, id: c[0] });
      else if (/^CT-\d+$/.test(c[0])) cas.push({ fichier: f, ligne: i, cells: c, num: Number(c[0].slice(3)), nom });
    });
  }
  return { matrice, cas, questions, refsH, defauts };
}
const idsDeCellule = (s) => [...new Set([...s.matchAll(RE_ID)].map((x) => x[1]))];
const supprime = (c) => /^supprimé/i.test(c.cells[1] || '');

// ---------- contrôles ----------
function controler(spec, cahier, auto) {
  const d = [];
  const alertes = [];
  const { matrice, cas, questions, refsH } = cahier;
  // matrice
  const parId = new Map();
  for (const r of matrice) {
    if (parId.has(r.id)) d.push(`matrice : « ${r.id} » apparaît deux fois`);
    parId.set(r.id, r);
    if (r.cells.length !== 6) d.push(`matrice : ${r.id} a ${r.cells.length} colonnes au lieu de 6`);
  }
  for (const id of spec.keys()) {
    if (!parId.has(id) && ![...parId.keys()].some((x) => base(x) === id && x !== id)) d.push(`spec : « ${id} » n'a pas de ligne dans la matrice`);
  }
  for (const r of matrice) {
    const b = base(r.id);
    if (!spec.has(b)) { d.push(`matrice : « ${r.id} » n'existe pas dans la spec`); continue; }
    const attendu = debut(spec.get(b));
    const lu = (r.cells[1] || '').replace(/\s+/g, ' ');
    if (r.id === b && lu !== attendu) d.push(`texte changé : ${r.id} : matrice « ${lu} », spec « ${attendu} »`);
    if (!CRITICITES.includes(r.cells[2])) d.push(`matrice : ${r.id} : criticité « ${r.cells[2]} » invalide (haute, moyenne, basse)`);
    const couv = r.cells[5] || '';
    if (!/^(complète|partielle|aucune|retiré)/.test(couv)) d.push(`matrice : ${r.id} : couverture « ${couv} » invalide (complète, partielle, aucune : raison)`);
    if (/^aucune/.test(couv) && !/^aucune\s*:\s*\S/.test(couv)) d.push(`matrice : ${r.id} : « aucune » sans raison (écrire « aucune : raison »)`);
  }
  // cas : numérotation, forme
  const nums = new Map();
  for (const c of cas) {
    if (nums.has(c.num)) d.push(`cas : CT-${c.num} en double (${nums.get(c.num)} et ${c.nom})`);
    nums.set(c.num, c.nom);
  }
  const max = Math.max(0, ...nums.keys());
  for (let n = 1; n <= max; n += 1) if (!nums.has(n)) d.push(`cas : numéro CT-${n} manquant (un cas supprimé garde son numéro)`);
  const citeParId = new Map();
  const typesCas = new Map(); const verdicts = { OK: 0, KO: 0, 'non joué': 0, 'à jouer': 0 };
  for (const c of cas) {
    if (supprime(c)) continue;
    const x = c.cells;
    if (x.length !== 9) { d.push(`CT-${c.num} : ${x.length} colonnes au lieu de 9 (un « | » dans une cellule ?)`); continue; }
    if (!x[1]) d.push(`CT-${c.num} : titre vide`);
    if (!x[5]) d.push(`CT-${c.num} : étapes vides`);
    if (!x[6]) d.push(`CT-${c.num} : attendu vide`);
    if (!TYPES.includes(x[3])) d.push(`CT-${c.num} : type « ${x[3]} » invalide`);
    typesCas.set(x[3], (typesCas.get(x[3]) || 0) + 1);
    const ids = idsDeCellule(x[2]);
    if (!ids.length) d.push(`CT-${c.num} : aucune exigence citée`);
    for (const id of ids) {
      if (!spec.has(base(id))) d.push(`orphelin : CT-${c.num} cite « ${id} », absent de la spec`);
      else if (!parId.has(id)) d.push(`CT-${c.num} cite « ${id} », absent de la matrice`);
      (citeParId.get(id) || citeParId.set(id, []).get(id)).push(c.num);
      if (ids.length > 1 && !x[6].includes(id)) d.push(`CT-${c.num} : l'attendu ne dit rien de « ${id} » (découper par exigence)`);
    }
    for (const id of idsDeCellule(x[6])) if (!ids.includes(id)) d.push(`CT-${c.num} : l'attendu cite « ${id} » absent de la colonne Exigences`);
    const v = x[7];
    if (v === '') verdicts['à jouer'] += 1;
    else if (/^OK/.test(v)) verdicts.OK += 1;
    else if (/^KO/.test(v)) verdicts.KO += 1;
    else if (/^non joué/.test(v)) verdicts['non joué'] += 1;
    else d.push(`CT-${c.num} : verdict « ${v} » invalide (OK, KO, non joué : raison)`);
  }
  // matrice : colonnes Cas et Auto, couverture
  const stats = { total: 0, avecCas: 0, completes: 0, protegees: 0, haute: 0, hauteProtegees: 0, parCrit: {}, aucune: [], partielle: [] };
  for (const r of matrice) {
    if (!spec.has(base(r.id)) || r.cells.length !== 6) continue;
    const couv = r.cells[5] || '';
    if (/^retiré/.test(couv)) continue;
    stats.total += 1;
    const crit = r.cells[2];
    stats.parCrit[crit] = (stats.parCrit[crit] || 0) + 1;
    const mesCas = (citeParId.get(r.id) || []).sort((a, b) => a - b);
    const cellCas = [...(r.cells[3] || '').matchAll(/CT-(\d+)/g)].map((x) => Number(x[1])).sort((a, b) => a - b);
    if (mesCas.join() !== cellCas.join()) d.push(`matrice : ${r.id} : colonne Cas « ${cellCas.map((n) => `CT-${n}`).join(', ') || '—'} », cas qui la citent « ${mesCas.map((n) => `CT-${n}`).join(', ') || '—'} »`);
    if (/^aucune/.test(couv)) { if (mesCas.length) d.push(`matrice : ${r.id} : couverture « aucune » mais des cas la citent`); stats.aucune.push(r.id); }
    else {
      if (!mesCas.length) d.push(`matrice : ${r.id} n'est citée par aucun cas`);
      if (/^partielle/.test(couv)) stats.partielle.push(r.id);
    }
    if (mesCas.length) stats.avecCas += 1;
    if (/^complète/.test(couv)) stats.completes += 1;
    const e = auto.get(r.id);
    const cellAuto = (r.cells[4] || '').replace(/^—$/, '');
    if (e) {
      if (cellAuto !== texteAuto(e)) d.push(`matrice : ${r.id} : colonne Auto ${cellAuto ? `« ${cellAuto} »` : 'vide'}, tests relevés « ${texteAuto(e)} »`);
      stats.protegees += 1; if (crit === 'haute') stats.hauteProtegees += 1;
    } else if (cellAuto && !/^manuel\s*:\s*\S/.test(cellAuto)) d.push(`matrice : ${r.id} : colonne Auto « ${cellAuto} » mais aucun test ne cite cet identifiant (écrire « manuel : raison » ou vider)`);
    if (crit === 'haute') {
      stats.haute += 1;
      if (!e && !/^manuel\s*:\s*\S/.test(cellAuto)) alertes.push(r.id);
    }
  }
  // hypothèses et questions
  const qn = [...questions.keys()].sort((a, b) => a - b);
  qn.forEach((n, i) => { if (n !== i + 1) d.push(`questions : numérotation non continue (Q-${n} à la place de Q-${i + 1})`); });
  for (const h of refsH) if (!questions.has(h)) d.push(`hypothèse : H-${h} citée, sans question Q-${h}`);
  for (const q of qn) if (!refsH.has(q)) d.push(`question : Q-${q} sans hypothèse (H-${q}) citée dans le cahier`);
  return { defauts: d, alertes, stats, typesCas, verdicts, nbCas: cas.filter((c) => !supprime(c)).length, nbSupprimes: cas.filter(supprime).length, nbQuestions: qn.length };
}

// ---------- mise à jour de la matrice ----------
function majMatrice(spec, cahier, auto) {
  const citeParId = new Map();
  for (const c of cahier.cas) {
    if (supprime(c) || c.cells.length !== 9) continue;
    for (const id of idsDeCellule(c.cells[2])) (citeParId.get(id) || citeParId.set(id, []).get(id)).push(c.num);
  }
  const parFichier = new Map();
  for (const r of cahier.matrice) {
    if (!spec.has(base(r.id)) || r.cells.length !== 6) continue;
    const cells = r.cells.slice();
    if (r.id === base(r.id)) cells[1] = debut(spec.get(r.id));
    cells[3] = (citeParId.get(r.id) || []).sort((a, b) => a - b).map((n) => `CT-${n}`).join(', ') || '—';
    const e = auto.get(r.id);
    if (e) cells[4] = texteAuto(e); else if (!/^manuel/.test(cells[4])) cells[4] = '';
    (parFichier.get(r.fichier) || parFichier.set(r.fichier, []).get(r.fichier)).push({ ligne: r.ligne, texte: `| ${cells.join(' | ')} |` });
  }
  for (const [f, lignes] of parFichier) {
    const brut = lire(f); const eol = brut.includes('\r\n') ? '\r\n' : '\n';
    const tab = brut.split(/\r?\n/);
    for (const l of lignes) tab[l.ligne] = l.texte;
    fs.writeFileSync(f, tab.join(eol));
  }
  return [...parFichier.values()].reduce((a, l) => a + l.length, 0);
}

// ---------- programme ----------
function lancer(argv) {
  const opt = (nom, defaut) => { const i = argv.indexOf(nom); return i >= 0 ? argv[i + 1] : defaut; };
  const racine = path.resolve(opt('--racine', path.resolve(__dirname, '../..')));
  const version = opt('--version', 'V1');
  const sortie = [];
  const dire = (s = '') => sortie.push(s);
  const fichierSpec = path.join(racine, 'SPEC.md');
  const dossierTests = path.join(racine, 'tests');
  if (!fs.existsSync(fichierSpec)) return { code: 2, texte: `SPEC.md introuvable dans ${racine}` };
  const re = new RegExp(`^PLAN-DE-TESTS-${version}(-.+)?\\.md$`);
  const fichiers = fs.existsSync(dossierTests) ? fs.readdirSync(dossierTests).filter((f) => re.test(f)).sort().map((f) => path.join(dossierTests, f)) : [];
  if (!fichiers.length) return { code: 2, texte: `aucun cahier tests/PLAN-DE-TESTS-${version}*.md dans ${racine}` };
  const spec = lireSpec(lire(fichierSpec));
  const auto = releverAuto(path.join(dossierTests, 'auto'));
  let cahier = lireCahier(fichiers);
  if (argv.includes('--maj')) {
    const n = majMatrice(spec, cahier, auto);
    dire(`matrice mise à jour : ${n} lignes (Début du critère, Cas, Auto)`);
    cahier = lireCahier(fichiers);
  }
  const r = controler(spec, cahier, auto);
  const s = r.stats;
  const pct = (a, b) => (b ? `${Math.round((1000 * a) / b) / 10} %` : '—');
  dire(`Cahier : ${fichiers.map((f) => path.basename(f)).join(', ')}`);
  dire(`Spec : ${spec.size} exigences (${[...spec.keys()].filter((k) => k.startsWith('US-')).length} critères d'US, ${[...spec.keys()].filter((k) => k.startsWith('EG-')).length} EG, ${[...spec.keys()].filter((k) => k.startsWith('CD-')).length} CD) ; matrice : ${s.total} lignes comptées`);
  dire(`Exigences par criticité : ${CRITICITES.map((c) => `${c} ${s.parCrit[c] || 0}`).join(' ; ')}`);
  dire(`Cas : ${r.nbCas} (${r.nbSupprimes} supprimés) ; par type : ${TYPES.map((t) => `${t} ${r.typesCas.get(t) || 0}`).join(' ; ')}`);
  dire(`Taux 1, exigences avec au moins un cas : ${s.avecCas}/${s.total} (${pct(s.avecCas, s.total)})`);
  dire(`Taux 2, exigences complètes : ${s.completes}/${s.total} (${pct(s.completes, s.total)})`);
  dire(`Taux 3, exigences protégées par un test automatique : ${s.protegees}/${s.total} (${pct(s.protegees, s.total)}) ; criticité haute : ${s.hauteProtegees}/${s.haute} (${pct(s.hauteProtegees, s.haute)})`);
  dire(`Couverture partielle (${s.partielle.length}) : ${s.partielle.join(', ') || '—'}`);
  dire(`Couverture aucune (${s.aucune.length}) : ${s.aucune.join(', ') || '—'}`);
  dire(`Criticité haute sans test automatique ni « manuel : raison » (${r.alertes.length}, à écrire : alerte, pas un défaut du cahier) : ${r.alertes.join(', ') || '—'}`);
  dire(`Questions : ${r.nbQuestions}`);
  dire(`Verdicts : OK ${r.verdicts.OK} ; KO ${r.verdicts.KO} ; non joué ${r.verdicts['non joué']} ; à jouer ${r.verdicts['à jouer']}`);
  if (r.defauts.length) { dire(); dire(`${r.defauts.length} DÉFAUT(S) :`); r.defauts.forEach((x) => dire(`  - ${x}`)); }
  else dire('Aucun défaut.');
  return { code: r.defauts.length ? 1 : 0, texte: sortie.join('\n'), defauts: r.defauts, resultat: r };
}

if (require.main === module) {
  const res = lancer(process.argv.slice(2));
  console.log(res.texte);
  process.exit(res.code);
}
module.exports = { lancer, lireSpec, idsDuTitre, debut };
