// Sauvegarde et restauration (tranche 8, US-13.2, CONCEPTION.md DC-85 à DC-88 et DC-94).
// Fonctions pures (testées sans réseau) et lecture d'une instance par l'API REST avec la clé secrète.
// La clé secrète n'est jamais écrite ni affichée ici.
const crypto = require('node:crypto');

// Ordre des clés étrangères : on insère dans cet ordre (profils jamais réécrits).
const TABLES = [
  { nom: 'profils', cle: ['id'] },
  { nom: 'categories', cle: ['id'], identite: true },
  { nom: 'sous_categories', cle: ['id'], identite: true },
  { nom: 'marques', cle: ['id'], identite: true },
  { nom: 'marques_categories', cle: ['marque_id', 'categorie_id'] },
  { nom: 'achats', cle: ['id'], dates: ['cree_le', 'modifie_le'] },
  { nom: 'envois', cle: ['id'], dates: ['cree_le'] },
  { nom: 'articles', cle: ['id'], dates: ['cree_le', 'modifie_le'] },
  { nom: 'sorties', cle: ['id'], dates: ['cree_le', 'modifie_le'] },
  { nom: 'reglements', cle: ['id'], dates: ['cree_le'] },
  { nom: 'ids_supprimes', cle: ['id'], dates: ['supprime_le'] },
];
// Ordre des suppressions (DC-88) : les lignes qui en désignent d'autres d'abord ; profils jamais.
const SUPPRESSIONS = ['sorties', 'articles', 'envois', 'achats', 'reglements', 'marques_categories', 'sous_categories', 'marques', 'categories', 'ids_supprimes'];
const PERSONNES = ['paye_par', 'cree_par', 'modifie_par', 'encaisse_par', 'de', 'a'];
const FORMAT = 1;
const IDENT = /^[a-z_][a-z0-9_]*$/;

function verifier(s) {
  if (!s || typeof s !== 'object' || !s.tables || typeof s.tables !== 'object') throw new Error('Fichier de sauvegarde illisible');
  if (s.format !== FORMAT) throw new Error(`Format de sauvegarde inconnu (${s.format}) : seul le format ${FORMAT} est lu`);
  if (s.instance !== 'dev' && s.instance !== 'reel') throw new Error(`Instance inconnue dans la sauvegarde : ${s.instance}`);
  if (typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(s.date)) {
    throw new Error('Date de sauvegarde illisible');
  }
  for (const t of TABLES) {
    if (!Array.isArray(s.tables[t.nom])) throw new Error(`Sauvegarde incomplète : table ${t.nom} manquante`);
    for (const ligne of s.tables[t.nom]) {
      if (!ligne || typeof ligne !== 'object' || Array.isArray(ligne)) throw new Error(`Sauvegarde abîmée : ligne illisible dans ${t.nom}`);
      for (const c of Object.keys(ligne)) if (!IDENT.test(c)) throw new Error(`Sauvegarde abîmée : colonne « ${c} » dans ${t.nom}`);
    }
  }
}

const aleaParDefaut = () => crypto.randomBytes(6).toString('hex');

// Étiquette $<prefixe><tirage>$ absente du texte (RD-1) : un texte saisi ne peut jamais fermer un bloc.
function etiquette(prefixe, texte, alea) {
  for (;;) {
    const e = `$${prefixe}${alea()}$`;
    if (/^\$[a-z0-9_]+\$$/i.test(e) && !texte.includes(e)) return e;
  }
}

function colonnes(lignes) {
  const c = new Set();
  for (const l of lignes) for (const k of Object.keys(l)) c.add(k);
  return [...c];
}

