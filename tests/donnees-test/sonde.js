const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');
(async () => {
  const cfg = configDev();
  const S = (c, o = {}) => appel(cfg, c, { qui: 'secret', ...o });
  const cats = (await S('/rest/v1/categories?select=id,nom')).data;
  const sous = (await S('/rest/v1/sous_categories?select=nom,categorie_id')).data;
  const marques = (await S('/rest/v1/marques?select=nom')).data;
  const nc = new Map(cats.map((c) => [c.id, c.nom]));
  console.log(cats.map((c) => c.nom).join(' | '));
  console.log(sous.filter((s) => /Livres|Puzzles|Jeux de c|Éveil/.test(nc.get(s.categorie_id))).map((s) => nc.get(s.categorie_id) + '/' + s.nom).join(' | '));
  console.log(marques.map((m) => m.nom).filter((n) => /Disney|Dupuis|Ravensburger|Djeco|Lego|Haba|Nathan/.test(n)).join(' | '));
  const lys = await connecter(cfg, cfg.comptes.lys);
  const aid = crypto.randomUUID();
  const j = new Date().toISOString().slice(0, 10);
  let x = await appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: lys.jeton, methode: 'POST', corps: { p: { id: aid, date_achat: j, lieu: 'sonde', prix_centimes: 300, paye_par: lys.id, detail: null, articles: [{ categorie: 'Livres', sous_categorie: null, marque: null, quantite: 3, detail: null }] } } });
  console.log('achat', x.status, JSON.stringify(x.data).slice(0, 300));
  const arts = (await S(`/rest/v1/articles?achat_id=eq.${aid}&select=id,rang&order=rang`)).data;
  console.log(JSON.stringify(arts));
  for (const [i, motif] of ['vendu', 'vente', 'Vendu'].entries()) {
    x = await appel(cfg, '/rest/v1/rpc/enregistrer_sortie', { qui: lys.jeton, methode: 'POST', corps: { p: { id: crypto.randomUUID(), article_id: arts[0].id, motif, date_sortie: j, prix_centimes: 1250, frais_centimes: 0, encaisse_par: lys.id } } });
    console.log('sortie', motif, x.status, JSON.stringify(x.data).slice(0, 400));
    if (x.status === 200) break;
  }
  const so = (await S('/rest/v1/sorties?select=*')).data; console.log(JSON.stringify(so));
  const ae = await S('/rest/v1/articles_etat?select=*&limit=3'); console.log(JSON.stringify(ae.data).slice(0, 700));
})();
