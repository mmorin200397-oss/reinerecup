'use strict';
// Lot 13b : CT-103 (clé d'administration hors du code et de Git) et CT-105 L1 à L4, L6, L7 (architecture). Lit le dépôt et le .env : n'écrit
// jamais une valeur du .env (noms de variables, nombres et noms de fichiers seulement). Ne contacte aucune adresse.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const r = require('./recette.js');
const { lireEnv } = require('./recette.js').configDev ? require('../supabase-dev.js') : {};
const garde = setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, 170000);
const env = lireEnv(); const valeurs = Object.entries(env).filter(([, v]) => typeof v === 'string' && v.length >= 6);
const masque = (s) => { let t = String(s); for (const [, v] of valeurs) t = t.split(v).join('<valeur du .env>'); return t; };
const git = (args, opt = {}) => { const x = spawnSync('git', args, { cwd: r.RACINE, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000, ...opt }); return { code: x.status, out: x.stdout || '', err: x.stderr || '' }; };
const nomsSecrets = Object.keys(env).filter((k) => /SECRET|MDP|PASS|CLE|KEY|TOKEN/i.test(k));
const R = { CT103: {}, CT105: {} };
// ---- CT-103
R.CT103.L1_variables_du_env = Object.keys(env).map((k) => ({ nom: k, secrete: nomsSecrets.includes(k), renseignee: !!env[k], longueur_ok: String(env[k] || '').length >= 6 }));
R.CT103.L2 = {};
for (const k of Object.keys(env)) {
  const v = String(env[k] || ''); if (v.length < 6) { R.CT103.L2[k] = { ignoree: 'valeur vide ou de moins de 6 caractères, non cherchée' }; continue; }
  const g = git(['grep', '-F', '-l', '-e', v]); const fichiers = g.out.split('\n').filter(Boolean);
  const h = git(['log', '--all', '--oneline', '-S' + v]); const commits = h.out.split('\n').filter(Boolean);
  R.CT103.L2[k] = { secrete: nomsSecrets.includes(k), fichiers_suivis_contenant_la_valeur: fichiers, nb_commits_contenant_la_valeur: commits.length, commits: commits.map((c) => c.slice(0, 7)), code_git_grep: g.code, code_git_log: h.code };
}
R.CT103.L3_check_ignore = git(['check-ignore', '-v', '.env']).out.trim().replace(/\r?\n/g, ' ; ');
R.CT103.L3_env_suivi_par_git = git(['ls-files', '--', '.env']).out.trim() || '(non suivi)';
R.CT103.L3_historique_du_fichier_env = git(['log', '--all', '--oneline', '--', '.env']).out.split('\n').filter(Boolean).length + ' commit(s) touchant un fichier .env';
// L4 : dans docs/ (dossier de travail, y compris non suivi) : valeurs du .env, et tout jeton de type clé (JWT) avec son rôle
const fichiersDocs = []; const parcours = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) parcours(f); else fichiersDocs.push(f); } }; parcours(path.join(r.RACINE, 'docs'));
R.CT103.L4_docs = { fichiers_lus: fichiersDocs.length, valeurs_du_env_trouvees: [], jetons_jwt: [], motifs_cle_secrete: [] };
for (const f of fichiersDocs) {
  if (/\.(png|ico|jpg|webp)$/i.test(f)) continue; const t = fs.readFileSync(f, 'utf8'); const rel = path.relative(r.RACINE, f).replace(/\\/g, '/');
  for (const [k, v] of valeurs) if (t.includes(v)) R.CT103.L4_docs.valeurs_du_env_trouvees.push({ variable: k, secrete: nomsSecrets.includes(k), fichier: rel });
  for (const m of t.matchAll(/eyJ[\w-]{8,}\.([\w-]{8,})\.[\w-]{8,}/g)) { let role = '?'; try { role = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')).role; } catch { /* illisible */ } R.CT103.L4_docs.jetons_jwt.push({ fichier: rel, role }); }
  if (/service_role|sb_secret_|SUPABASE_SERVICE/i.test(t)) R.CT103.L4_docs.motifs_cle_secrete.push(rel);
}
// ---- CT-105
const C = R.CT105;
const l1 = git(['grep', '-n', '-i', '-E', 'https?://', '--', 'docs/index.html']); C.L1_http_dans_index = { code: l1.code, lignes: l1.out.split('\n').filter(Boolean).map((l) => masque(l).slice(0, 220)) };
const l1b = git(['grep', '-n', '-i', '-E', '<script[^>]+src=|<link[^>]+href=', '--', 'docs/index.html', 'docs/installer.html']); C.L1b_scripts_et_feuilles_charges = l1b.out.split('\n').filter(Boolean).map((l) => masque(l).slice(0, 200));
const l1c = git(['grep', '-n', '-i', '-E', 'import[( ].*https?://|fetch\\([\'"`]https?://', '--', 'docs']); C.L1c_chargements_externes_dans_docs = l1c.out.split('\n').filter(Boolean).map((l) => masque(l).slice(0, 200));
const vend = fs.readdirSync(path.join(r.RACINE, 'docs', 'vendor')); C.L2_vendor = vend.map((f) => ({ fichier: f, octets: fs.statSync(path.join(r.RACINE, 'docs', 'vendor', f)).size }));
const tete = fs.readFileSync(path.join(r.RACINE, 'docs', 'vendor', vend[0]), 'utf8'); C.L2_version_lue_dans_la_bibliotheque = [...new Set([...tete.matchAll(/(?:supabase[-\w. ]{0,40})?\bv?(\d+\.\d+\.\d+)\b/gi)].slice(0, 6).map((m) => m[0].slice(0, 60)))];
C.L2_vendor_suivi_par_git = git(['ls-files', 'docs/vendor']).out.split('\n').filter(Boolean);
const l3 = git(['grep', '-l', '-i', '-E', 'chart\\.js|chartjs|d3\\.|d3-|highcharts|plotly|apexcharts|echarts|\\bcanvasjs\\b|google\\.charts|recharts', '--', 'docs']); C.L3_bibliotheque_de_graphiques = { fichiers_qui_en_citent_une: l3.out.split('\n').filter(Boolean), fichiers_docs: git(['ls-files', 'docs']).out.split('\n').filter(Boolean) };
C.L3_svg_dessine_dans_la_page = git(['grep', '-c', '-i', '-E', 'createElementNS|<svg|<circle|<polyline', '--', 'docs/js/appli.js']).out.trim();
C.L4 = { package_json_suivi: git(['ls-files', 'package.json', 'package-lock.json', 'node_modules']).out.split('\n').filter(Boolean), package_json_present_sur_disque: fs.existsSync(path.join(r.RACINE, 'package.json')), node_modules_present: fs.existsSync(path.join(r.RACINE, 'node_modules')) };
if (C.L4.package_json_present_sur_disque) { const pj = JSON.parse(fs.readFileSync(path.join(r.RACINE, 'package.json'), 'utf8')); C.L4.cles = Object.keys(pj); C.L4.dependencies = Object.keys(pj.dependencies || {}); C.L4.devDependencies = Object.keys(pj.devDependencies || {}); C.L4.scripts = Object.keys(pj.scripts || {}); }
C.L5_node_test_help_premiere_ligne = (spawnSync(process.execPath, ['--test', '--help'], { encoding: 'utf8', timeout: 20000 }).stdout || '').split('\n').slice(0, 3).join(' | ').slice(0, 300);
C.L5_fichiers_de_test_auto = fs.readdirSync(path.join(r.RACINE, 'tests', 'auto')).length; C.node = process.version;
const reelEnv = Object.keys(env).filter((k) => /^REEL_/.test(k)); const urlDev = require('../supabase-dev.js').URL_DEV;
C.L6 = { variables_REEL_presentes_dans_env: reelEnv, adresse_dev_dans_env_ou_defaut: !!urlDev, adresse_reelle_presente: !!env.REEL_URL, adresses_differentes: env.REEL_URL ? String(env.REEL_URL).replace(/\/$/, '') !== String(urlDev).replace(/\/$/, '') : 'non vérifiable : REEL_URL absente du .env de ce dossier' };
const l7 = git(['grep', '-n', 'REEL_', '--', 'tests']); C.L7_REEL_dans_tests = l7.out.split('\n').filter(Boolean).map((l) => masque(l).slice(0, 200));
C.L7_REEL_dans_tests_auto = git(['grep', '-c', 'REEL_', '--', 'tests/auto']).out.trim() || '0 fichier';
C.L7_reel_dans_tests_auto_insensible_casse = git(['grep', '-l', '-i', '-E', 'reel', '--', 'tests/auto']).out.split('\n').filter(Boolean);
console.log(r.ecrire('CT-103-resultats.json', R.CT103)); console.log(r.ecrire('CT-105-resultats.json', R.CT105));
console.log(JSON.stringify({ CT103: { secretes: nomsSecrets, L2: Object.fromEntries(Object.entries(R.CT103.L2).map(([k, v]) => [k, v.ignoree ? 'ignorée' : v.fichiers_suivis_contenant_la_valeur.length + ' fichier(s), ' + v.nb_commits_contenant_la_valeur + ' commit(s)'])), L3: R.CT103.L3_check_ignore, suivi: R.CT103.L3_env_suivi_par_git, docs: R.CT103.L4_docs }, CT105: { L1: C.L1_http_dans_index, L1b: C.L1b_scripts_et_feuilles_charges, L1c: C.L1c_chargements_externes_dans_docs, L2: C.L2_vendor, ver: C.L2_version_lue_dans_la_bibliotheque, L3: C.L3_bibliotheque_de_graphiques, svg: C.L3_svg_dessine_dans_la_page, L4: C.L4, L5: C.L5_node_test_help_premiere_ligne, L6: C.L6, L7: C.L7_REEL_dans_tests, L7auto: C.L7_REEL_dans_tests_auto, L7b: C.L7_reel_dans_tests_auto_insensible_casse } }, null, 1).slice(0, 6000));
clearTimeout(garde);
