// Fonctions pures : coûts, montants, noms de liste, dates, échappement (DC-14, DC-16, DC-19).
// Chargé par la page (objet global Calculs) et par les tests Node (module.exports).
(function (racine) {
  'use strict';

  const PLAFOND_CENTIMES = 10000000; // 100 000 €

  // Répartit prix_centimes sur n articles ; les centimes restants vont aux premiers.
  function repartirCout(prixCentimes, n) {
    if (n <= 0) return [];
    const base = Math.floor(prixCentimes / n);
    const reste = prixCentimes - base * n;
    return Array.from({ length: n }, (_, k) => base + (k < reste ? 1 : 0));
  }

  function comparer(a, b) {
    if (a.rang !== b.rang) return a.rang - b.rang;
    if (a.cree_le !== b.cree_le) return a.cree_le < b.cree_le ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  // Coût de chaque article d'un lot : { id: centimes }.
  function coutsDesArticles(prixCentimes, articles) {
    const tries = [...articles].sort(comparer);
    const couts = repartirCout(prixCentimes, tries.length);
    const res = {};
    tries.forEach((a, k) => { res[a.id] = couts[k]; });
    return res;
  }

  // Lit un prix tapé (« 12,50 » ou « 12.50 ») sur la chaîne, sans calcul à virgule.
  function lireMontant(texte) {
    let t = String(texte == null ? '' : texte).trim();
    if (t === '') return { erreur: 'Indique un prix' };
    if (t.startsWith('-')) return { erreur: 'Le prix ne peut pas être négatif' };
    // Espace des milliers (ordinaire, insécable, fine insécable) : seulement par groupes de 3 chiffres.
    if (/^\d{1,3}([   ]\d{3})+([.,]\d*)?$/.test(t)) t = t.replace(/[   ]/g, '');
    const m = /^(\d*)(?:[.,](\d+))?$/.exec(t);
    if (!m || (m[1] === '' && m[2] === undefined)) return { erreur: 'Prix illisible : tape par exemple 12,50' };
    if (m[2] !== undefined && m[2].length > 2) return { erreur: 'Pas plus de deux chiffres après la virgule' };
    const euros = m[1] === '' ? 0 : Number(m[1]);
    const cts = m[2] === undefined ? 0 : Number(m[2].padEnd(2, '0'));
    const centimes = euros * 100 + cts;
    if (!Number.isSafeInteger(centimes) || centimes > PLAFOND_CENTIMES) return { erreur: 'Le prix ne peut pas dépasser 100 000 €' };
    return { centimes };
  }

  function formatMontant(centimes) {
    const euros = Math.floor(centimes / 100);
    const cts = String(centimes % 100).padStart(2, '0');
    const milliers = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${milliers},${cts} €`;
  }

  function formatDate(iso) {
    const [a, m, j] = String(iso).split('-');
    return `${j}/${m}/${a}`;
  }

  // Date du jour du téléphone (heure locale), au format AAAA-MM-JJ.
  function dateDuJour(d) {
    d = d || new Date();
    const p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  // Même règle que cle_nom() en base (DC-13) : sert aux suggestions de la page.
  function cleNom(nom) {
    return String(nom == null ? '' : nom)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[’‘ʼ]/g, "'")
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function echapper(texte) {
    return String(texte == null ? '' : texte)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // UUID v4 ; repli sur getRandomValues quand randomUUID manque (iOS < 15.4).
  function nouvelId(cr) {
    cr = cr || racine.crypto;
    if (typeof cr.randomUUID === 'function') return cr.randomUUID();
    const o = cr.getRandomValues(new Uint8Array(16));
    o[6] = (o[6] & 0x0f) | 0x40;
    o[8] = (o[8] & 0x3f) | 0x80;
    const h = [...o].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  const Calculs = { repartirCout, coutsDesArticles, lireMontant, formatMontant, formatDate, dateDuJour, cleNom, echapper, nouvelId, PLAFOND_CENTIMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = Calculs;
  else racine.Calculs = Calculs;
})(typeof window !== 'undefined' ? window : globalThis);
