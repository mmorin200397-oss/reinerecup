// Accès au projet Supabase de DEV depuis Node (tests et outils), par fetch, sans bibliothèque (DC-18).
// Refuse toute autre adresse : les vraies données ne servent jamais aux tests (CLAUDE.md, RD-12).
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const URL_DEV = 'https://lpfahmedmotrgrfxqlnh.supabase.co';
const FICHIER_ENV = path.join(RACINE, '.env');

function lireEnv() {
  if (!fs.existsSync(FICHIER_ENV)) return {};
  const env = {};
  for (const l of fs.readFileSync(FICHIER_ENV, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(l.trim());
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

// Ajoute ou remplace des clés dans .env, sans toucher au reste.
function ecrireEnv(valeurs) {
  let texte = fs.existsSync(FICHIER_ENV) ? fs.readFileSync(FICHIER_ENV, 'utf8') : '';
  for (const [k, v] of Object.entries(valeurs)) {
    const re = new RegExp(`^${k}=.*$`, 'm');
    texte = re.test(texte) ? texte.replace(re, `${k}=${v}`) : `${texte.replace(/\n?$/, '\n')}${k}=${v}\n`;
  }
  fs.writeFileSync(FICHIER_ENV, texte);
}

function clePublique() {
  const t = fs.readFileSync(path.join(RACINE, 'docs', 'js', 'config.js'), 'utf8');
  // La page servie aux tests (127.0.0.1) lit config.js : elle doit y viser le dev, jamais l'instance réelle (DC-100).
  const window = {};
  require('node:vm').runInNewContext(t, { window, location: { hostname: '127.0.0.1' } });
  const url = window.CONFIG && window.CONFIG.supabaseUrl;
  if (!url || url.replace(/\/$/, '') !== URL_DEV) throw new Error(`Refus : docs/js/config.js vise ${url} en local, pas le projet de dev ${URL_DEV}`);
  return window.CONFIG.clePublique;
}

// Configuration du dev, ou { raison } si elle manque. Lève une erreur si .env vise une autre instance.
function configDev({ comptes = true } = {}) {
  const env = lireEnv();
  if (!env.SUPABASE_URL) return { raison: '.env absent ou sans SUPABASE_URL' };
  if (env.SUPABASE_URL.replace(/\/$/, '') !== URL_DEV) {
    throw new Error(`Refus : .env vise ${env.SUPABASE_URL}, pas le projet de dev ${URL_DEV}`);
  }
  if (!env.SUPABASE_CLE_SECRETE) return { raison: 'clé secrète absente de .env' };
  const cfg = { url: URL_DEV, publique: clePublique(), secrete: env.SUPABASE_CLE_SECRETE, comptes: {} };
  if (comptes) {
    for (const nom of ['LYS', 'LEA', 'INTRUS']) {
      if (!env[`${nom}_TEST_MAIL`] || !env[`${nom}_TEST_MDP`]) return { raison: 'comptes de test absents (lancer node outils/comptes.js)' };
      cfg.comptes[nom.toLowerCase()] = { mail: env[`${nom}_TEST_MAIL`], mdp: env[`${nom}_TEST_MDP`] };
    }
  }
  return cfg;
}

// Appel HTTP : qui = 'anonyme' | 'secret' | jeton d'un compte connecté.
async function appel(cfg, chemin, { qui = 'anonyme', methode = 'GET', corps, entetes = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...entetes };
  if (qui === 'secret') h.apikey = cfg.secrete;
  else {
    h.apikey = cfg.publique;
    if (qui !== 'anonyme') h.Authorization = `Bearer ${qui}`;
  }
  const r = await fetch(cfg.url + chemin, { method: methode, headers: h, body: corps === undefined ? undefined : JSON.stringify(corps) });
  const texte = await r.text();
  let data = null;
  try { data = texte ? JSON.parse(texte) : null; } catch { data = texte; }
  return { status: r.status, data };
}

async function connecter(cfg, compte) {
  const r = await appel(cfg, '/auth/v1/token?grant_type=password', { methode: 'POST', corps: { email: compte.mail, password: compte.mdp } });
  if (r.status !== 200) throw new Error(`Connexion impossible pour ${compte.mail} : ${r.status} ${JSON.stringify(r.data)}`);
  return { jeton: r.data.access_token, id: r.data.user.id };
}

module.exports = { URL_DEV, lireEnv, ecrireEnv, configDev, appel, connecter };
