// CT-44 L2 et L5, reprise avec des écritures bien formées (les premières avaient de mauvais noms de paramètres).
'use strict';
const crypto = require('node:crypto');
const L = require('./lot6-lib.js');
const { r, S, cfg, appel } = L;
const sha = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 10);
(async () => {
  const sw = (await S(cfg, '/rest/v1/')).data; const D = sw.definitions;
  const tables = Object.keys(sw.paths).filter((c) => !c.startsWith('/rpc/') && c !== '/').map((c) => c.slice(1));
  const J = await L.jetons();
  const un = async (t) => ((await S(cfg, `/rest/v1/${t}?select=*&limit=1`)).data || [])[0] || {};
  const real = { cat: (await un('categories')).id, sc: (await un('sous_categories')).id, ma: (await un('marques')).id, ach: (await un('achats')).id, art: (await un('articles')).id, so: (await un('sorties')).id, prof: (await un('profils')).id, lys: J.lys.id, lea: J.lea.id };
  const val = (nom, s) => { if (/categorie_id/.test(nom)) return real.cat; if (/^(paye_par|de|a|cree_par|modifie_par|encaisse_par)$/.test(nom)) return real.lys; if (/achat_id/.test(nom)) return real.ach; if (/marque_id/.test(nom)) return real.ma;
    if (s.format === 'uuid') return crypto.randomUUID(); if (/int/.test(s.format || '') || s.type === 'integer') return 99999 + Math.floor(Math.random() * 1000); if (s.type === 'boolean') return false; if (s.format === 'date') return '2026-12-14'; if ((s.format || '').startsWith('timestamp')) return new Date().toISOString(); return 'intrus'; };
  const corps = (t) => Object.fromEntries((D[t].required || []).map((k) => [k, val(k, D[t].properties[k])]));
  const triees = async () => { const o = {}; for (const t of tables) { const x = await S(cfg, `/rest/v1/${t}?select=*&limit=5000`); const a = Array.isArray(x.data) ? x.data.map((l) => JSON.stringify(l)).sort() : x.status; o[t] = { n: Array.isArray(a) ? a.length : a, h: sha(a) }; } return o; };
  const rpcs = (qui) => ({
    masquer_element: { p_id: real.ma, p_liste: 'marque', p_masque: true }, ajouter_element: { p_liste: 'marque', p_nom: 'Marque Intrus', p_categorie: null }, renommer_element: { p_id: real.ma, p_liste: 'marque', p_nom: 'Renomme Intrus' },
    supprimer_categorie: { p_id: real.cat }, supprimer_sous_categorie: { p_id: real.sc }, supprimer_achat: { p_id: real.ach, p_articles: 0, p_sorties: 0 }, supprimer_article: { p_id: real.art, p_sorties: 0 }, annuler_sortie: { p_id: real.so },
    ajouter_articles: { p_achat: real.ach, p_envoi: crypto.randomUUID(), p_lignes: [{ categorie: 'Livres', quantite: 1 }] }, supprimer_reglement: { p_id: crypto.randomUUID() }, poser_photo: { p_article: real.art, p_photo: 'x/y.jpg' },
    enregistrer_achat: { p: { id: crypto.randomUUID(), date_achat: '2026-12-14', lieu: 'intrus', prix_centimes: 100, paye_par: real.lys, detail: null, articles: [] } },
    modifier_achat: { p: { id: real.ach, date_achat: '2026-12-14', lieu: 'intrus', prix_centimes: 100, paye_par: real.lys } }, modifier_article: { p: { id: real.art, categorie: 'Livres' } },
    enregistrer_sortie: { p: { id: crypto.randomUUID(), article_id: real.art, motif: 'donne', date_sortie: '2026-12-14' } }, modifier_sortie: { p: { id: real.so, date_sortie: '2026-12-14' } },
    enregistrer_reglement: { p: { id: crypto.randomUUID(), date_reglement: '2026-12-14', montant_centimes: 100, de: real.lys, a: real.lea } }, cle_nom: { nom: 'x' }, est_membre: {}, dev_executer_sql: { requete: 'select 1' }, rls_auto_enable: {} });
  const ecritures = async (qui) => { const o = { tables: {}, rpc: {} };
    for (const t of tables) { if (!D[t].required) continue; const e = {}; const x = await appel(cfg, `/rest/v1/${t}`, { qui, methode: 'POST', corps: corps(t), entetes: { Prefer: 'return=representation' } }); e.ajout = x.status + ' ' + (typeof x.data === 'object' && x.data ? (x.data.message || x.data.code || (Array.isArray(x.data) ? x.data.length + ' ligne(s) créée(s)' : '')) : ''); o.tables[t] = e; }
    for (const t of ['categories', 'sous_categories', 'marques', 'achats', 'articles', 'sorties', 'reglements', 'profils', 'instance', 'marques_categories', 'envois']) { const l = await un(t); const k = l.id !== undefined ? 'id' : Object.keys(l)[0]; if (!k) continue; const col = Object.keys(l).find((c) => c !== k && typeof l[c] === 'string');
      const m = await appel(cfg, `/rest/v1/${t}?${k}=eq.${l[k]}`, { qui, methode: 'PATCH', corps: col ? { [col]: l[col] } : { [k]: l[k] }, entetes: { Prefer: 'return=representation' } }); const d = await appel(cfg, `/rest/v1/${t}?${k}=eq.${l[k]}`, { qui, methode: 'DELETE', entetes: { Prefer: 'return=representation' } });
      o.tables[t] = { ...(o.tables[t] || {}), modif: m.status + ' lignes=' + (Array.isArray(m.data) ? m.data.length : '-'), suppr: d.status + ' lignes=' + (Array.isArray(d.data) ? d.data.length : '-') }; }
    for (const [n, b] of Object.entries(rpcs(qui))) { const x = await appel(cfg, '/rest/v1/rpc/' + n, { qui, methode: 'POST', corps: b }); o.rpc[n] = x.status + ' ' + (x.data && typeof x.data === 'object' ? String(x.data.message || x.data.code || JSON.stringify(x.data).slice(0, 60)) : String(x.data).slice(0, 40)); }
    return o; };
  const t = {}; t.avant = await triees(); t.visiteur = await ecritures('anonyme'); t.intrus = await ecritures(J.intrus.jeton); t.apres = await triees();
  t.tables_changees = tables.filter((k) => JSON.stringify(t.avant[k]) !== JSON.stringify(t.apres[k]));
  r.ecrire('CT-44-ecritures-bien-formees.json', t);
  console.log('CHANGEES', JSON.stringify(t.tables_changees)); console.log('VISITEUR', JSON.stringify(t.visiteur).slice(0, 3800)); console.log('INTRUS', JSON.stringify(t.intrus).slice(0, 3800));
  for (const k of t.tables_changees) console.log('DIFF', k, JSON.stringify(t.avant[k]), JSON.stringify(t.apres[k]));
  console.log('RESTAURATION', L.restaurer('JRF-lot9-ct44b.json'));
})().catch((e) => { console.log('EXC', e.stack.slice(0, 900)); });
