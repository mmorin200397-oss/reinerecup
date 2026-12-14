const { configDev } = require('../supabase-dev.js');
(async () => {
  const cfg = configDev();
  const r = await fetch(cfg.url + '/rest/v1/', { headers: { apikey: cfg.secrete, Authorization: 'Bearer ' + cfg.secrete } });
  const o = await r.json();
  console.log(r.status, Object.keys(o.paths || {}).join(' '));
  for (const k of ['sorties', 'articles', 'achats', 'reglements', 'lieux', 'profils']) {
    const d = o.definitions && o.definitions[k];
    if (d) console.log(k, JSON.stringify(Object.fromEntries(Object.entries(d.properties).map(([n, p]) => [n, p.format + (p.default ? ' def=' + p.default : '')])), null), 'req=' + (d.required || []));
  }
  for (const [p, v] of Object.entries(o.paths)) if (p.startsWith('/rpc/')) console.log(p, JSON.stringify(v.post.parameters.map((x) => x.schema || x)).slice(0, 400));
})();
