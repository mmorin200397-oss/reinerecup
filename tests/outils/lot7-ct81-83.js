// CT-81, CT-82, CT-83 : cinq exports, format, textes piégés.
'use strict';
const X = require('./lot7-lib.js');
const R = { debut: new Date().toISOString() };
const bidon = (e) => String(e.message).slice(0, 300);
(async () => {
  const T = await X.jetons();
  const o = await X.ouvrirExport('lys'); const p = o.page; R.navigateur = o.navigateur;
  // Étape préalable : règlement de la dette par Lys depuis Comptes
  await X.allerComptes(p); R.comptes_avant = X.phrase(await X.ecran(p));
  await p.locator('#btn-regler').click(); await X.attendre(p, 500); await p.locator('#conf-oui').click(); await X.attendre(p, 1500);
  R.comptes_apres = X.phrase(await X.ecran(p)); R.reglements_base = (await X.reglements()).map((x) => ({ montant: x.montant_centimes, date: x.date_reglement }));
  await X.aller(p, 'Bilan'); await p.locator('[data-vue-bilan=export]').click(); await X.attendre(p, 700);
  R.boutons_export = await p.evaluate(() => [...document.querySelectorAll('[data-export]')].filter((b) => b.offsetParent).map((b) => b.getAttribute('data-export') + ':' + b.innerText.trim()));
  R.texte_export = (await X.ecran(p)).join(' | ');
  const F = {}; R.fichiers = {};
  for (const t of X.TYPES) { try { const e = await X.exporter(p, t, 'CT-81-' + t); const a = X.analyser(e.buf); F[t] = a; R.fichiers[t] = { nom: e.nom, octets: a.octets, bom: a.bom, crlf: a.crlf, lfSeul: a.lfSeul, crSeul: a.crSeul, nbRecords: a.nbRecords, colonnes: a.colonnes, entete: a.entete }; } catch (e) { R.fichiers[t] = { exception: bidon(e) }; } }
  const d = new Date(); const j = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; R.date_jour = j;
  R.noms_ok = X.TYPES.every((t) => R.fichiers[t].nom === `reines-recup-${t}-${j}.csv`);
  // contenus
  R.achats = F.achats.recs; R.ventes = F.ventes.recs; R.reglements = F.reglements.recs;
  R.articles_etats = (() => { const h = F.articles.entete; return h; })(); R.articles_lignes = F.articles.recs.length - 1; R.articles_toutes = F.articles.recs.slice(0, 15);
  R.listes_lignes = F.listes.recs.length - 1; R.listes_entete = F.listes.entete; R.listes_extraits = [F.listes.recs[1], F.listes.recs[2], F.listes.recs[F.listes.recs.length - 1]];
  const iM = F.listes.entete.findIndex((x) => /masqu/i.test(x)); R.listes_masque_valeurs = [...new Set(F.listes.recs.slice(1).map((r) => r[iM]))];
  R.listes_types = {}; for (const r of F.listes.recs.slice(1)) R.listes_types[r[0]] = (R.listes_types[r[0]] || 0) + 1;
  // CT-82 : formats par cellule
  const toutes = X.TYPES.flatMap((t) => F[t].recs.slice(1).map((r) => ({ t, r })));
  R.ct82 = {
    bom: Object.fromEntries(X.TYPES.map((t) => [t, F[t].bom])), crlf_seul: X.TYPES.every((t) => F[t].lfSeul === 0 && F[t].crSeul === 0), colonnes_constantes: X.TYPES.every((t) => F[t].colonnes.length === 1),
    cellules_avec_euro: toutes.filter(({ r }) => r.some((c) => /€/.test(c))).length, cellules_montant_point: toutes.filter(({ r }) => r.some((c) => /^-?\d+\.\d\d$/.test(c))).length,
    dates_iso: toutes.filter(({ r }) => r.some((c) => /^\d{4}-\d{2}-\d{2}/.test(c))).length, dates_jjmmaaaa: toutes.filter(({ r }) => r.some((c) => /^\d{2}\/\d{2}\/\d{4}$/.test(c))).length,
    montants_virgule: toutes.filter(({ r }) => r.some((c) => /^-?\d+,\d\d$/.test(c))).length,
    accents: { eveil: F.listes.recs.some((r) => r.some((c) => c === 'Éveil bébé')), ecole: F.listes.recs.some((r) => r.some((c) => c === "L'École des loisirs" || c === 'L’École des loisirs')), alterations: toutes.filter(({ r }) => r.some((c) => /\uFFFD|Ã./.test(c))).length },
    premiers_octets_hex: Object.fromEntries(X.TYPES.map((t) => [t, X.fs.readFileSync(X.path.join(X.PR, `CT-81-${t}.csv`)).slice(0, 12).toString('hex')])),
    v5_negatif: F.ventes.recs.filter((r) => r.some((c) => /^'?-\d/.test(c))).map((r) => r.filter((c) => /^'?-\d/.test(c))),
    format_dates_entete: F.ventes.entete
  };
  // CT-83 : achats piégés (API publique, comme un client : un champ de saisie ne porte ni tabulation ni retour chariot)
  const piege = ['=1+1', '+33 6 00', '-5', '@SOMME(A1)', '\tx', '\rx', '"cité"; avec ; point-virgule', 'ligne un\nligne deux'];
  R.ct83 = { envoi: [], lecture: [] };
  for (let i = 0; i < piege.length; i++) {
    const id = X.crypto.randomUUID(); const t = piege[i];
    const x = await X.RPC('enregistrer_achat', { p: { id, date_achat: '2026-12-14', lieu: t, prix_centimes: 100 + i, paye_par: T.lys.id, detail: t, articles: [{ categorie: 'Livres', sous_categorie: null, marque: null, quantite: 1, detail: t }] } }, T.lys.jeton);
    R.ct83.envoi.push({ i, texte: JSON.stringify(t), status: x.status, data: x.status === 200 ? undefined : x.data });
  }
  const bd = (await X.S(X.cfg, '/rest/v1/achats?select=id,lieu,detail,prix_centimes&prix_centimes=in.(100,101,102,103,104,105,106,107)&order=prix_centimes')).data;
  const bda = (await X.S(X.cfg, '/rest/v1/articles?select=achat_id,detail&order=cree_le&limit=5000')).data;
  // recharger la page pour récupérer l'export à jour
  await p.reload(); await X.attendre(p, 1200); await X.aller(p, 'Bilan'); await p.locator('[data-vue-bilan=export]').click(); await X.attendre(p, 600);
  const ea = await X.exporter(p, 'achats', 'CT-83-achats'); const er = await X.exporter(p, 'articles', 'CT-83-articles');
  const A = X.analyser(ea.buf), B = X.analyser(er.buf);
  R.ct83.colonnes_achats = A.colonnes; R.ct83.colonnes_articles = B.colonnes; R.ct83.nb_achats = A.nbRecords - 1; R.ct83.nb_articles = B.nbRecords - 1; R.ct83.entete_achats = A.entete; R.ct83.entete_articles = B.entete;
  const iL = A.entete.findIndex((x) => /lieu/i.test(x)), iD = A.entete.findIndex((x) => /d[ée]tail/i.test(x)), iPrix = A.entete.findIndex((x) => /prix/i.test(x));
  const attendu = (s) => (s && /^[=+\-@\t\r]/.test(s) ? "'" + s : s);
  for (const b of bd) {
    const ligne = A.recs.find((r) => r[iPrix] === (b.prix_centimes / 100).toFixed(2).replace('.', ','));
    const art = bda.find((x) => x.achat_id === b.id);
    const jD = B.entete.findIndex((x) => /d[ée]tail/i.test(x));
    const lArt = B.recs.find((r) => r.some((c) => c.replace(/^'/, '') === (art && art.detail))) ;
    R.ct83.lecture.push({ base_lieu: JSON.stringify(b.lieu), base_detail: JSON.stringify(b.detail), csv_lieu: ligne && JSON.stringify(ligne[iL]), attendu_lieu: JSON.stringify(attendu(b.lieu)), lieu_ok: !!ligne && ligne[iL] === attendu(b.lieu), csv_detail: ligne && JSON.stringify(ligne[iD]), attendu_detail: JSON.stringify(attendu(b.detail)), detail_ok: !!ligne && ligne[iD] === attendu(b.detail), article_base: art && JSON.stringify(art.detail), article_csv: lArt ? JSON.stringify(lArt[jD]) : 'ligne non trouvée', article_ok: !!lArt && lArt[jD] === attendu(art.detail) });
  }
  R.ct83.octets_guillemets_brut = ea.buf.toString('utf8').split('\r\n').filter((l) => /cité/.test(l)).map((l) => JSON.stringify(l));
  R.ct83.premiers_caracteres_apostrophe_brut = ea.buf.toString('utf8').split('\r\n').filter((l) => /'=1\+1|=1\+1/.test(l)).map((l) => JSON.stringify(l));
  R.ct83.ventes_negatif_non_prefixe = F.ventes.recs.some((r) => r.includes('-1,00')) && !F.ventes.recs.some((r) => r.includes("'-1,00"));
  R.erreurs = o.erreurs; R.dialogues = o.dialogues; await o.fermer();
  R.restauration_jrf = X.restaurer('JRF-lot7-ct81-83.json'); R.fin = new Date().toISOString();
  console.log(X.r.ecrire('CT-81-82-83-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 9000));
})().catch((e) => { console.error(e); process.exit(1); });
