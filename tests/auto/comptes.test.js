// Tranche 5 : comptes entre nous (US-8, DC-61 à DC-70) : vue comptes_totaux, table reglements,
// fonctions enregistrer_reglement et supprimer_reglement. Contre le projet Supabase de DEV.
// Les autres fichiers de tests écrivent des achats et des ventes en même temps : la dette du dev bouge.
// Un essai qui dépend de la dette est donc rejoué tant qu'un autre test a écrit entre la lecture et l'action (au plus 8 fois).
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');
const { dette } = require('../../docs/js/calculs.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `C${Date.now().toString(36)}`;
const id = () => crypto.randomUUID();
const crees = { achats: [], reglements: [] };
const CHANGE = 'Les comptes ont changé, regarde le nouveau montant';

let lys, lea, intrus;
const rpc = (qui, f, corps) => appel(cfg, `/rest/v1/rpc/${f}`, { qui, methode: 'POST', corps });
const lire = (qui, chemin) => appel(cfg, `/rest/v1/${chemin}`, { qui });
const refuse = (r) => r.status === 401 || r.status === 403;
const jourParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
async function ok(r) { assert.strictEqual(r.status, 200, JSON.stringify(r.data)); return r.data; }
function refusAvec(r, code, message, quoi) {
  assert.ok(r.status >= 400 && r.status < 500, `${quoi} : attendu un refus, reçu ${r.status} ${JSON.stringify(r.data)}`);
  assert.strictEqual(r.data.code, code, `${quoi} : code`);
  if (message) assert.strictEqual(r.data.message, message, `${quoi} : message`);
}
async function totaux(qui = lys.jeton) {
  const r = await lire(qui, 'comptes_totaux?select=*&order=profil');
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  return r.data;
}
// Achats et ventes seuls : ce que les autres tests changent. Les règlements ne sont écrits que par ce fichier et parcours.
const mouvements = (t) => JSON.stringify(t.map((x) => [x.profil, x.paye_centimes, x.encaisse_centimes]));
async function achatPayePar(qui, centimes) {
  const a = { id: id(), date_achat: jourParis(), lieu: `Comptes ${S}`, prix_centimes: centimes, paye_par: qui.id, detail: null, articles: [] };
  crees.achats.push(a.id);
  await ok(await rpc(qui.jeton, 'enregistrer_achat', { p: a }));
}
// Règle la dette du moment ; rejoue si un autre test a changé la dette entre la lecture et l'appui.
async function reglerLaDette(qui = lys) {
  for (let essai = 0; essai < 8; essai += 1) {
    let d = dette(await totaux());
    if (!d) { await achatPayePar(lea, 1000); d = dette(await totaux()); }
    if (!d) continue;
    const p = { id: id(), de: d.de, a: d.a, montant_centimes: d.centimes };
    const r = await rpc(qui.jeton, 'enregistrer_reglement', { p });
    if (r.status === 200) { crees.reglements.push(p.id); return { p, r }; }
    refusAvec(r, 'P0001', CHANGE, 'règlement de la dette affichée');
  }
  throw new Error('dette jamais stable en 8 essais');
}

test.before(async () => {
  if (skip) return;
  [lys, lea, intrus] = await Promise.all(['lys', 'lea', 'intrus'].map((c) => connecter(cfg, cfg.comptes[c])));
});

test('US-8.1 / DC-64 : comptes_totaux a une ligne par profil ; ses sommes sont celles des achats, ventes et règlements', { skip }, async () => {
  // Les autres fichiers de la suite écrivent sans cesse sur la même base : jusqu'à 40 essais espacés
  // pour trouver un moment calme (8 essais d'affilée ne suffisaient pas quand toute la suite tourne).
  for (let essai = 0; essai < 40; essai += 1) {
    if (essai) await new Promise((ok) => setTimeout(ok, 150 + Math.floor(Math.random() * 300)));
    // Tout est lu deux fois : une écriture d'un autre test entre deux lectures peut laisser les totaux
    // inchangés (un achat supprimé, un autre créé) ; seule une photo identique deux fois de suite compte.
    const photo = async () => {
      const t0 = await totaux();
      const [a, v, r] = await Promise.all([
        lire('secret', 'achats?select=id,paye_par,prix_centimes&order=id'),
        lire('secret', 'sorties?select=id,encaisse_par,prix_centimes,frais_centimes&motif=eq.vendu&order=id'),
        lire('secret', 'reglements?select=id,de,a,montant_centimes&order=id'),
      ]);
      return [t0, a.data, v.data, r.data];
    };
    const p1 = await photo();
    if (JSON.stringify(await photo()) !== JSON.stringify(p1)) continue;
    const [t, achats, ventes, regl] = [p1[0], { data: p1[1] }, { data: p1[2] }, { data: p1[3] }];
    const profils = (await lire('secret', 'profils?select=id')).data.map((p) => p.id).sort();
    assert.deepStrictEqual(t.map((x) => x.profil), profils);
    for (const x of t) {
      const somme = (l, f) => l.reduce((s, v) => s + f(v), 0);
      assert.strictEqual(x.paye_centimes, somme(achats.data.filter((a) => a.paye_par === x.profil), (a) => a.prix_centimes), 'payé');
      assert.strictEqual(x.encaisse_centimes, somme(ventes.data.filter((v) => v.encaisse_par === x.profil), (v) => v.prix_centimes - v.frais_centimes), 'encaissé net');
      assert.strictEqual(x.verse_centimes, somme(regl.data.filter((g) => g.de === x.profil), (g) => g.montant_centimes), 'versé');
      assert.strictEqual(x.recu_centimes, somme(regl.data.filter((g) => g.a === x.profil), (g) => g.montant_centimes), 'reçu');
    }
    return;
  }
  throw new Error('totaux jamais stables en 40 essais');
});

test('US-8.3 / DC-64 : Lys enregistre le règlement de la dette affichée ; date du jour de Paris, « qui » posé par la base ; Léa le lit', { skip }, async () => {
  const { p, r } = await reglerLaDette(lys);
  assert.deepStrictEqual({ id: r.data.id, de: r.data.de, a: r.data.a, montant_centimes: r.data.montant_centimes },
    { id: p.id, de: p.de, a: p.a, montant_centimes: p.montant_centimes });
  assert.strictEqual(r.data.date_reglement, jourParis());
  const [g] = (await lire(lea.jeton, `reglements?select=*&id=eq.${p.id}`)).data;
  assert.strictEqual(g.cree_par, lys.id);
  assert.strictEqual(g.montant_centimes, p.montant_centimes);
});

test('Choix 42 / DC-64 : un montant ou un sens qui n\'est pas la dette du moment est refusé, rien n\'est écrit', { skip }, async () => {
  await achatPayePar(lys, 2000); // dette non nulle
  const d = dette(await totaux());
  assert.ok(d, 'une dette attendue');
  const essais = [
    { de: d.de, a: d.a, montant_centimes: d.centimes + 1 },
    { de: d.de, a: d.a, montant_centimes: d.centimes - 1 },
    { de: d.a, a: d.de, montant_centimes: d.centimes },
  ];
  for (const e of essais) {
    const p = { id: id(), ...e };
    refusAvec(await rpc(lys.jeton, 'enregistrer_reglement', { p }), 'P0001', CHANGE, JSON.stringify(e));
    assert.strictEqual((await lire('secret', `reglements?id=eq.${p.id}`)).data.length, 0);
  }
});

test('DC-64 : la date n\'est jamais prise dans la demande ; une personne qui se paie elle-même est refusée', { skip }, async () => {
  for (let essai = 0; essai < 8; essai += 1) {
    let d = dette(await totaux());
    if (!d) { await achatPayePar(lea, 1000); d = dette(await totaux()); }
    if (!d) continue;
    const p = { id: id(), de: d.de, a: d.a, montant_centimes: d.centimes, date_reglement: '2000-01-01', cree_par: lea.id };
    const r = await rpc(lys.jeton, 'enregistrer_reglement', { p });
    if (r.status !== 200) { refusAvec(r, 'P0001', CHANGE, 'règlement'); continue; }
    crees.reglements.push(p.id);
    assert.strictEqual(r.data.date_reglement, jourParis());
    assert.strictEqual((await lire('secret', `reglements?select=cree_par&id=eq.${p.id}`)).data[0].cree_par, lys.id);
    const soi = await rpc(lys.jeton, 'enregistrer_reglement', { p: { id: id(), de: lys.id, a: lys.id, montant_centimes: 100 } });
    assert.ok(soi.status >= 400 && soi.status < 500, `soi-même : ${soi.status}`);
    return;
  }
  throw new Error('dette jamais stable en 8 essais');
});

test('EG-3 : renvoyer le même règlement (même id) n\'écrit qu\'une ligne et rend la même réponse', { skip }, async () => {
  const { p, r } = await reglerLaDette(lys);
  const r2 = await rpc(lea.jeton, 'enregistrer_reglement', { p });
  assert.strictEqual(r2.status, 200, JSON.stringify(r2.data));
  assert.deepStrictEqual(r2.data, r.data);
  assert.strictEqual((await lire('secret', `reglements?id=eq.${p.id}`)).data.length, 1);
});

test('EG-3 / choix 42 : deux règlements de la même dette en même temps, un seul passe', { skip }, async () => {
  for (let essai = 0; essai < 8; essai += 1) {
    await achatPayePar(lys, 3000);
    const d = dette(await totaux());
    if (!d) continue;
    const ps = [lys, lea].map(() => ({ id: id(), de: d.de, a: d.a, montant_centimes: d.centimes }));
    const rs = await Promise.all([rpc(lys.jeton, 'enregistrer_reglement', { p: ps[0] }), rpc(lea.jeton, 'enregistrer_reglement', { p: ps[1] })]);
    ps.forEach((p, i) => { if (rs[i].status === 200) crees.reglements.push(p.id); });
    const passes = rs.filter((r) => r.status === 200).length;
    if (passes === 0) continue; // un autre test a changé la dette avant les deux
    assert.strictEqual(passes, 1, `deux règlements passés : ${rs.map((r) => r.status)}`);
    refusAvec(rs.find((r) => r.status !== 200), 'P0001', CHANGE, 'second règlement');
    return;
  }
  throw new Error('dette jamais stable en 8 essais');
});

test('Choix 44 : supprimer un règlement ; un second appui ne casse rien ; son id ne revient pas', { skip }, async () => {
  const { p } = await reglerLaDette(lys);
  await ok(await rpc(lea.jeton, 'supprimer_reglement', { p_id: p.id }));
  assert.strictEqual((await lire('secret', `reglements?id=eq.${p.id}`)).data.length, 0);
  await ok(await rpc(lea.jeton, 'supprimer_reglement', { p_id: p.id }));
  const renvoi = await rpc(lys.jeton, 'enregistrer_reglement', { p });
  assert.strictEqual(renvoi.data.code, 'P0002', `${renvoi.status} ${JSON.stringify(renvoi.data)}`); // PostgREST rend P0002 en 500, comme dans securite.test.js
  assert.strictEqual((await lire('secret', `reglements?id=eq.${p.id}`)).data.length, 0);
});

test('US-6.2 / EG-8 : ni un visiteur ni un compte sans profil ne lisent les comptes ni n\'appellent leurs fonctions', { skip }, async () => {
  const { p } = await reglerLaDette(lys); // une ligne à cacher
  assert.ok((await lire('secret', 'reglements?select=id&limit=1')).data.length > 0);
  const args = {
    enregistrer_reglement: { p: { id: id(), de: lys.id, a: lea.id, montant_centimes: 100 } },
    supprimer_reglement: { p_id: p.id },
  };
  for (const [qui, jeton] of [['anonyme', 'anonyme'], ['intrus', intrus.jeton]]) {
    for (const t of ['reglements', 'comptes_totaux']) {
      const r = await lire(jeton, `${t}?select=*&limit=1`);
      assert.ok(refuse(r) || (r.status === 200 && r.data.length === 0), `${qui} lit ${t} : ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
    }
    for (const [f, a] of Object.entries(args)) {
      const r = await rpc(jeton, f, a);
      assert.ok(r.status >= 400 && r.status < 500 && r.status !== 404, `${qui} appelle ${f} : ${r.status}`);
    }
  }
  assert.strictEqual((await lire('secret', `reglements?id=eq.${p.id}`)).data.length, 1, 'règlement supprimé par un non-membre');
});

test('EG-8 : même un membre ne peut écrire directement dans reglements', { skip }, async () => {
  const r = await appel(cfg, '/rest/v1/reglements', { qui: lys.jeton, methode: 'POST',
    corps: { id: id(), date_reglement: jourParis(), montant_centimes: 100, de: lys.id, a: lea.id } });
  assert.ok(refuse(r), `insertion directe : ${r.status}`);
  for (const [methode, corps] of [['PATCH', { montant_centimes: 1 }], ['DELETE', undefined]]) {
    const m = await appel(cfg, '/rest/v1/reglements?id=not.is.null', { qui: lys.jeton, methode, corps });
    assert.ok(refuse(m), `${methode} direct : ${m.status}`);
  }
});

// RD-9 : la formule SQL (_dette, appelée par enregistrer_reglement) donne la même dette que dette() sur des cas fixes.
test('DC-64 / RD-9 : la dette calculée par la base égale celle de dette() (spec, frais, écart impair, encaissé négatif, quittes)', { skip }, async () => {
  const L = (profil, paye, enc = 0, verse = 0, recu = 0) => ({ profil, paye_centimes: paye, encaisse_centimes: enc, verse_centimes: verse, recu_centimes: recu });
  const A = '00000000-0000-0000-0000-00000000000a';
  const B = '00000000-0000-0000-0000-00000000000b';
  const cas = [
    [L(A, 10000), L(B, 0)], [L(A, 3000), L(B, 0, 5000)], [L(A, 0, 2000), L(B, 1000)],
    [L(A, 10000, 0, 0, 5000), L(B, 0, 0, 5000, 0)], [L(A, 1001), L(B, 0)], [L(A, 1), L(B, 0)],
    [L(A, 0, -300), L(B, 0)], [L(A, 700), L(B, 700)], [L(A, 0), L(B, 0)],
  ];
  for (const c of cas) {
    const r = await rpc('secret', '_dette', { x: c[0], y: c[1] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.deepStrictEqual(r.data, dette(c), JSON.stringify(c));
  }
});

test('RD-2 : chaque somme de comptes_totaux est un nombre, jamais null', { skip }, async () => {
  const t = await totaux();
  assert.strictEqual(t.length, 2);
  for (const x of t) for (const k of ['paye_centimes', 'encaisse_centimes', 'verse_centimes', 'recu_centimes']) {
    assert.strictEqual(typeof x[k], 'number', `${k} : ${x[k]}`);
  }
});

test('RD-7 : même id avec un autre contenu refusé ; même id envoyé deux fois en même temps = une ligne', { skip }, async () => {
  const { p, r } = await reglerLaDette(lys);
  refusAvec(await rpc(lys.jeton, 'enregistrer_reglement', { p: { ...p, montant_centimes: p.montant_centimes + 1 } }), '22023', 'Identifiant déjà utilisé', 'contenu différent');
  for (let essai = 0; essai < 8; essai += 1) {
    await achatPayePar(lys, 1500);
    const d = dette(await totaux());
    if (!d) continue;
    const q = { id: id(), de: d.de, a: d.a, montant_centimes: d.centimes };
    const rs = await Promise.all([rpc(lys.jeton, 'enregistrer_reglement', { p: q }), rpc(lea.jeton, 'enregistrer_reglement', { p: q })]);
    if (rs.some((x) => x.status === 200)) crees.reglements.push(q.id);
    if (rs.every((x) => x.status !== 200)) continue; // la dette a bougé avant les deux
    assert.deepStrictEqual(rs.map((x) => x.status), [200, 200], JSON.stringify(rs.map((x) => x.data)));
    assert.deepStrictEqual(rs[0].data, rs[1].data);
    assert.strictEqual((await lire('secret', `reglements?id=eq.${q.id}`)).data.length, 1);
    return;
  }
  assert.ok(r, 'premier règlement');
  throw new Error('dette jamais stable en 8 essais');
});

test('RD-1 : suppression et enregistrement en même temps ; si les deux passent, la dette finale est celle du règlement supprimé', { skip }, async () => {
  for (let essai = 0; essai < 20; essai += 1) {
    const { p: vieux } = await reglerLaDette(lys); // quittes
    const tq = await totaux();
    await achatPayePar(lys, 2500);
    const t0 = await totaux();
    // Un autre test a écrit entre le règlement et t0 (ex. prix d'un lot recalculé) : la dette attendue ne vaut plus.
    if (dette(tq) || mouvements(t0) !== mouvements(tq.map((x) => (x.profil === lys.id ? { ...x, paye_centimes: x.paye_centimes + 2500 } : x)))) continue;
    const d = dette(t0);
    if (!d) continue;
    const q = { id: id(), de: d.de, a: d.a, montant_centimes: d.centimes };
    const [rs, re] = await Promise.all([rpc(lea.jeton, 'supprimer_reglement', { p_id: vieux.id }), rpc(lys.jeton, 'enregistrer_reglement', { p: q })]);
    assert.strictEqual(rs.status, 200, JSON.stringify(rs.data));
    if (re.status !== 200) { refusAvec(re, 'P0001', CHANGE, 'règlement pendant la suppression'); continue; }
    crees.reglements.push(q.id);
    const t1 = await totaux();
    if (mouvements(t1) !== mouvements(t0)) continue; // un autre test a écrit
    // Totaux attendus : t0 sans le vieux règlement, avec q. La dette en découle (arrondie au centime inférieur :
    // un écart impair laissé par d'autres tests la fait différer d'un centime du vieux règlement).
    const appliquer = (t, g, signe) => t.map((x) => ({
      ...x,
      verse_centimes: x.verse_centimes + (x.profil === g.de ? signe * g.montant_centimes : 0),
      recu_centimes: x.recu_centimes + (x.profil === g.a ? signe * g.montant_centimes : 0),
    }));
    const attendu = appliquer(appliquer(t0, vieux, -1), q, 1);
    assert.deepStrictEqual(t1, attendu);
    const d1 = dette(t1);
    assert.deepStrictEqual({ de: d1.de, a: d1.a }, { de: vieux.de, a: vieux.a });
    assert.ok(Math.abs(d1.centimes - vieux.montant_centimes) <= 1, `dette ${d1.centimes}, vieux règlement ${vieux.montant_centimes}`);
    return;
  }
  throw new Error('jamais les deux passés sur une dette stable en 20 essais');
});

test('RD-6 : la migration 008 se rejoue sans erreur et sans perdre un règlement', { skip }, async () => {
  const { p } = await reglerLaDette(lys);
  const requete = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../supabase/008_comptes.sql'), 'utf8');
  const r = await appel(cfg, '/rest/v1/rpc/dev_executer_sql', { qui: 'secret', methode: 'POST', corps: { requete } });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  await new Promise((fin) => setTimeout(fin, 1500));
  assert.strictEqual((await lire('secret', `reglements?id=eq.${p.id}`)).data.length, 1);
});

test.after(async () => {
  if (skip) return;
  for (const g of crees.reglements) await appel(cfg, `/rest/v1/reglements?id=eq.${g}`, { qui: 'secret', methode: 'DELETE' });
  for (const a of crees.achats) await appel(cfg, `/rest/v1/achats?id=eq.${a}`, { qui: 'secret', methode: 'DELETE' });
});
