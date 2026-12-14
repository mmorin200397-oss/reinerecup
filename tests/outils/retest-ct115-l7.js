'use strict';
// Re-test CT-115 L7 discriminant : sauvegarde, changement des emplacements, restauration, relecture.
const path = require('node:path'); const { spawnSync } = require('node:child_process');
const L = require('./lot12-lib2.js'); const { r, U, attendre, lot } = L;
const g = L.garde(280000);
const run = (script, args) => { const x = spawnSync(process.execPath, [path.join(r.RACINE, 'outils', script), ...args], { encoding: 'utf8', timeout: 90000 }); return { code: x.status, sortie: (x.stdout || '').split('\n').slice(0, 6).join(' | ').slice(0, 500), erreur: (x.stderr || '').slice(0, 300) }; };
const LIEU = 'LotEmplL7';
const empl = async () => ((await lot(LIEU)).articles.map((a) => a.emplacement));
(async () => {
  const R = { depart: L.restaurer('JRF-retest-ct115-depart.json') };
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur;
  const clic = async (motif, n = 0) => { await p.locator('button', { hasText: motif }).nth(n).click(); await attendre(p, 800); };
  const fiche = async () => { await L.purge(p); await L.ouvrirParLieu(p, LIEU); };
  const editer = async (n, val) => { await fiche(); await clic(/Livres/, n); await clic(/Modifier l.article/); await U.form(p, 'emplacement', val); return L.soumettre(p); };
  // 1
  await L.purge(p); await L.nouvel(p);
  await L.remplir(p, { lieu: LIEU, prix: '6,00', payePar: 'Lys', lignes: [{ categorie: 'Livres', quantite: 3, emplacement: 'carton 3, garage' }] });
  R.L1 = (await L.soumettre(p)).nouveau.slice(0, 3);
  R.apres_L1 = await empl();
  await editer(0, 'étagère');
  R.apres_1 = await empl();
  // 2
  R.sauvegarde = L.sauvegarder();
  // 3
  R.editions3 = [];
  for (let k = 0; k < 8; k++) {
    const e = await empl(); const i = e.findIndex((v) => v !== 'zzz-modifié'); if (i < 0) break;
    // les boutons d'articles peuvent être réordonnés : on tente le bouton d'indice i, puis on relit
    const s = await editer(i, 'zzz-modifié'); R.editions3.push({ essai: k, bouton: i, avant: e, apres: await empl() });
  }
  R.apres_3 = await empl();
  R.erreurs = o.erreurs; await o.fermer();
  // 4
  R.restauration = run('restauration.js', [path.join(r.RACINE, 'sauvegardes', R.sauvegarde.fichier), '--ecraser-recent', '--appliquer-dev']);
  // 5
  R.apres_5 = await empl();
  R.conforme = JSON.stringify([...R.apres_5].sort()) === JSON.stringify(['carton 3, garage', 'carton 3, garage', 'étagère']) && JSON.stringify(R.apres_5) === JSON.stringify(R.apres_1);
  R.differe_de_apres_3 = JSON.stringify(R.apres_5) !== JSON.stringify(R.apres_3);
  L.sortie('CT-115-L7-retest', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
