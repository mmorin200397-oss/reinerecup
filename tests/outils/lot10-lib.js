'use strict';
const L = require('./lot6-lib.js'); const { r, ecran, boutons, attendre, aller, S, cfg } = L;
const champs = (p) => p.evaluate(() => [...document.querySelectorAll('form input,form select,form textarea')].map((e) => `${e.name}=${e.type === 'checkbox' ? e.checked : e.value}`));
const compter = async () => { const o = {}; for (const t of ['achats', 'articles', 'sorties', 'reglements']) { const x = await S(cfg, `/rest/v1/${t}?select=id&limit=5000`); o[t] = Array.isArray(x.data) ? x.data.length : 'HTTP ' + x.status; } return o; };
const MSG = /échou|impossible|réseau|connexion|erreur|sommeil|Réessay|enregistr/i;
const lignesMsg = async (p) => (await ecran(p)).filter((l) => MSG.test(l));
const vide = async (p) => { await p.reload(); await attendre(p, 1500); };
module.exports = { ...L, champs, compter, lignesMsg, MSG, vide };
