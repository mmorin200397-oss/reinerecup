'use strict';
const L = require('./lot6-lib.js');
(async () => {
  const sw = (await L.S(L.cfg, '/rest/v1/')).data; const d = sw.definitions || {}; const out = {};
  for (const [c, v] of Object.entries(sw.paths)) { if (!c.startsWith('/rpc/') || c.startsWith('/rpc/_')) continue;
    const prm = (v.post.parameters || []).find((x) => x.in === 'body'); const pr = prm && prm.schema && prm.schema.properties || {}; out[c.slice(5)] = Object.entries(pr).map(([k, s]) => k + ':' + (s.format || s.type)).join(','); }
  console.log(JSON.stringify(out));
  for (const t of ['categories', 'sous_categories', 'marques', 'marques_categories', 'lieux', 'emplacements', 'reglements']) console.log(t, 'req=', (d[t].required || []).join(','), '| cols=', Object.entries(d[t].properties).map(([k, s]) => k + ':' + (s.format || s.type)).join(','));
  const a1 = (await L.S(L.cfg, '/rest/v1/articles_etat?select=*&limit=1')).data[0]; const a2 = (await L.S(L.cfg, '/rest/v1/articles_etat?select=*&limit=1')).data[0];
  console.log('etat-cols', Object.keys(a1).join(','));
})();
