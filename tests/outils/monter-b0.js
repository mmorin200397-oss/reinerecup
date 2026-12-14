#!/usr/bin/env node
// Monte l'état B0 sur le DEV : aucune saisie (achats, articles, sorties, règlements, lieux), listes = annexe A de SPEC.md.
// Usage : node tests/outils/monter-b0.js          (compare seulement : dit ce qui diffère)
//         node tests/outils/monter-b0.js --appliquer   (vide les saisies, retire les entrées hors annexe, démasque)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { configDev, appel } = require('../supabase-dev.js');

const cfg = configDev();
if (cfg.raison) throw new Error(cfg.raison);
const appliquer = process.argv.includes('--appliquer');
const q = (chemin, o = {}) => appel(cfg, chemin, { qui: 'secret', ...o });

function annexeA() {
  const t = fs.readFileSync(path.join(__dirname, '..', '..', 'SPEC.md'), 'utf8');
  const bloc = t.slice(t.indexOf('## Annexe A'));
  const lignes = bloc.split(/\r?\n/).filter((l) => l.startsWith('|') && !/^\|[-| ]+\|$/.test(l)).slice(1);
  return lignes.map((l) => {
    const [c, s, m] = l.split('|').slice(1, 4).map((x) => x.replace(/\*\*/g, '').trim());
    return { cat: c, sous: s.split(/,\s*/).filter(Boolean), marques: m.split(/,\s*/).filter(Boolean) };
  });
}

(async () => {
  const A = annexeA();
  const attCat = new Set(A.map((x) => x.cat));
  const attSous = new Set(A.flatMap((x) => x.sous.map((s) => `${x.cat}/${s}`)));
  const attMarques = new Set(A.flatMap((x) => x.marques));
  const cats = (await q('/rest/v1/categories?select=*')).data;
  const sous = (await q('/rest/v1/sous_categories?select=*')).data;
  const marques = (await q('/rest/v1/marques?select=*')).data;
  const nomCat = new Map(cats.map((c) => [c.id, c.nom]));
  const hors = {
    categories: cats.filter((c) => !attCat.has(c.nom)),
    sous: sous.filter((s) => !attSous.has(`${nomCat.get(s.categorie_id)}/${s.nom}`)),
    marques: marques.filter((m) => !attMarques.has(m.nom)),
  };
  const manque = {
    categories: [...attCat].filter((n) => !cats.some((c) => c.nom === n)),
    sous: [...attSous].filter((k) => !sous.some((s) => `${nomCat.get(s.categorie_id)}/${s.nom}` === k)),
    marques: [...attMarques].filter((n) => !marques.some((m) => m.nom === n)),
  };
  const masques = [...cats, ...sous, ...marques].filter((x) => x.masque).length;
  console.log(`Annexe A : ${attCat.size} catégories, ${attSous.size} sous-catégories, ${attMarques.size} marques (noms distincts)`);
  console.log(`Base     : ${cats.length} / ${sous.length} / ${marques.length} ; masquées : ${masques}`);
  console.log('Hors annexe :', JSON.stringify({ c: hors.categories.map((x) => x.nom), s: hors.sous.map((x) => x.nom), m: hors.marques.map((x) => x.nom) }));
  console.log('Manquantes  :', JSON.stringify(manque));
  if (!appliquer) return;

  // Saisies : ordre des clés étrangères (sorties, règlements, articles, envois, achats), puis lieux.
  for (const t of ['sorties', 'reglements', 'articles', 'envois', 'achats', 'lieux']) {
    const cle = { sorties: 'article_id', reglements: 'id', articles: 'id', envois: 'achat_id', achats: 'id', lieux: 'lieu' }[t];
    const r = await q(`/rest/v1/${t}?${cle}=not.is.null`, { methode: 'DELETE' });
    console.log(`vidage ${t} : ${r.status}`, r.status >= 300 ? JSON.stringify(r.data).slice(0, 150) : '');
  }
  const echecs = [];
  const sup = async (t, cond) => { const r = await q('/rest/v1/' + t + '?' + cond, { methode: 'DELETE' }); if (r.status >= 300) echecs.push(t + ' ' + cond + ' : ' + r.status + ' ' + JSON.stringify(r.data).slice(0, 120)); };
  for (const x of hors.marques) await sup('marques_categories', 'marque_id=eq.' + x.id);
  for (const x of hors.categories) await sup('marques_categories', 'categorie_id=eq.' + x.id);
  for (const x of hors.sous) await sup('sous_categories', 'id=eq.' + x.id);
  for (const x of hors.categories) await sup('sous_categories', 'categorie_id=eq.' + x.id);
  for (const x of hors.marques) await sup('marques', 'id=eq.' + x.id);
  for (const x of hors.categories) await sup('categories', 'id=eq.' + x.id);
  if (echecs.length) console.log('échecs :', echecs.slice(0, 5).join(' | '));
  for (const t of ['categories', 'sous_categories', 'marques']) await q(`/rest/v1/${t}?masque=eq.true`, { methode: 'PATCH', corps: { masque: false } });
  for (const t of ['achats', 'articles', 'sorties', 'reglements', 'envois', 'lieux', 'ids_supprimes']) {
    const r = await q(`/rest/v1/${t}?select=*`, { entetes: { Range: '0-0', Prefer: 'count=exact' } });
    console.log(`après : ${t} = ${r.data.length}+ (statut ${r.status})`);
  }
})();
