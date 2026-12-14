#!/usr/bin/env node
// Recette V1, campagne 1, lot 1 : bloc US-1 (CT-3, 4, 6, 7, 8, 9, 10, 11) et bords. Écrit les preuves dans tests/preuves-V1/campagne-1/.
// Usage : node tests/outils/lot1-us1.js   (instance de dev, pages sur 3225 ; état B0 conseillé)
'use strict';
const r = require('./recette.js');

const R = {};
const note = (cas, ...obs) => { (R[cas] = R[cas] || []).push(...obs); };
const tailleBloc = (b) => (b.slice(0, 8).toString('hex') === '89504e470d0a1a0a' ? `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` : 'pas un PNG');
const lignes = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);

async function nouveau(pw, nav, { etat, date, viewport } = {}) {
  const b = await pw[nav].launch();
  const ctx = await b.newContext({ ...r.MOBILE, ...(viewport ? { viewport } : {}), ...(etat ? { storageState: etat } : {}) });
  const page = await ctx.newPage();
  const o = { b, ctx, page, erreurs: [], dialogues: [], jetons: 0 };
  page.on('console', (m) => { if (m.type() === 'error') o.erreurs.push('console: ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => o.erreurs.push('pageerror: ' + e.message));
  page.on('dialog', (d) => { o.dialogues.push(d.message()); d.dismiss(); });
  page.on('request', (q) => { if (q.url().includes('/auth/v1/token')) o.jetons += 1; });
  if (date) await page.clock.setFixedTime(new Date(date));
  await page.goto(r.BASE);
  await page.waitForTimeout(1500);
  return o;
}
const connecte = (page) => page.getByRole('button', { name: /se déconnecter/i }).count().then((n) => n > 0);
const session = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /auth-token/.test(k)).length);
const entete = (page) => page.evaluate(() => (document.querySelector('header,[role=banner]') || {}).innerText || '');
async function saisir(page, mail, mdp) {
  await page.getByLabel('Mail').fill(mail);
  await page.getByLabel('Mot de passe').fill(mdp);
}
async function messageApres(page, avant) {
  await page.waitForTimeout(2500);
  const apres = lignes(await page.evaluate(() => document.body.innerText));
  return apres.filter((l) => !avant.includes(l));
}

async function ui(pw, nav, cfg) {
  const ver = pw[nav].name();
  const N = `-${nav}`;
  // ---- CT-4 : page « Comment installer » (non connecté, 390x844)
  let o = await nouveau(pw, nav);
  note('version-' + nav, (await o.b.version()));
  await r.preuve(o.page, 'CT-4' + N + '-connexion');
  const lien = o.page.getByRole('link', { name: /comment installer/i });
  const href = await lien.getAttribute('href');
  await lien.click();
  await o.page.waitForLoadState('load');
  await o.page.waitForTimeout(1500);
  const inst = await o.page.evaluate(() => {
    const titres = [...document.querySelectorAll('h1,h2,h3')].map((h) => ({ niveau: h.tagName, texte: h.innerText.trim() }));
    const imgs = [...document.querySelectorAll('img')].map((i) => ({ src: i.getAttribute('src'), alt: i.alt, charge: i.complete && i.naturalWidth > 0, largeur: i.naturalWidth }));
    const liens = [...document.querySelectorAll('a')].map((a) => ({ texte: a.innerText.trim(), href: a.getAttribute('href') }));
    const etapes = document.querySelectorAll('ol li').length;
    return { titres, imgs, liens, etapes };
  });
  inst.url = o.page.url();
  note('CT-4' + N, 'lien href=' + href, 'url=' + inst.url, 'titres=' + inst.titres.map((t) => t.texte).join(' | '), 'images=' + inst.imgs.length + ' chargées=' + inst.imgs.filter((i) => i.charge).length, 'étapes ol li=' + inst.etapes, 'liens=' + JSON.stringify(inst.liens));
  r.ecrire(`CT-4${N}-installer.json`, inst);
  await r.preuve(o.page, 'CT-4' + N + '-installer');
  await o.page.goBack();
  await o.page.waitForTimeout(1200);
  note('CT-4' + N, 'après retour : url=' + o.page.url() + ' formulaire=' + (await o.page.getByLabel('Mail').count() > 0));
  // rechargement de la page installer (bord)
  await o.page.goto(r.BASE + 'installer.html');
  await o.page.reload();
  note('CT-4' + N, 'rechargement installer.html : titre=' + (await o.page.title()));
  note('bords' + N, 'erreurs CT-4 : ' + JSON.stringify(o.erreurs));
  await o.b.close();

  // ---- CT-7 : connexions refusées (+ bords de saisie)
  o = await nouveau(pw, nav);
  const base = lignes(await o.page.evaluate(() => document.body.innerText));
  const champs = await o.page.evaluate(() => [...document.querySelectorAll('input')].map((i) => ({ type: i.type, required: i.required, autocomplete: i.autocomplete })));
  note('CT-6' + N, 'champs=' + JSON.stringify(champs), 'texte de connexion=' + JSON.stringify(base));
  const cas = [
    ['L1', cfg.comptes.lys.mail, 'MauvaisMdp-recette-1'],
    ['L2', 'inconnu-recette-c1@exemple.fr', 'MotDePasseQuelconque-1'],
    ['L3', '', 'MotDePasseQuelconque-1'],
    ['L4', cfg.comptes.lys.mail, ''],
    ['B-long', 'a'.repeat(300) + '@exemple.fr', 'x'.repeat(5000)],
    ['B-special', '<script>alert(1)</script>@x.fr', 'a"b\'c<é😀'],
  ];
  for (const [id, mail, mdp] of cas) {
    await o.page.goto(r.BASE);
    await o.page.waitForTimeout(800);
    const avant = lignes(await o.page.evaluate(() => document.body.innerText));
    const j0 = o.jetons;
    await saisir(o.page, mail, mdp);
    await o.page.getByRole('button', { name: /se connecter/i }).click();
    const nouv = await messageApres(o.page, avant);
    const valid = await o.page.evaluate(() => [...document.querySelectorAll('input')].map((i) => i.validationMessage));
    const info = { id, nouveauTexte: nouv, appelsAuth: o.jetons - j0, sessionOuverte: await session(o.page), connecte: await connecte(o.page), formulaireVisible: (await o.page.getByLabel('Mail').count()) > 0, validationNative: valid, dialogues: o.dialogues.slice() };
    note((id.startsWith('B') ? 'bords' : 'CT-7') + N, JSON.stringify(info));
    r.ecrire(`CT-7${N}-${id}.json`, info);
    await r.preuve(o.page, `CT-7${N}-${id}`);
  }
  note('bords' + N, 'erreurs CT-7 : ' + JSON.stringify(o.erreurs), 'dialogues=' + JSON.stringify(o.dialogues));
  await o.b.close();

  // ---- CT-6 : connexion Lys puis Léa, prénom affiché ; bord : double clic, rechargement
  for (const [cpt, prenom] of [['lys', 'Lys'], ['lea', 'Léa']]) {
    o = await nouveau(pw, nav);
    await saisir(o.page, cfg.comptes[cpt].mail, cfg.comptes[cpt].mdp);
    if (cpt === 'lys') await o.page.getByRole('button', { name: /se connecter/i }).dblclick();
    else await o.page.getByRole('button', { name: /se connecter/i }).click();
    await o.page.getByRole('button', { name: /se déconnecter/i }).waitFor({ timeout: 15000 });
    await o.page.waitForTimeout(1500);
    const ent = await entete(o.page);
    note('CT-6' + N, `${cpt} : en-tête=${JSON.stringify(ent)} contient « ${prenom} »=${ent.includes(prenom)} ; appels auth=${o.jetons} ; erreurs=${JSON.stringify(o.erreurs)}`);
    await r.preuve(o.page, `CT-6${N}-${cpt}`);
    if (cpt === 'lys') {
      await o.page.reload();
      await o.page.waitForTimeout(1500);
      note('bords' + N, 'rechargement après connexion : connecté=' + (await connecte(o.page)) + ' en-tête=' + JSON.stringify(await entete(o.page)));
    }
    await o.page.getByRole('button', { name: /se déconnecter/i }).click();
    await o.page.waitForTimeout(1500);
    note('CT-6' + N, `${cpt} : après déconnexion formulaire=${(await o.page.getByLabel('Mail').count()) > 0} session=${await session(o.page)}`);
    await o.b.close();
  }

  // ---- CT-8 / CT-9 / CT-11 : connectée, persistance ; onglets
  o = await nouveau(pw, nav);
  await saisir(o.page, cfg.comptes.lys.mail, cfg.comptes.lys.mdp);
  await o.page.getByRole('button', { name: /se connecter/i }).click();
  await o.page.getByRole('button', { name: /se déconnecter/i }).waitFor({ timeout: 15000 });
  await o.page.waitForTimeout(1000);
  const etat = await o.ctx.storageState();
  // 2) fermer l'onglet, rouvrir dans le même contexte
  await o.page.close();
  let p2 = await o.ctx.newPage();
  await p2.goto(r.BASE); await p2.waitForTimeout(1500);
  note('CT-8' + N, 'étape 2 (onglet rouvert) connecté=' + (await connecte(p2)) + ' ; demande de mot de passe=' + ((await p2.getByLabel('Mot de passe').count()) > 0));
  // 3) recharger
  await p2.reload(); await p2.waitForTimeout(1500);
  note('CT-8' + N, 'étape 3 (rechargement) connecté=' + (await connecte(p2)));
  await r.preuve(p2, 'CT-8' + N + '-etape3');
  // CT-11 sur ce même onglet : ordre des onglets et onglet actif à l'ouverture
  const nav11 = await p2.evaluate(() => [...document.querySelectorAll('nav button')].map((b) => ({ texte: b.innerText.trim(), ariaSelected: b.getAttribute('aria-selected'), ariaCurrent: b.getAttribute('aria-current'), classe: b.className })));
  note('CT-11' + N, '390x844 onglets=' + JSON.stringify(nav11));
  note('CT-11' + N, 'à l\'ouverture, texte principal : ' + JSON.stringify(lignes(await p2.evaluate(() => document.querySelector('main').innerText)).slice(0, 3)));
  const ent = {};
  for (const nom of ['Stock', 'Achats', 'Listes', 'Comptes', 'Bilan']) {
    await p2.getByRole('navigation').getByRole('button', { name: nom, exact: true }).click();
    await p2.waitForTimeout(1200);
    ent[nom] = lignes(await p2.evaluate(() => document.querySelector('main').innerText)).slice(0, 6);
    await r.preuve(p2, `CT-11${N}-390-${nom}`);
  }
  note('CT-11' + N, 'contenu par onglet (6 premières lignes) ' + JSON.stringify(ent));
  note('CT-11' + N, 'erreurs en naviguant : ' + JSON.stringify(o.erreurs));
  // Absence de « créer un compte » sur chaque écran (CT-10 étape 1)
  note('CT-10' + N, 'texte connecté, recherche de inscri|créer un compte|nouveau compte : ' + JSON.stringify(await p2.evaluate(() => /inscri|cr[ée]er un compte|nouveau compte|s'enregistrer/i.test(document.body.innerText))));
  // 360 px
  await p2.setViewportSize({ width: 360, height: 780 });
  await p2.waitForTimeout(800);
  const mesure = await p2.evaluate(() => {
    const n = document.querySelector('nav');
    const bts = [...n.querySelectorAll('button')].map((b) => { const q = b.getBoundingClientRect(); return { texte: b.innerText.trim(), gauche: Math.round(q.left), droite: Math.round(q.right), coupe: b.scrollWidth > b.clientWidth + 1 }; });
    return { largeurFenetre: innerWidth, navScrollWidth: n.scrollWidth, navClientWidth: n.clientWidth, docScrollWidth: document.documentElement.scrollWidth, boutons: bts };
  });
  note('CT-11' + N, '360x780 ' + JSON.stringify(mesure));
  await r.preuve(p2, 'CT-11' + N + '-360');
  r.ecrire(`CT-11${N}-mesure-360.json`, mesure);
  // 4) « fermer le navigateur » : nouveau navigateur avec l'état sauvegardé
  await o.b.close();
  o = await nouveau(pw, nav, { etat });
  note('CT-8' + N, 'étape 4 (navigateur rouvert, état du stockage conservé) connecté=' + (await connecte(o.page)));
  await r.preuve(o.page, 'CT-8' + N + '-etape4');
  // 5) se déconnecter ; 6) rouvrir
  await o.page.getByRole('button', { name: /se déconnecter/i }).click();
  await o.page.waitForTimeout(1500);
  const etat2 = await o.ctx.storageState();
  await o.b.close();
  o = await nouveau(pw, nav, { etat: etat2 });
  note('CT-8' + N, 'étape 6 (réouverture après déconnexion) connecté=' + (await connecte(o.page)) + ' formulaire=' + ((await o.page.getByLabel('Mail').count()) > 0));
  await r.preuve(o.page, 'CT-8' + N + '-etape6');
  await o.b.close();

  // ---- CT-9 (Chromium) : dates simulées +29, +30, +31 jours
  if (nav === 'chromium') {
    o = await nouveau(pw, nav);
    await saisir(o.page, cfg.comptes.lys.mail, cfg.comptes.lys.mdp);
    await o.page.getByRole('button', { name: /se connecter/i }).click();
    await o.page.getByRole('button', { name: /se déconnecter/i }).waitFor({ timeout: 15000 });
    await o.page.waitForTimeout(1000);
    const e9 = await o.ctx.storageState();
    await o.b.close();
    for (const d of [29, 30, 31]) {
      const date = new Date(Date.now() + d * 86400000);
      o = await nouveau(pw, nav, { etat: e9, date });
      await o.page.waitForTimeout(2000);
      note('CT-9', `+${d} j (${date.toISOString().slice(0, 10)}) : connecté=${await connecte(o.page)} ; appels /auth/v1/token=${o.jetons} ; erreurs=${JSON.stringify(o.erreurs)}`);
      await r.preuve(o.page, `CT-9-plus${d}`);
      await o.b.close();
    }
  }
}

async function api(cfg) {
  const out = {};
  const lire = (x) => (Array.isArray(x.data) ? `${x.status} lignes=${x.data.length}` : `${x.status} ${JSON.stringify(x.data).slice(0, 120)}`);
  // CT-10 : inscription directe
  const admin = async () => {
    const x = await fetch(cfg.url + '/auth/v1/admin/users?per_page=200', { headers: { apikey: cfg.secrete, Authorization: 'Bearer ' + cfg.secrete } });
    const j = await x.json().catch(() => ({}));
    return { statut: x.status, nb: (j.users || []).length };
  };
  out.comptesAvant = await admin();
  const mail = `recette-c1-${Date.now().toString(36)}@exemple.fr`;
  const s = await r.appel(cfg, '/auth/v1/signup', { methode: 'POST', corps: { email: mail, password: 'MotDePasse-Recette-1!' } });
  out.inscription = { status: s.status, corps: JSON.stringify(s.data).slice(0, 200).replace(mail, '<mail inventé>') };
  const c = await r.appel(cfg, '/auth/v1/token?grant_type=password', { methode: 'POST', corps: { email: mail, password: 'MotDePasse-Recette-1!' } });
  out.connexionDuNouveau = { status: c.status, code: c.data && (c.data.error_code || c.data.error) };
  out.comptesApres = await admin();
  // Accès forgés : sans jeton, puis compte « intrus » (sans profil)
  const intrus = await r.connecter(cfg, cfg.comptes.intrus);
  for (const [nom, qui] of [['anonyme', 'anonyme'], ['intrus', intrus.jeton], ['lys', (await r.connecter(cfg, cfg.comptes.lys)).jeton]]) {
    out['lecture-' + nom] = {};
    for (const t of ['achats', 'articles', 'sorties', 'reglements', 'envois', 'profils', 'categories', 'sous_categories', 'marques', 'instance']) {
      out['lecture-' + nom][t] = lire(await r.appel(cfg, `/rest/v1/${t}?select=*`, { qui }));
    }
  }
  out['ecriture-anonyme'] = {
    categories: lire(await r.appel(cfg, '/rest/v1/categories', { qui: 'anonyme', methode: 'POST', corps: { nom: 'Recette-c1-anonyme' } })),
    achats: lire(await r.appel(cfg, '/rest/v1/achats', { qui: 'anonyme', methode: 'POST', corps: { prix: 1 } })),
  };
  out['ecriture-intrus'] = {
    categories: lire(await r.appel(cfg, '/rest/v1/categories', { qui: intrus.jeton, methode: 'POST', corps: { nom: 'Recette-c1-intrus' } })),
    achats: lire(await r.appel(cfg, '/rest/v1/achats', { qui: intrus.jeton, methode: 'POST', corps: { prix: 1 } })),
    profilsMiseAJour: lire(await r.appel(cfg, '/rest/v1/profils?select=*', { qui: intrus.jeton, methode: 'PATCH', corps: { prenom: 'X' } })),
  };
  // Nettoyage de sécurité : rien ne doit être resté
  const cats = await r.appel(cfg, '/rest/v1/categories?nom=like.Recette-c1*&select=id', { qui: 'secret' });
  out.residuCategories = (cats.data || []).length;
  if (out.residuCategories) await r.appel(cfg, '/rest/v1/categories?nom=like.Recette-c1*', { qui: 'secret', methode: 'DELETE' });
  r.ecrire('CT-10-et-bords-api.json', out);
  return out;
}

(async () => {
  const cfg = r.configDev();
  if (cfg.raison) throw new Error(cfg.raison);
  // CT-3 : manifeste et icônes
  const get = async (u) => { const x = await fetch(u); return { status: x.status, buf: Buffer.from(await x.arrayBuffer()), type: x.headers.get('content-type') }; };
  const hote = 'http://127.0.0.1:3225/';
  const acc = await get(hote);
  const html = acc.buf.toString('utf8');
  r.ecrire('CT-3-accueil.html', html);
  const ct3 = { accueil: acc.status, balises: (html.match(/<(link|meta)[^>]*(manifest|apple|theme-color|viewport)[^>]*>/gi) || []) };
  const hrefM = /<link[^>]*rel=["']manifest["'][^>]*href=["']([^"']+)["']/i.exec(html) || /<link[^>]*href=["']([^"']+)["'][^>]*rel=["']manifest["']/i.exec(html);
  ct3.hrefManifeste = hrefM && hrefM[1];
  if (hrefM) {
    const m = await get(new URL(hrefM[1], hote).href);
    ct3.manifeste = { status: m.status, type: m.type, json: JSON.parse(m.buf.toString('utf8')) };
    const mj = ct3.manifeste.json;
    const dep = await get(new URL(mj.start_url || '.', new URL(hrefM[1], hote)).href);
    ct3.pageDepart = { start_url: mj.start_url, status: dep.status };
    ct3.icones = [];
    for (const ic of mj.icons || []) {
      const x = await get(new URL(ic.src, new URL(hrefM[1], hote)).href);
      ct3.icones.push({ src: ic.src, tailleAnnoncee: ic.sizes, purpose: ic.purpose, status: x.status, type: x.type, tailleReelle: tailleBloc(x.buf) });
    }
  }
  const apple = /<link[^>]*apple-touch-icon[^>]*href=["']([^"']+)["']/i.exec(html);
  if (apple) { const x = await get(new URL(apple[1], hote).href); ct3.appleTouchIcon = { href: apple[1], status: x.status, tailleReelle: tailleBloc(x.buf) }; }
  r.ecrire('CT-3-reponse.json', ct3);
  console.log('CT-3', JSON.stringify({ ...ct3, balises: undefined, manifeste: ct3.manifeste && { status: ct3.manifeste.status, name: ct3.manifeste.json.name, short_name: ct3.manifeste.json.short_name, display: ct3.manifeste.json.display, start_url: ct3.manifeste.json.start_url } }), '\nbalises:', ct3.balises.join('\n  '));

  const pw = r.playwright();
  for (const nav of ['chromium', 'webkit']) {
    try { await ui(pw, nav, cfg); } catch (e) { note('ERREUR-' + nav, e.message.split('\n')[0]); }
  }
  note('api', JSON.stringify(await api(cfg)));
  r.ecrire('lot1-resultats.json', R);
  for (const [k, v] of Object.entries(R)) console.log('\n##', k, '\n  ' + v.join('\n  '));
})().catch((e) => { console.error('ERR', e); process.exit(1); });
