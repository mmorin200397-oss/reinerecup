'use strict';
// CT-118 : personne d'autre ne voit les photos (US-15.4, EG-8). Départ JR-F ; la photo de Lys est posée par l'écran.
const X = require('./lot8b-lib.js');
const { r, attendre, aller, boutons, lignes, txt, cfg } = X;
const P = (n) => X.path.join(X.PH, n);
const court = (x) => ({ status: x.status, image: !!x.image, type: x.type || null, octets: x.octets, corps: x.corps !== undefined ? x.corps : (typeof x.data === 'string' ? x.data.slice(0, 120) : JSON.stringify(x.data).slice(0, 160)) });
async function lire(methode, url, { apikey, jeton, corps, type, entetes = {} } = {}) {
  const h = { ...entetes }; if (apikey) h.apikey = cfg.publique; if (jeton) h.Authorization = 'Bearer ' + jeton; if (type) h['Content-Type'] = type;
  const x = await fetch(cfg.url + '/storage/v1/' + url, { method: methode, headers: h, body: corps });
  const b = Buffer.from(await x.arrayBuffer()); const ct = x.headers.get('content-type') || '';
  return { status: x.status, type: ct, octets: b.length, image: ct.startsWith('image/') && b.length > 100 && b[0] === 0xff && b[1] === 0xd8, corps: ct.startsWith('image/') ? null : b.toString('utf8').slice(0, 140) };
}
(async () => {
  const R = {}; const step = async (n, f) => { try { await f(); } catch (e) { R[n + '_exception'] = String(e.message).slice(0, 300); } };
  R.nettoyage_stockage = await X.effacerFichiers(cfg, (await X.listerBucket(cfg)).map((f) => f.split('|')[0]));
  R.restauration = X.restaurerBase('S-JRF').split('\n').slice(-2)[0]; R.jrf = X.verifierJRF('JRF-lot8b-ct118.json');
  const T = await X.jetons(); const art = (await X.S(cfg, '/rest/v1/articles_etat?detail=eq.' + encodeURIComponent('Lucky Luke n° 3') + '&select=id')).data[0].id;
  const o = await X.ouvrir('lys'); const p = o.page;
  await aller(p, 'Achats'); await p.locator('button', { hasText: /20\/03\/2026/ }).first().click(); await attendre(p, 900); await p.locator('button', { hasText: /Lucky Luke/ }).first().click(); await attendre(p, 900);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#btn-photo').click()]); await fc.setFiles(P('p4000x3000.jpg')); await attendre(p, 2500); await o.fermer();
  const chemin = await X.photoDe(art); R.photo_posee = !!chemin; const G = chemin + '.jpg', V = chemin + '-v.jpg';
  const avant = await X.listerBucket(cfg); R.fichiers_avant = avant; const tout = async () => {
    const m = {};
    for (const [f, nom] of [[G, 'grande'], [V, 'vignette']]) {
      m[nom] = {
        public_sans_cle: court(await lire('GET', 'object/public/photos/' + f)),
        public_cle_anon: court(await lire('GET', 'object/public/photos/' + f, { apikey: true })),
        authenticated_sans_jeton: court(await lire('GET', 'object/authenticated/photos/' + f, { apikey: true })),
        authenticated_sans_rien: court(await lire('GET', 'object/authenticated/photos/' + f)),
        chemin_direct_anon: court(await lire('GET', 'object/photos/' + f, { apikey: true })),
        sign_anon: court(await lire('POST', 'object/sign/photos/' + f, { apikey: true, corps: JSON.stringify({ expiresIn: 60 }), type: 'application/json' })),
        authenticated_intrus: court(await lire('GET', 'object/authenticated/photos/' + f, { apikey: true, jeton: T.intrus.jeton })),
        chemin_direct_intrus: court(await lire('GET', 'object/photos/' + f, { apikey: true, jeton: T.intrus.jeton })),
        public_intrus: court(await lire('GET', 'object/public/photos/' + f, { apikey: true, jeton: T.intrus.jeton })),
        sign_intrus: court(await lire('POST', 'object/sign/photos/' + f, { apikey: true, jeton: T.intrus.jeton, corps: JSON.stringify({ expiresIn: 60 }), type: 'application/json' })),
      };
    }
    return m;
  };
  await step('L1_L2', async () => { R.L1_L2 = await tout(); });
  await step('L3', async () => {
    R.L3_lys = { grande: court(await lire('GET', 'object/authenticated/photos/' + G, { apikey: true, jeton: T.lys.jeton })), vignette: court(await lire('GET', 'object/authenticated/photos/' + V, { apikey: true, jeton: T.lys.jeton })) };
    const s = await lire('POST', 'object/sign/photos/' + G, { apikey: true, jeton: T.lys.jeton, corps: JSON.stringify({ expiresIn: 60 }), type: 'application/json' }); R.L3_signature_lys = { status: s.status, a_une_adresse: /signedURL/.test(s.corps || '') };
    R.L3_apres = await tout();
  });
  await step('L4', async () => {
    const o2 = await X.ouvrir('lea'); const q = o2.page;
    await aller(q, 'Achats'); await q.locator('button', { hasText: /20\/03\/2026/ }).first().click(); await attendre(q, 900); await q.locator('button', { hasText: /Lucky Luke/ }).first().click(); await attendre(q, 1500);
    const im = (s) => q.evaluate((sel) => [...document.querySelectorAll(sel)].map((i) => ({ w: i.naturalWidth, h: i.naturalHeight, ok: i.complete && i.naturalWidth > 0 })), s);
    R.L4 = { fiche: await im('img'), boutons: (await boutons(q)).filter((b) => /photo/i.test(b)), preuve_fiche: await r.preuve(q, 'CT-118-L4-lea-fiche') };
    await aller(q, 'Stock'); await attendre(q, 1800); R.L4.stock = await im('button img'); R.L4.preuve_stock = await r.preuve(q, 'CT-118-L4-lea-stock'); R.L4.erreurs = o2.erreurs; await o2.fermer();
  });
  await step('L5', async () => {
    const jpg = X.fs.readFileSync(P('p800x600.jpg')); const nouveau = art + '/' + X.crypto.randomUUID(); const M = {};
    const form = () => { const f = new FormData(); f.append('cacheControl', '3600'); f.append('', new Blob([jpg], { type: 'image/jpeg' })); return f; };
    for (const [qui, jeton] of [['anonyme', null], ['intrus', T.intrus.jeton]]) {
      M[qui] = {
        ajout_dossier_photos: court(await lire('POST', 'object/photos/' + nouveau + '.jpg', { apikey: true, jeton, corps: jpg, type: 'image/jpeg' })),
        ajout_form: court(await lire('POST', 'object/photos/' + nouveau + '-f.jpg', { apikey: true, jeton, corps: form() })),
        remplacer_put: court(await lire('PUT', 'object/photos/' + G, { apikey: true, jeton, corps: jpg, type: 'image/jpeg' })),
        remplacer_post_upsert: court(await lire('POST', 'object/photos/' + G, { apikey: true, jeton, corps: jpg, type: 'image/jpeg', entetes: { 'x-upsert': 'true' } })),
        supprimer_un: court(await lire('DELETE', 'object/photos/' + G, { apikey: true, jeton })),
        supprimer_lot: court(await lire('DELETE', 'object/photos', { apikey: true, jeton, corps: JSON.stringify({ prefixes: [G, V] }), type: 'application/json' })),
        lister: court(await lire('POST', 'object/list/photos', { apikey: true, jeton, corps: JSON.stringify({ prefix: art, limit: 100 }), type: 'application/json' })),
        lister_racine: court(await lire('POST', 'object/list/photos', { apikey: true, jeton, corps: JSON.stringify({ prefix: '', limit: 100 }), type: 'application/json' })),
        poser_photo_rpc: court(await X.RPC('poser_photo', { p_article: art, p_photo: nouveau }, jeton || undefined)),
        retirer_photo_rpc: court(await X.RPC('poser_photo', { p_article: art, p_photo: null }, jeton || undefined)),
        lire_colonne_photo: court(await X.appel(cfg, '/rest/v1/articles_etat?select=photo&limit=5', { qui: jeton || 'anonyme' })),
      };
    }
    R.L5 = M; R.fichiers_apres = await X.listerBucket(cfg); R.L5_intact = JSON.stringify(R.fichiers_apres) === JSON.stringify(avant); R.photo_apres = (await X.photoDe(art)) === chemin;
    R.L5_lys_mime_et_taille = { texte_en_jpeg: court(await lire('POST', 'object/photos/' + art + '/' + X.crypto.randomUUID() + '.jpg', { apikey: true, jeton: T.lys.jeton, corps: Buffer.from('pas une image'), type: 'text/plain' })), trop_gros_2Mo: court(await lire('POST', 'object/photos/' + art + '/' + X.crypto.randomUUID() + '.jpg', { apikey: true, jeton: T.lys.jeton, corps: Buffer.alloc(2 * 1024 * 1024, 7), type: 'image/jpeg' })) };
    const autre = (await X.S(cfg, '/rest/v1/articles_etat?detail=not.is.null&id=neq.' + art + '&select=id&limit=1')).data[0].id; const chAutre = autre + '/' + X.crypto.randomUUID();
    R.bord_chemin_autre_article = { lys_envoie_dans_dossier_autre_article: court(await lire('POST', 'object/photos/' + chAutre + '.jpg', { apikey: true, jeton: T.lys.jeton, corps: jpg, type: 'image/jpeg' })), poser_photo_chemin_autre_dossier: court(await X.RPC('poser_photo', { p_article: art, p_photo: chAutre }, T.lys.jeton)), poser_photo_chemin_hors_forme: court(await X.RPC('poser_photo', { p_article: art, p_photo: '../' + chAutre }, T.lys.jeton)), photo_apres: (await X.photoDe(art)) === chemin };
    R.nettoyage_fichiers_test_lys = await X.effacerFichiers(cfg, (await X.listerBucket(cfg)).map((f) => f.split('|')[0]).filter((f) => !f.startsWith(chemin)));
    R.fichiers_fin = await X.listerBucket(cfg);
  });
  r.ecrire('CT-118-resultats.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 2500));
})().catch((e) => { console.error(e); process.exit(1); });
