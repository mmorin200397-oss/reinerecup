'use strict';
// Lot 13a : CT-90 (rechargement et retour arrière) et CT-92 (déconnexion dans un autre onglet). Départ JR-F. Boîte noire.
const K = require('./lot12-lib.js');
const { r, S, cfg, ecran, attendre, aller, garde, etape, nouvel, remplir, achatsBase, restaurer } = K;
garde(240000);
const R = {};
const ecranTexte = async (p) => (await ecran(p)).map((l) => l.replace(/[  ]/g, ' ').trim());
const connecte = async (p) => ({ deconnexion: await p.getByRole('button', { name: /se déconnecter/i }).count(), formConnexion: await p.getByLabel(/mot de passe/i).count() });
const sousEcrans = {
  Stock: async (p) => aller(p, 'Stock'), Achats: async (p) => aller(p, 'Achats'), Listes: async (p) => aller(p, 'Listes'), Comptes: async (p) => aller(p, 'Comptes'),
  'Bilan Mois': async (p) => { await aller(p, 'Bilan'); await p.getByRole('button', { name: /^Mois$/ }).first().click(); await attendre(p, 900); },
  'Bilan Statistiques': async (p) => { await aller(p, 'Bilan'); await p.getByRole('button', { name: /^Statistiques$/ }).first().click(); await attendre(p, 1200); },
  'Bilan Exporter': async (p) => { await aller(p, 'Bilan'); await p.getByRole('button', { name: 'Exporter', exact: true }).click(); await attendre(p, 900); },
};
(async () => {
  R.depart = await restaurer('JRF-lot13a-ct90-depart.json');
  // ---------- CT-90
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur;
  R.ct90 = {};
  for (const [nom, aller_] of Object.entries(sousEcrans)) {
    const t = {}; R.ct90[nom] = t;
    await etape(t, 'run', async () => {
      await aller_(p); await attendre(p, 600);
      t.avant = await ecranTexte(p); t.urlAvant = p.url();
      await p.reload(); await attendre(p, 2500);
      t.apresF5 = await ecranTexte(p); t.urlF5 = p.url(); t.etatF5 = await connecte(p);
      t.memeApresF5 = JSON.stringify(t.avant) === JSON.stringify(t.apresF5);
      // état après F5 : si l'appli revient à Stock par défaut, on le note
      await aller_(p); await attendre(p, 600); t.reRouvert = await ecranTexte(p);
      t.memeApresRetour = JSON.stringify(t.avant) === JSON.stringify(t.reRouvert);
      await p.goBack().catch(() => {}); await attendre(p, 1500); t.apresRetourNav = await ecranTexte(p); t.urlRetour = p.url(); t.etatRetour = await connecte(p);
      const p2 = await o.ctx.newPage(); await p2.goto('http://localhost:3225/'); await attendre(p2, 2500);
      t.nouvelOnglet = { etat: await connecte(p2), debut: (await ecranTexte(p2)).slice(0, 6) }; await p2.close();
      await p.goto('http://localhost:3225/'); await attendre(p, 2000);
    });
  }
  R.ct90.erreurs = o.erreurs.slice(); R.ct90.preuveBase = { achats: (await achatsBase()).length };
  await r.preuve(p, 'CT-90-fin');
  // ---------- CT-92
  R.ct92 = {}; const t = R.ct92;
  const A = p; const B = await o.ctx.newPage(); await B.goto('http://localhost:3225/'); await attendre(B, 2500);
  t.B_connecte = await connecte(B);
  const avant = (await achatsBase()).length; t.achatsAvant = avant;
  await etape(t, 'A_saisie', async () => { await nouvel(A); await remplir(A, { date: '2026-12-14', lieu: 'Lieu CT92 reconnexion', prix: '12,00', lignes: [{ categorie: 'Livres', prix: '12,00', detail: 'article CT92' }] }); return { ok: true }; });
  t.A_avantDeconnexion = await ecranTexte(A);
  await etape(t, 'B_deconnexion', async () => { await B.getByRole('button', { name: /se déconnecter/i }).first().click(); await attendre(B, 1500); return { etat: await connecte(B), ecran: (await ecranTexte(B)).slice(0, 5) }; });
  await attendre(A, 1500);
  t.A_apresDeconnexionB = { etat: await connecte(A), ecran: (await ecranTexte(A)).slice(0, 25) };
  await etape(t, 'A_enregistrer', async () => {
    const bt = A.locator('form button[type=submit]'); const present = await bt.count();
    if (present) { await bt.click(); await attendre(A, 2500); }
    return { boutonPresent: present };
  });
  t.A_apresEnregistrer = { etat: await connecte(A), ecran: (await ecranTexte(A)).slice(0, 30) };
  t.A_champs = await A.evaluate(() => [...document.querySelectorAll('form input, form textarea, form select')].map((e) => e.name + '=' + e.value).slice(0, 12));
  t.achatsApresEnregistrer = (await achatsBase()).length;
  await r.preuve(A, 'CT-92-A-apres-enregistrer');
  t.erreurs = o.erreurs.slice(-12);
  await o.fermer();
  R.fin = await restaurer('JRF-lot13a-ct92.json');
  K.sortie('CT-90-92', R);
})().catch((e) => { console.log('ERREUR', e.message); process.exit(1); });
