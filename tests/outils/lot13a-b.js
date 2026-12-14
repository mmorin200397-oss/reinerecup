'use strict';
// Lot 13a : CT-92 (reconnexion et enregistrement unique, départ JR-F) puis CT-91 (accents, départ B0). Boîte noire.
const K = require('./lot13a-lib.js');
const { r, cfg, S, ecran, attendre, aller, garde, etape, nouvel, remplir, achatsBase, restaurer, exporter, nbLignesCsv } = K;
garde(420000);
const R = {}; const tx = async (p) => (await ecran(p)).map((l) => l.replace(/[  ]/g, ' ').trim());
const connecte = async (p) => ({ deconnexion: await p.getByRole('button', { name: /se déconnecter/i }).count(), formConnexion: await p.getByLabel(/mot de passe/i).count() });
(async () => {
  R.departJRF = await restaurer('JRF-lot13a-ct92-depart.json');
  // ---------- CT-92 suite
  { const t = R.ct92 = {}; const o = await r.ouvrir({ compte: 'lys' }); const A = o.page; const B = await o.ctx.newPage(); await B.goto('http://localhost:3225/'); await attendre(B, 2500);
    t.achatsAvant = (await achatsBase()).length;
    await nouvel(A); await remplir(A, { date: '2026-12-14', lieu: 'Lieu CT92 reconnexion', prix: '12,00', lignes: [{ categorie: 'Livres', prix: '12,00', detail: 'article CT92' }] });
    await B.getByRole('button', { name: /se déconnecter/i }).first().click(); await attendre(B, 1500); t.B_apresDeconnexion = await connecte(B);
    await A.locator('form button[type=submit]').click(); await attendre(A, 2500);
    t.A_apresEnregistrer = (await tx(A)).slice(-4); t.achats_apres_echec = (await achatsBase()).length;
    await r.seConnecter(B, 'lys'); await attendre(B, 1500); t.B_reconnecte = await connecte(B);
    await etape(t, 'A_reessayer', async () => { const b = A.getByRole('button', { name: /Réessayer/ }); const n = await b.count(); if (n) { await b.first().click(); await attendre(A, 3000); } return { boutonReessayer: n, ecran: (await tx(A)).slice(0, 6), enFormulaire: await A.locator('form').count() }; });
    t.achats_apres_reessayer = (await achatsBase()).length;
    if (t.achats_apres_reessayer === t.achatsAvant) {
      await etape(t, 'A_rechargement', async () => { await A.reload(); await attendre(A, 2500); return { etat: await connecte(A), ecran: (await tx(A)).slice(0, 8), champs: await A.evaluate(() => [...document.querySelectorAll('form input, form textarea')].map((e) => e.name + '=' + e.value).slice(0, 6)) }; });
      await etape(t, 'A_enregistrer2', async () => { const b = A.locator('form button[type=submit]'); const n = await b.count(); if (n) { await b.click(); await attendre(A, 3000); } return { n, ecran: (await tx(A)).slice(0, 6) }; });
      t.achats_apres_enregistrer2 = (await achatsBase()).length;
    }
    t.achatsFin = (await achatsBase()).filter((a) => /CT92/.test(a.lieu || '')).length; t.erreurs = o.erreurs.slice(-10);
    await r.preuve(A, 'CT-92-A-fin'); await o.fermer(); }
  R.finJRF = await restaurer('JRF-lot13a-ct92-fin.json');
  // ---------- CT-91 sur B0
  { const t = R.ct91 = {}; t.departB0 = await restaurer('JRF-lot13a-ct91-depart-b0.json', 'S-B0');
    const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; const LIEU = 'Café de l’École œuvre ç ñ ß', DET = '😀 "test" ; ça';
    await nouvel(p); await remplir(p, { date: '2026-12-14', lieu: LIEU, prix: '5,00', detail: DET, lignes: [{ categorie: 'Éveil bébé', prix: '5,00', detail: 'hochet CT91' }] });
    await p.locator('form button[type=submit]').click(); await attendre(p, 2500); t.apresSaisie = (await tx(p)).slice(0, 8);
    const a = (await achatsBase()); t.base = a.map((x) => ({ lieu: x.lieu, detail: x.detail })); t.lieuIdentique = a[0] && a[0].lieu === LIEU && a[0].detail === DET;
    await aller(p, 'Stock'); const champ = p.getByLabel(/Rechercher/i).first();
    for (const q of ['ecole', 'eveil', 'Éveil', 'ÉCOLE', 'oeuvre']) { await champ.fill(q); await attendre(p, 700); t['recherche_' + q] = { cartes: await p.locator('.stock-article').count(), resume: (await tx(p))[0] }; }
    await champ.fill('');
    await etape(t, 'export', async () => { const e = await exporter(p, 'Achats'); r.ecrire('CT-91-export-achats.csv', e.texte); return { nomFichier: e.nomFichier, octets: e.octets, lignes: nbLignesCsv(e.texte), contientLieu: e.texte.includes(LIEU), contientEmoji: e.texte.includes('😀'), guillemetsDoubles: e.texte.includes('""test""'), contientDetail: e.texte.includes('😀 ""test"" ; ça'), debut: e.texte.slice(0, 400) }; });
    await etape(t, 'etape4', async () => { await nouvel(p); const l = p.locator('form [name=lieu]').first(); await l.fill('cafe de l\'ecole OEUVRE'); await attendre(p, 400);
      const sugg = await p.evaluate(() => [...document.querySelectorAll('datalist option, [role=listbox] *, .suggestions *')].map((e) => e.value || e.textContent).slice(0, 8));
      const val = await l.inputValue(); await remplir(p, { date: '2026-12-14', prix: '2,00', lignes: [{ categorie: 'Livres', prix: '2,00', detail: 'livre CT91b' }] });
      await p.locator('form button[type=submit]').click(); await attendre(p, 2500); const ap = await tx(p);
      const lieux = await S(cfg, '/rest/v1/lieux?select=*&limit=50'); return { suggestions: sugg, valeurSaisie: val, ecranApres: ap.slice(0, 12), lieuxStatus: lieux.status, lieux: lieux.data, achats: (await achatsBase()).map((x) => x.lieu) }; });
    await r.preuve(p, 'CT-91-fin'); t.erreurs = o.erreurs.slice(-10); await o.fermer(); }
  R.fin = await restaurer('JRF-lot13a-ct91-fin-jrf.json');
  K.sortie('CT-92b-91', R); process.exit(0);
})().catch((e) => { console.log('ERREUR', e.message); process.exit(1); });