// SQL qui remplace toutes les données par celles de la sauvegarde, en un seul bloc do (tout ou rien, DC-88).
function sqlRestauration(s, { alea = aleaParDefaut, ecraserRecent = false } = {}) {
  if (!s || typeof s !== 'object') throw new Error('Fichier de sauvegarde illisible');
  verifier(s);
  const donnees = {};
  for (const t of TABLES) donnees[t.nom] = s.tables[t.nom];
  const json = JSON.stringify(donnees);
  const ext = etiquette('r_', json, alea);
  const int = etiquette('d_', json, alea);
  const quand = `'${s.date}'::timestamptz`;
  const l = [];
  l.push(`-- Restauration de la sauvegarde de l'instance ${s.instance}, faite le ${s.date}.`);
  l.push('-- Remplace toutes les données (achats, articles, ventes, règlements, listes) par celles de la sauvegarde, en une seule fois : tout ou rien.');
  l.push('-- Sur le réel : fais une sauvegarde du réel juste avant (node outils/sauvegarde.js --reel). Les comptes ne sont pas touchés.');
  l.push(`do ${ext}`);
  l.push('declare');
  l.push(`  d jsonb := ${int}${json}${int}::jsonb;`);
  l.push('  manque text;');
  l.push('  inconnues text;');
  l.push('begin');
  // Bonne base (S-2, DC-96) : la base doit porter le marqueur de la sauvegarde ; sans marqueur, ou un autre, tout s'arrête.
  l.push(`  if not exists (select 1 from public.instance where nature = '${s.instance}') then raise exception 'Cette base n''est pas marquée « ${s.instance} » : restauration refusée, rien n''a changé'; end if;`);
  // Bonne base (relecture M1, gardée en plus) : seul le projet de dev porte dev_executer_sql ; le SQL collé ailleurs s'arrête avant tout.
  l.push(s.instance === 'dev'
    ? "  if to_regproc('public.dev_executer_sql') is null then raise exception 'Sauvegarde du dev : refusée hors du projet de dev'; end if;"
    : "  if to_regproc('public.dev_executer_sql') is not null then raise exception 'Sauvegarde du réel : refusée sur le projet de dev'; end if;");
  if (!ecraserRecent) {
    const conds = [];
    for (const t of TABLES) for (const c of t.dates || []) conds.push(`exists (select 1 from public.${t.nom} where ${c} > ${quand})`);
    // Listes (relecture m1) : un identifiant plus grand que le plus grand de la sauvegarde = ajouté depuis.
    for (const t of TABLES) {
      if (!t.identite) continue;
      const max = donnees[t.nom].reduce((m, x) => Math.max(m, Number(x.id) || 0), 0);
      conds.push(`exists (select 1 from public.${t.nom} where id > ${max})`);
    }
    l.push(`  if ${conds.join('\n     or ')} then`);
    l.push("    raise exception 'Des saisies sont plus récentes que la sauvegarde : fais d''abord une sauvegarde, puis relance avec --ecraser-recent';");
    l.push('  end if;');
  }
  // Colonnes : une clé du JSON inconnue de la table arrête tout (RD-5).
  l.push("  select string_agg(distinct e.t || '.' || k.k, ', ') into inconnues");
  l.push('  from jsonb_each(d) as e(t, lignes), jsonb_array_elements(e.lignes) as x(r), jsonb_object_keys(x.r) as k(k)');
  l.push("  where not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = e.t and c.column_name = k.k);");
  l.push("  if inconnues is not null then raise exception 'Colonnes inconnues de la base : %', inconnues; end if;");
  // Prénoms : chaque personne de la sauvegarde doit avoir son compte ici.
  l.push("  select string_agg(x->>'prenom', ', ') into manque from jsonb_array_elements(d->'profils') x");
  l.push("  where not exists (select 1 from public.profils p where p.prenom = x->>'prenom');");
  l.push("  if manque is not null then raise exception 'Crée d''abord les comptes de %', manque; end if;");
  l.push('  drop table if exists _p;');
  l.push('  create temp table _p (ancien uuid, nouveau uuid) on commit drop;');
  l.push("  insert into _p select (x->>'id')::uuid, p.id from jsonb_array_elements(d->'profils') x join public.profils p on p.prenom = x->>'prenom';");
  for (const t of SUPPRESSIONS) l.push(`  delete from public.${t} where true;`);
  for (const t of TABLES) {
    if (t.nom === 'profils' || !donnees[t.nom].length) continue;
    const cols = colonnes(donnees[t.nom]);
    const val = cols.map((c) => (PERSONNES.includes(c) ? `(select nouveau from _p where ancien = r.${c})` : `r.${c}`));
    l.push(`  insert into public.${t.nom} (${cols.join(', ')})${t.identite ? ' overriding system value' : ''}`);
    l.push(`    select ${val.join(', ')} from jsonb_populate_recordset(null::public.${t.nom}, d->'${t.nom}') r;`);
  }
  for (const t of TABLES) {
    if (!t.identite) continue;
    l.push(`  perform setval(pg_get_serial_sequence('public.${t.nom}', 'id'), coalesce((select max(id) from public.${t.nom}), 0) + 1, false);`);
  }
  l.push('end');
  l.push(`${ext};`);
  return `${l.join('\n')}\n`;
}

