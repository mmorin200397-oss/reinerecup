// CT-87 (sauvegarde datée du dev) et CT-88 (restauration prouvée). Départ : JR-F restauré.
'use strict';
const X = require('./lot7-lib2.js');
const R = { debut: new Date().toISOString() };
const ess = async (nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 400) }; } };
const rel = (f) => 'sauvegardes/' + f;
const sansMail = (txt) => !/[\w.+-]+@[\w-]+\.[\w.]+/.test(txt);
(async () => {
  R.depart = X.restaurer('JRF-lot7-ct87-depart.json');
  const T = await X.jetons();
  // ---- CT-87
  const avant = await X.signature(); const liste0 = X.lister();
  const l1 = X.outil('outils/sauvegarde.js'); R.CT87_L1 = l1;
  const nouveaux = X.lister().filter((f) => !liste0.includes(f)); R.CT87_nouveaux_fichiers = nouveaux;
  const S1nom = nouveaux.find((f) => /^dev-\d{4}-\d{2}-\d{2}-\d{6}\.json$/.test(f)); R.S1 = S1nom;
  const S1 = JSON.parse(X.fs.readFileSync(X.path.join(X.r.RACINE, 'sauvegardes', S1nom), 'utf8'));
  R.CT87_L2 = { en_tete: { format: S1.format, instance: S1.instance, date: S1.date, cles: Object.keys(S1) }, tables: Object.fromEntries(Object.entries(S1.tables).map(([t, l]) => [t, l.length])), nom_a_date_et_heure: /^dev-\d{4}-\d{2}-\d{2}-\d{6}\.json$/.test(S1nom) };
  R.CT87_L4 = { avant: X.resume(avant), apres: X.resume(await X.signature()) }; R.CT87_L4.identiques = JSON.stringify(R.CT87_L4.avant) === JSON.stringify(R.CT87_L4.apres);
  const gi = require('node:child_process').spawnSync('git', ['check-ignore', '-v', rel(S1nom)], { cwd: X.r.RACINE, encoding: 'utf8' }); R.CT87_L5 = { code: gi.status, sortie: gi.stdout.trim() };
  const gs = require('node:child_process').spawnSync('git', ['status', '--short', '--', 'sauvegardes'], { cwd: X.r.RACINE, encoding: 'utf8' }); R.CT87_git_status_sauvegardes = gs.stdout.trim() || '(rien : exclu)';
  // ---- CT-88 : base modifiée : achat P1 supprimé, un règlement ajouté
  const P1 = (await X.S(X.cfg, '/rest/v1/achats?select=id&date_achat=eq.2025-11-10')).data[0].id;
  const arts = (await X.S(X.cfg, `/rest/v1/articles?select=id&achat_id=eq.${P1}`)).data.map((a) => a.id);
  const d1 = await X.S(X.cfg, `/rest/v1/sorties?article_id=in.(${arts.join(',')})`, { methode: 'DELETE' }); const d2 = await X.S(X.cfg, `/rest/v1/articles?achat_id=eq.${P1}`, { methode: 'DELETE' }); const d3 = await X.S(X.cfg, `/rest/v1/achats?id=eq.${P1}`, { methode: 'DELETE' });
  const g = await X.RPC('enregistrer_reglement', { p: { id: X.crypto.randomUUID(), de: T.lea.id, a: T.lys.id, montant_centimes: 100 } }, T.lea.jeton);
  R.CT88_modif = { suppr_sorties: d1.status, suppr_articles: d2.status, suppr_achat: d3.status, reglement: g.status };
  const modifiee = await X.signature(); R.CT88_base_modifiee = X.resume(modifiee); R.CT88_modifiee_differe_de_S1 = JSON.stringify(X.resume(modifiee)) !== JSON.stringify(R.CT87_L4.avant);
  const sqlS1 = rel(S1nom.replace(/\.json$/, '.sql')); const existeSql = () => X.fs.existsSync(X.path.join(X.r.RACINE, sqlS1));
  R.CT88_sql_avant_L1 = existeSql();
  R.CT88_L1_litteral = X.outil('outils/restauration.js', [rel(S1nom)]); R.CT88_L1_litteral.sql_ecrit_apres = existeSql();
  if (existeSql()) X.fs.unlinkSync(X.path.join(X.r.RACINE, sqlS1));
  R.CT88_L1_avec_appliquer_dev = X.outil('outils/restauration.js', [rel(S1nom), '--appliquer-dev']); R.CT88_L1_avec_appliquer_dev.base_inchangee = JSON.stringify(X.resume(await X.signature())) === JSON.stringify(R.CT88_base_modifiee);
  if (existeSql()) X.fs.unlinkSync(X.path.join(X.r.RACINE, sqlS1));
  // L2 : SQL seul
  R.CT88_L2 = X.outil('outils/restauration.js', [rel(S1nom), '--ecraser-recent']);
  const sql = existeSql() ? X.fs.readFileSync(X.path.join(X.r.RACINE, sqlS1), 'utf8') : '';
  R.CT88_L2_sql = { ecrit: !!sql, octets: Buffer.byteLength(sql), nb_do: (sql.match(/^do \$/gm) || []).length, nb_begin_commit_hors_bloc: (sql.match(/^(begin|commit|rollback);/gim) || []).length, tables_supprimees: (sql.match(/delete from public\.(\w+)/g) || []).map((x) => x.replace('delete from public.', '')), tables_inserees: [...new Set((sql.match(/insert into public\.(\w+)/g) || []).map((x) => x.replace('insert into public.', '')))], commentaires: sql.split('\n').filter((l) => l.startsWith('--')), fin: sql.trim().split('\n').slice(-2) };
  R.CT88_base_apres_L2 = JSON.stringify(X.resume(await X.signature())) === JSON.stringify(R.CT88_base_modifiee);
  if (sql && Buffer.byteLength(sql) < 200000 && sansMail(sql)) R.CT88_L2_copie = X.r.ecrire('CT-88-L2-restauration.sql', sql); else R.CT88_L2_copie = 'non copiée (taille ou adresse de courriel)';
  // L3 : application sur le dev
  R.CT88_L3 = X.outil('outils/restauration.js', [rel(S1nom), '--ecraser-recent', '--appliquer-dev']);
  // L4 : S2
  const liste1 = X.lister(); const l4 = X.outil('outils/sauvegarde.js'); R.CT88_L4 = l4;
  const S2nom = X.lister().filter((f) => !liste1.includes(f)).find((f) => /^dev-.*\.json$/.test(f)); R.S2 = S2nom;
  const S2 = JSON.parse(X.fs.readFileSync(X.path.join(X.r.RACINE, 'sauvegardes', S2nom), 'utf8'));
  R.CT88_L5 = X.comparer(S1, S2); R.CT88_L5_total_lignes_differentes = Object.values(R.CT88_L5).reduce((n, v) => n + v.lignes_differentes + Math.abs(v.s1 - v.s2), 0);
  // bord : restauration lancée deux fois de suite (attendre une seconde pour que le nom de la sauvegarde « avant » soit libre)
  await new Promise((ok) => setTimeout(ok, 1500));
  R.bord_double_restauration = X.outil('outils/restauration.js', [rel(S1nom), '--ecraser-recent', '--appliquer-dev']); R.bord_double_restauration.base_identique_a_S1 = JSON.stringify(X.resume(await X.signature())) === JSON.stringify(R.CT87_L4.avant);
  // L6 : écrans
  await ess('CT88_L6', async () => {
    const o = await X.ouvrir('lys'); const p = o.page; const res = {};
    await X.aller(p, 'Stock'); res.stock = (await X.ecran(p)).slice(0, 3); res.preuve_stock = await X.r.preuve(p, 'CT-88-L6-stock');
    await X.allerComptes(p); res.comptes = X.phrase(await X.ecran(p)); res.preuve_comptes = await X.r.preuve(p, 'CT-88-L6-comptes');
    await X.aller(p, 'Bilan'); const bt = (await X.ecran(p)); res.bilan_mois_texte = bt.slice(0, 40); res.bilan_17_51 = bt.some((l) => /17,51/.test(l));
    res.boutons_bilan = await X.boutons(p); res.preuve_bilan = await X.r.preuve(p, 'CT-88-L6-bilan');
    res.erreurs = o.erreurs; await o.fermer();
    const oe = await X.ouvrir('lea'); res.lea_connectee = (await X.boutons(oe.page)).some((b) => /Se déconnecter/.test(b)); await oe.fermer();
    return res;
  });
  R.fin_verif_jrf = X.restaurer('JRF-lot7-ct88.json'); R.fin = new Date().toISOString();
  console.log(X.r.ecrire('CT-87-88-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 12000));
})().catch((e) => { console.error(e); process.exit(1); });
