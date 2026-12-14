'use strict';
// Lot 13b : CT-100 (une vente en 5 touchers au plus). JR-F, Lys, Chromium 390 x 844 (écran tactile : les touchers sont des tap()).
// Écrit 3 ventes dans le dev, puis restaure JR-F et vérifie (JRF-lot13b-CT100.json).
const L = require('./lot6-lib.js'); const { r, S, cfg, restaurer } = L;
const garde = setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, 200000);
const att = (p, ms = 700) => p.waitForTimeout(ms);
(async () => {
  const R = { cas: 'CT-100', etat_depart: 'JR-F', lignes: {} };
  const sorties = async () => (await S(cfg, '/rest/v1/sorties?select=*&order=cree_le&limit=1000')).data;
  const avant = await sorties(); R.nb_sorties_avant = avant.length;
  const profils = (await S(cfg, '/rest/v1/profils?select=*')).data; R.profils = profils.map((x) => ({ id: String(x.id).slice(0, 8), prenom: x.prenom || x.nom }));
  const o = await r.ouvrir({}); const p = o.page; R.navigateur = o.navigateur; await att(p, 1500);
  const ligne = async (nom, idx, { frais, encaisseuse }) => {
    const T = { touchers: [], detail: [] }; const t = (nomT) => { T.touchers.push(nomT); };
    await p.getByRole('button', { name: /^Stock$/ }).first().click(); await att(p, 1200);
    const boutons = p.locator('button:not([id])').filter({ hasText: /Acheté/ });
    const n = await boutons.count(); T.articles_en_stock_visibles = n;
    await boutons.nth(idx).click(); await p.waitForSelector('form [name=prix]', { timeout: 6000 }); await att(p, 500); // choix de l'article : non compté
    T.motif_preselectionne = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^(Vendu|Donné|Perdu|Gardé)$/.test(b.innerText.trim())).map((b) => b.innerText.trim() + (b.getAttribute('aria-pressed') === 'true' || /actif|active|selected|choisi/.test(b.className) ? ' (choisi)' : '')));
    T.encaisse_par_defaut = await p.evaluate(() => { const s = document.querySelector('form [name=encaisse_par]'); return s ? s.options[s.selectedIndex].text : null; });
    await p.locator('form [name=prix]').tap(); t('champ prix'); await p.locator('form [name=prix]').fill('12,50'); t('saisie du prix');
    if (frais) { await p.locator('form [name=frais]').tap(); t('champ frais'); await p.locator('form [name=frais]').fill(frais); t('saisie des frais'); }
    if (encaisseuse) { await p.locator('form [name=encaisse_par]').tap(); t('ouvrir la liste de l\'encaisseuse'); await p.locator('form [name=encaisse_par]').selectOption({ label: encaisseuse }); t('choisir ' + encaisseuse); }
    const ids0 = new Set((await sorties()).map((s) => s.id));
    await p.locator('form button[type=submit]').tap(); t('Enregistrer'); await att(p, 1800);
    const nouvelles = (await sorties()).filter((s) => !ids0.has(s.id)); T.nb_touchers = T.touchers.length; T.nouvelles_sorties = nouvelles.map((s) => ({ motif: s.motif, prix_centimes: s.prix_centimes, frais_centimes: s.frais_centimes, encaisse_par: String(s.encaisse_par).slice(0, 8), date_sortie: s.date_sortie }));
    T.ecran_apres = (await p.evaluate(() => document.body.innerText)).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 14);
    R.lignes[nom] = T;
  };
  try {
    await ligne('L1 prix seul', 0, {});
    await ligne('L2 prix et frais', 0, { frais: '1,20' });
    await ligne('L3 prix, frais, encaisseuse changée', 0, { frais: '0,80', encaisseuse: 'Léa' });
  } catch (e) { R.exception = String(e.message).split('\n').slice(0, 4).join(' / '); }
  R.nb_sorties_apres = (await sorties()).length; R.erreurs_console = o.erreurs.slice(0, 10); await o.fermer();
  R.restauration_JRF = restaurer('JRF-lot13b-CT100.json'); // 1re ligne de la sortie de monter-jrf --verifier
  console.log(r.ecrire('CT-100-resultats.json', R)); console.log(JSON.stringify({ L: Object.fromEntries(Object.entries(R.lignes).map(([k, v]) => [k, { n: v.nb_touchers, ts: v.touchers, motif: v.motif_preselectionne, par_defaut: v.encaisse_par_defaut, sorties: v.nouvelles_sorties }])), ex: R.exception, restauration: R.restauration_JRF, console: R.erreurs_console }).slice(0, 3500));
  clearTimeout(garde);
})().catch((e) => { console.log('ERR', e.stack.slice(0, 500)); process.exit(1); });
