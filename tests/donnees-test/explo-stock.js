const r = require('../outils/recette.js');
(async () => {
  const o = await r.ouvrir({ compte: 'lys' });
  const p = o.page;
  await p.getByRole('button', { name: /^Stock$/ }).click(); await p.waitForTimeout(3000);
  const champs = () => p.evaluate(() => [...document.querySelectorAll('input,select,textarea,button')].filter((e) => e.offsetParent).map((e) => `${e.tagName.toLowerCase()}[${e.name || e.id || ''}|${e.type || ''}]${(e.innerText || e.placeholder || e.getAttribute('aria-label') || '').slice(0, 30)}`).join('  '));
  console.log('TEXTE1', (await p.evaluate(() => document.body.innerText)).slice(0, 1500));
  console.log('CHAMPS1', await champs());
  const t = p.getByText(/Lucky Luke/).first();
  console.log('lucky visible?', await t.count());
  if (await t.count()) { await t.click(); await p.waitForTimeout(800);
    console.log('TEXTE2', (await p.evaluate(() => document.body.innerText)).slice(0, 1500)); console.log('CHAMPS2', await champs()); }
  await o.fermer();
})();