// Liens d'une table vers une autre (clés étrangères du schéma, hors profils) : vérifiés avant d'écrire une sauvegarde.
const LIENS = [
  ['sous_categories', 'categorie_id', 'categories'], ['marques_categories', 'marque_id', 'marques'], ['marques_categories', 'categorie_id', 'categories'],
  ['envois', 'achat_id', 'achats'], ['articles', 'achat_id', 'achats'], ['articles', 'envoi_id', 'envois'], ['articles', 'categorie_id', 'categories'],
  ['articles', 'sous_categorie_id', 'sous_categories'], ['articles', 'marque_id', 'marques'], ['sorties', 'article_id', 'articles'],
];
// Clés uniques et liens entiers (relecture m2) : une sauvegarde qui ne se restaurerait pas est refusée tout de suite.
function coherence(s) {
  const ids = {};
  for (const t of TABLES) {
    const vues = new Set();
    for (const x of s.tables[t.nom]) {
      const k = t.cle.map((c) => x[c]).join('|');
      if (vues.has(k)) throw Object.assign(new Error(`Sauvegarde incohérente : ${t.nom}, clé ${k} en double`), { relire: true });
      vues.add(k);
    }
    ids[t.nom] = vues;
  }
  for (const [t, col, cible] of LIENS) {
    for (const x of s.tables[t]) {
      if (x[col] != null && !ids[cible].has(String(x[col]))) {
        throw Object.assign(new Error(`Sauvegarde incohérente : ${t}.${col} = ${x[col]} absent de ${cible}`), { relire: true });
      }
    }
  }
}

// Les vraies données ne vont jamais sur le dev (règle absolue, RD-2).
function verifierPourDev(s, urlDev) {
  if (!s || s.instance !== 'dev') throw new Error("Refus : cette sauvegarde vient de l'instance réelle ; elle ne se restaure jamais sur le dev");
  const sans = (u) => String(u || '').replace(/\/$/, '');
  if (sans(s.url) !== sans(urlDev)) throw new Error(`Refus : cette sauvegarde vient de ${s.url}, pas du projet de dev`);
}

const deux = (n) => String(n).padStart(2, '0');
function nomSauvegarde(instance, d) {
  return `${instance}-${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}${deux(d.getMinutes())}${deux(d.getSeconds())}.json`;
}

const somme = (lignes, f) => lignes.reduce((t, x) => t + (Number(f(x)) || 0), 0);
function chiffres(s) {
  const lignes = {};
  for (const t of TABLES) lignes[t.nom] = (s.tables[t.nom] || []).length;
  const ventes = (s.tables.sorties || []).filter((x) => x.motif === 'vendu');
  return {
    lignes,
    paye: somme(s.tables.achats || [], (x) => x.prix_centimes),
    ventes: somme(ventes, (x) => x.prix_centimes),
    frais: somme(ventes, (x) => x.frais_centimes),
    reglements: somme(s.tables.reglements || [], (x) => x.montant_centimes),
  };
}

// JSON stable : clés triées, pour comparer deux lignes sans tenir compte de l'ordre des colonnes.
function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

// Écarts entre deux sauvegardes, table par table ; [] si elles sont égales.
function comparer(a, b) {
  const ecarts = [];
  for (const t of TABLES) {
    const cle = (x) => t.cle.map((c) => x[c]).join('|');
    const ma = new Map((a.tables[t.nom] || []).map((x) => [cle(x), stable(x)]));
    const mb = new Map((b.tables[t.nom] || []).map((x) => [cle(x), stable(x)]));
    if (ma.size !== mb.size) ecarts.push(`${t.nom} : ${ma.size} lignes contre ${mb.size}`);
    let n = 0;
    for (const [k, v] of ma) {
      if (mb.get(k) !== v && n++ < 5) ecarts.push(`${t.nom} : ligne ${k} ${mb.has(k) ? 'différente' : 'absente'}`);
    }
    for (const k of mb.keys()) if (!ma.has(k) && n++ < 5) ecarts.push(`${t.nom} : ligne ${k} en trop`);
  }
  return ecarts;
}

