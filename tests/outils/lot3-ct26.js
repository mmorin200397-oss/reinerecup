'use strict';
const L = require('./lot3-lib.js'); const { r } = L;
const jour = (j) => new Date(Date.now() + j * 86400e3).toISOString().slice(0, 10);
const cfg = r.configDev();
const bruit = /\(\d+\)|^Toutes$|^Catégorie|^Sous|^Marque|^Trier|^Plus ancien|^Par cat|^Rechercher|Acheté le|Éveil|Livres|Puzzles/;
(async () => {
  const R = { ct: 'CT-26, CT-25 L6, requêtes forgées', jrf0: L.restaurerJRF() };
  const prof = (await L.S(cfg, '/rest/v1/profils?select=*')).data; const nom = (id) => (prof.find((x) => x.id === id) || {}).prenom || id;
  const P4b = /Lucky/, P4d = /Hochets/, P5b = /BD · Dupuis[\s\S]*15\/06\/2026/;
  // --- CT-25 L6 : double clic, 100 000,00
  { const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; await L.allerStock(p);
    try { const x = await L.vendre(p, cfg, P5b, { prix: '100000,00', double: true }); R.L6_double_clic = { ecritures: x.sortiesApres - x.sortiesAvant, banniere: x.nouveauxTextes.filter((l) => /Vendu|bénéfice/.test(l)), base: x.dernieres.map((s) => `${s.motif} ${s.date_sortie} ${s.prix_centimes}/${s.frais_centimes}`) }; } catch (e) { R.L6_double_clic = { erreurScript: e.message }; }
    R.L6_erreurs = o.erreurs; await o.fermer(); }
  R.jrf1 = L.restaurerJRF();
  // --- CT-26
  const A = await r.ouvrir({ compte: 'lys' }), A2 = await r.ouvrir({ compte: 'lys' }), B = await r.ouvrir({ compte: 'lea' });
  for (const o of [A, A2, B]) await L.allerStock(o.page);
  const tente = async (cle, o, motifArt, champs) => { const p = o.page; try { const b = p.locator('#btn-annuler'); if (await b.count() && await b.first().isVisible()) await b.first().click(); await p.waitForTimeout(200);
    const x = await L.vendre(p, cfg, motifArt, champs); R[cle] = { ecritures: x.sortiesApres - x.sortiesAvant, messages: x.nouveauxTextes.filter((l) => !bruit.test(l) && !/articles? en stock/.test(l)).slice(0, 4), base: x.dernieres.map((s) => `${s.motif} ${s.date_sortie} ${s.prix_centimes}/${s.frais_centimes} ${nom(s.encaisse_par)}`) }; } catch (e) { R[cle] = { erreurScript: e.message.slice(0, 160) }; } };
  await tente('T1_Lea_vend_P4b', B, P4b, { prix: '12' });
  await tente('T2_Lys_liste_perimee_vend_P4b', A, P4b, { prix: '10' });
  R.T2_apres_rafraichir = await (async () => { await A.page.locator('#btn-annuler').first().click().catch(() => {}); await A.page.locator('#btn-rafraichir').click(); await A.page.waitForTimeout(1800); const t = await L.txt(A.page); return { lucky_dans_stock: /Lucky/.test(t), compte: (t.match(/\d+ articles? en stock[^\n]*/) || [])[0] }; })();
  await tente('T3_Lys_sort_P4b_donne_liste_perimee', A2, P4b, { motif: 'Donné' });
  await tente('T4_Lys_sort_P4d_donne', A2, P4d, { motif: 'Donné' });
  await tente('T5_Lea_vend_P4d', B, P4d, { prix: '5' });
  await tente('T6_Lea_sort_P4d_perdu', B, P4d, { motif: 'Perdu' });
  // T7 : annuler la vente de P4b par l'écran (fiche de l'article), puis la refaire
  try { const p = B.page; p.on('dialog', (d) => d.accept()); await p.locator('#btn-annuler').first().click().catch(() => {}); await p.getByRole('button', { name: /^Achats$/ }).click(); await p.waitForTimeout(1000);
    await p.getByText('20/03/2026').first().click(); await p.waitForTimeout(800); await p.locator('button', { hasText: /Lucky/ }).first().click(); await p.waitForTimeout(800);
    await p.getByRole('button', { name: /Annuler la vente/ }).click(); await p.waitForTimeout(1200);
    R.T7_apres_annulation = { texte: L.lignes(await L.txt(p)).filter((l) => !bruit.test(l)).slice(9, 22), sorties_P4b: (await L.sorties(cfg)).length };
    await L.allerStock(p); R.T7_stock_apres_annulation = { lucky_dans_stock: /Lucky/.test(await L.txt(p)) };
    await tente('T7_refaire_la_vente', B, P4b, { prix: '12' }); } catch (e) { R.T7 = { erreurScript: e.message.slice(0, 200) }; }
  const arts = await L.articles(cfg); const idDe = (re) => arts.find((a) => re(a)).id;
  const p4b = idDe((a) => /Lucky/.test(a.detail || '')), p4d = idDe((a) => a.date_achat === '2026-03-20' && a.sous_categorie_nom === 'Hochets'), p5b = idDe((a) => a.date_achat === '2026-06-15' && a.sous_categorie_nom === 'BD');
  const lys = await r.connecter(cfg, cfg.comptes.lys); let intrus = null; try { intrus = await r.connecter(cfg, cfg.comptes.intrus); } catch (e) { R.intrus = e.message.slice(0, 100); }
  const S0 = await L.sorties(cfg);
  const api = async (cle, qui, p, chemin = '/rest/v1/rpc/enregistrer_sortie', methode = 'POST', corps) => { const x = await r.appel(cfg, chemin, { qui, methode, corps: (methode === 'GET' || methode === 'DELETE') ? undefined : corps === undefined ? { p: { id: L.crypto.randomUUID(), article_id: p5b, motif: 'vendu', date_sortie: jour(0), prix_centimes: 500, frais_centimes: 0, encaisse_par: lys.id, ...p } } : corps }); R.forge = R.forge || {}; R.forge[cle] = { status: x.status, msg: x.status < 300 ? (Array.isArray(x.data) ? `${x.data.length} ligne(s)` : 'accepté') : (x.data && (x.data.message || x.data.hint)) || x.data }; };
  R.T8_deuxieme_vente_P4b_API = null; await api('T8_deuxieme_vente_P4b', lys.jeton, { article_id: p4b });
  await api('F1_article_inexistant', lys.jeton, { article_id: L.crypto.randomUUID() });
  await api('F2_encaisse_par_inconnu', lys.jeton, { encaisse_par: L.crypto.randomUUID() });
  if (intrus) { await api('F3_encaisse_par_intrus', lys.jeton, { encaisse_par: intrus.id }); await api('F4_intrus_vend', intrus.jeton, { encaisse_par: intrus.id }); await api('F15_intrus_annule_vente_P4b', intrus.jeton, undefined, '/rest/v1/rpc/annuler_sortie', 'POST', { p_id: S0.find((s) => s.article_id === p4b).id }); await api('F16a_intrus_lit_sorties', intrus.jeton, undefined, '/rest/v1/sorties?select=*', 'GET', undefined); }
  await api('F5_sans_jeton', 'anonyme', {}); await api('F16b_anonyme_lit_sorties', 'anonyme', undefined, '/rest/v1/sorties?select=*', 'GET');
  await api('F6_insert_direct_table', lys.jeton, undefined, '/rest/v1/sorties', 'POST', { id: L.crypto.randomUUID(), article_id: p5b, motif: 'vendu', date_sortie: jour(0), prix_centimes: 500, frais_centimes: 0, encaisse_par: lys.id, cree_par: lys.id });
  await api('F13_patch_direct_table', lys.jeton, undefined, `/rest/v1/sorties?article_id=eq.${p4b}`, 'PATCH', { prix_centimes: 1 });
  await api('F14_delete_direct_table', lys.jeton, undefined, `/rest/v1/sorties?article_id=eq.${p4b}`, 'DELETE');
  await api('F7_motif_xyz', lys.jeton, { motif: 'xyz' }); await api('F8_prix_negatif', lys.jeton, { prix_centimes: -1 }); await api('F9_prix_10000001', lys.jeton, { prix_centimes: 10000001 });
  await api('F10_frais_negatif', lys.jeton, { frais_centimes: -1 }); await api('F11_date_J+2', lys.jeton, { date_sortie: jour(2) }); await api('F12_date_avant_achat', lys.jeton, { date_sortie: '2026-06-14' });
  await api('F17_vente_sans_prix', lys.jeton, { prix_centimes: null }); await api('F18_texte_dans_prix', lys.jeton, { prix_centimes: '<script>' });
  await api('F19_id_deja_utilise_rejeu', lys.jeton, { id: S0.find((s) => s.article_id === p4b).id, article_id: p4d });
  const S1 = await L.sorties(cfg);
  R.fin = { sorties_avant_forge: S0.length, sorties_apres_forge: S1.length, ventes_P4b: S1.filter((s) => s.article_id === p4b).map((s) => `${s.motif} ${s.prix_centimes}`), sorties_P4d: S1.filter((s) => s.article_id === p4d).map((s) => s.motif), P4b_inchangee: S1.find((s) => s.article_id === p4b).prix_centimes };
  R.erreurs = { A: A.erreurs.slice(0, 6), A2: A2.erreurs.slice(0, 6), B: B.erreurs.slice(0, 6) };
  for (const o of [A, A2, B]) await o.fermer();
  R.jrfFinal = L.restaurerJRF();
  console.log(r.ecrire('CT-26-resultats.json', R)); console.log(JSON.stringify(R).slice(0, 8000));
})();
