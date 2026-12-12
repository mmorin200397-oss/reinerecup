'use strict';
const L = require('./lot3-lib.js'); const { r } = L;
(async () => {
  const cfg = r.configDev(); const R = { ct: 'CT-24', jrf_ok: L.restaurerJRF() };
  const prof = (await L.S(cfg, '/rest/v1/profils?select=*')).data; const nom = (id) => (prof.find((x) => x.id === id) || {}).prenom || id;
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur;
  await L.allerStock(p);
  const lignes = [
    ['L1 P5b prix 20,00 frais 3,50 par Léa', /BD · Dupuis[\s\S]*15\/06\/2026/, { prix: '20,00', frais: '3,50', par: 'Léa' }],
    ['L2 P4d prix 5,00 frais 8,00', /Hochets/, { prix: '5,00', frais: '8,00' }],
    ['L3 P5c prix 0,00 frais vide', /Cadre · Djeco/, { prix: '0,00' }],
    ['L4 P5a prix 10,00 frais vide', /petit ours brun/, { prix: '10,00' }],
  ];
  R.lignes = {};
  for (const [nomL, motif, champs] of lignes) {
    const x = await L.vendre(p, cfg, motif, champs);
    R.lignes[nomL] = { banniere: x.nouveauxTextes.filter((l) => /^Vendu .*bénéfice|erreur|refus|Impossible/i.test(l)), messages: x.nouveauxTextes.filter((l) => !/\(\d+\)|^Toutes$|^Catégorie|^Sous|^Marque|^Trier|^Plus ancien|^Par cat|^Rechercher/.test(l)).slice(0, 6),
      base: x.dernieres.map((s) => ({ motif: s.motif, date: s.date_sortie, prix: s.prix_centimes, frais: s.frais_centimes, encaisse: nom(s.encaisse_par) })), sortiesAvantApres: [x.sortiesAvant, x.sortiesApres] };
  }
  R.preuveApresL4 = await r.preuve(p, 'CT-24-apres-L4');
  // L4 suite : ouvrir l'achat P5 (lecture) pour y ajouter un article
  await p.getByRole('button', { name: /^Achats$/ }).click(); await p.waitForTimeout(1200);
  await p.locator('button, a, li, div', { hasText: /^15\/06\/2026/ }).last().click().catch(async () => { await p.getByText('15/06/2026').first().click(); });
  await p.waitForTimeout(1200);
  R.ecran_achat_P5 = L.lignes(await L.txt(p)).slice(9, 50);
  R.boutons_achat_P5 = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => (b.id || '') + ':' + b.innerText.trim().slice(0, 40)));
  R.preuveAchatP5 = await r.preuve(p, 'CT-24-achat-P5');
  R.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('CT-24-resultats-L1-L4.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 6500));
})();