// Copie de la sauvegarde avec d'autres identifiants de profils, mêmes prénoms (RD-8).
function changerIdsProfils(s, nouvelId = () => crypto.randomUUID()) {
  const c = JSON.parse(JSON.stringify(s));
  const corr = new Map();
  for (const p of c.tables.profils) { const n = nouvelId(); corr.set(p.id, n); p.id = n; }
  for (const t of TABLES) {
    if (t.nom === 'profils') continue;
    for (const x of c.tables[t.nom]) for (const col of PERSONNES) if (x[col] && corr.has(x[col])) x[col] = corr.get(x[col]);
  }
  return c;
}

// Lecture complète d'une instance, table par table, par pages de 1 000 enchaînées sur la clé (relecture m2 : une ligne
// ajoutée ou supprimée entre deux pages ne fait ni sauter ni doubler une ligne) ; refuse si le compte diffère (RD-6).
// Date de la sauvegarde = heure du serveur avant la première lecture (relecture m1 : l'horloge du PC n'entre pas en jeu).
async function lireUneFois({ url, cle }, instance) {
  const base = String(url).replace(/\/$/, '');
  const tables = {};
  let date = null;
  for (const t of TABLES) {
    const simple = t.cle.length === 1;
    const ordre = t.cle.map((c) => `${c}.asc`).join(',');
    const lignes = [];
    let total = null;
    for (let debut = 0; ; debut += 1000) {
      const dernier = lignes.length ? lignes[lignes.length - 1] : null;
      const suite = simple ? (dernier ? `&${t.cle[0]}=gt.${encodeURIComponent(dernier[t.cle[0]])}` : '') : `&offset=${debut}`;
      const r = await fetch(`${base}/rest/v1/${t.nom}?select=*&order=${ordre}${suite}&limit=1000`, {
        headers: { apikey: cle, Prefer: 'count=exact' },
      });
      if (!date) {
        const d = new Date(r.headers.get('date') || '');
        if (Number.isNaN(d.getTime())) throw new Error('Heure du serveur absente de la réponse : sauvegarde arrêtée');
        date = d;
      }
      const texte = await r.text();
      if (!r.ok) throw new Error(`Lecture de ${t.nom} impossible : ${r.status} ${texte.slice(0, 200)}`);
      const page = JSON.parse(texte);
      const plage = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
      if (plage && !dernier) total = Number(plage[1]);
      lignes.push(...page);
      if (page.length < 1000) break;
    }
    if (total === null || total !== lignes.length) {
      const e = new Error(`Lecture de ${t.nom} incomplète : ${lignes.length} lignes lues, ${total} en base`);
      e.relire = true;
      throw e;
    }
    tables[t.nom] = lignes;
  }
  return { format: FORMAT, instance, url: base, date: date.toISOString(), tables };
}

// Les tables sont lues l'une après l'autre : une saisie pendant la lecture peut laisser un lien cassé ou un compte faux.
// On relit alors toute la base (3 lectures au plus) ; une panne du serveur, elle, arrête tout de suite.
async function lireInstance(acces, instance, { lire = lireUneFois, essais = 3, pause = 2000 } = {}) {
  for (let essai = 1; ; essai++) {
    let raison;
    try {
      const s = await lire(acces, instance);
      coherence(s);
      return s;
    } catch (e) {
      if (!e.relire) throw e;
      raison = e.message;
    }
    if (essai >= essais) throw new Error(`${raison} (${essais} lectures) : relance la sauvegarde quand personne ne saisit`);
    await new Promise((ok) => setTimeout(ok, pause));
  }
}

module.exports = { TABLES, PERSONNES, FORMAT, verifier, coherence, sqlRestauration, verifierPourDev, nomSauvegarde, chiffres, comparer, changerIdsProfils, lireInstance };
