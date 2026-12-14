// CT-89 : restauration refusée pour des fichiers abîmés ou mal placés. Copies fabriquées dans sauvegardes/lot7-*.json à partir de S1.
'use strict';
const X = require('./lot7-lib2.js');
const R = { debut: new Date().toISOString(), lignes: {} };
(async () => {
  R.depart = X.restaurer('JRF-lot7-ct89-depart.json');
  const S1nom = 'dev-2026-12-14-190121.json'; const brut = X.fs.readFileSync(X.path.join(X.r.RACINE, 'sauvegardes', S1nom), 'utf8'); const S1 = JSON.parse(brut);
  const copie = (nom, texte) => X.fs.writeFileSync(X.path.join(X.r.RACINE, 'sauvegardes', nom + '.json'), texte);
  const coupe = brut.slice(0, Math.floor(brut.length / 2));
  const sansSorties = JSON.parse(brut); delete sansSorties.tables.sorties;
  const dupliquee = brut.replace(/\}\}$/, ',"achats":[]}}');
  const dupId = JSON.parse(brut); dupId.tables.achats.push(JSON.parse(JSON.stringify(dupId.tables.achats[0])));
  const reel = JSON.parse(brut); reel.instance = 'reel';
  const zoe = JSON.parse(brut); for (const p of zoe.tables.profils) if (p.prenom === 'Léa') p.prenom = 'Zoé';
  const cas = {
    'L1_json_coupe': coupe, 'L2_sans_table_ventes': JSON.stringify(sansSorties), 'L3a_cle_json_en_double': dupliquee, 'L3b_ligne_achat_en_double': JSON.stringify(dupId),
    'L4_instance_reel': JSON.stringify(reel), 'L5_prenom_Zoe': JSON.stringify(zoe), 'bord_fichier_vide': '', 'bord_objet_vide': '{}', 'bord_texte_quelconque': 'ceci n\'est pas une sauvegarde'
  };
  R.verifs_fabrication = { coupe_json_invalide: (() => { try { JSON.parse(coupe); return false; } catch { return true; } })(), dupliquee_a_deux_cles_achats: (dupliquee.match(/"achats":/g) || []).length, nb_achats_S1: S1.tables.achats.length, nb_achats_dupId: dupId.tables.achats.length, instance_reel: reel.instance, profils_zoe: zoe.tables.profils.map((p) => p.prenom) };
  const ref = JSON.stringify(X.resume(await X.signature())); R.base_reference = X.resume(await X.signature());
  for (const [nom, texte] of Object.entries(cas)) {
    const f = 'lot7-' + nom; copie(f, texte);
    const sql = X.path.join(X.r.RACINE, 'sauvegardes', f + '.sql'); if (X.fs.existsSync(sql)) X.fs.unlinkSync(sql);
    const avant = X.resume(await X.signature()); const l0 = X.lister();
    await new Promise((ok) => setTimeout(ok, 1100));
    const r = X.outil('outils/restauration.js', ['sauvegardes/' + f + '.json', '--ecraser-recent', '--appliquer-dev']);
    const apres = X.resume(await X.signature());
    const nouveaux = X.lister().filter((x) => !l0.includes(x));
    R.lignes[nom] = { code: r.code, sortie: r.sortie, erreur: r.erreur, sql_ecrit: X.fs.existsSync(sql), taille_sql: X.fs.existsSync(sql) ? X.fs.statSync(sql).size : 0, nouveaux_fichiers: nouveaux, base_avant: avant, base_apres_identique: JSON.stringify(avant) === JSON.stringify(apres), base_apres_egale_reference: JSON.stringify(apres) === ref };
    if (!R.lignes[nom].base_apres_egale_reference) R.lignes[nom].base_apres = apres;
    if (X.fs.existsSync(sql) && X.fs.statSync(sql).size < 200000) { const t = X.fs.readFileSync(sql, 'utf8'); if (!/[\w.+-]+@[\w-]+\.[\w.]+/.test(t)) R.lignes[nom].copie_sql = X.r.ecrire(`CT-89-${nom}.sql`, t); }
    // si la base a bougé malgré tout : retour à JR-F avant la ligne suivante
    if (!R.lignes[nom].base_apres_egale_reference) { R.lignes[nom].retour_jrf = X.restaurer(`JRF-lot7-ct89-apres-${nom}.json`); }
  }
  // sans l'option d'application : le fichier SQL est-il écrit pour des fichiers abîmés ?
  R.sans_option = {};
  for (const nom of ['L1_json_coupe', 'L2_sans_table_ventes', 'L4_instance_reel', 'bord_fichier_vide']) {
    const sql = X.path.join(X.r.RACINE, 'sauvegardes', 'lot7-' + nom + '.sql'); if (X.fs.existsSync(sql)) X.fs.unlinkSync(sql);
    const r = X.outil('outils/restauration.js', ['sauvegardes/lot7-' + nom + '.json']); R.sans_option[nom] = { code: r.code, sortie: r.sortie, erreur: r.erreur, sql_ecrit: X.fs.existsSync(sql) };
  }
  R.fin_verif_jrf = X.restaurer('JRF-lot7-ct89.json');
  const o = await X.ouvrir('lea'); await o.page.waitForFunction(() => /en stock/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {}); R.lea_apres = (await X.ecran(o.page)).slice(0, 2); await o.fermer();
  R.fin = new Date().toISOString();
  console.log(X.r.ecrire('CT-89-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 9500));
})().catch((e) => { console.error(e); process.exit(1); });
