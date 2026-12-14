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

  const MESSAGES_PRIX = {
    vide: 'Indique un prix', negatif: 'Le prix ne peut pas être négatif',
    illisible: 'Prix illisible : tape par exemple 12,50', plafond: 'Le prix ne peut pas dépasser 100 000 €',
  };
  const MESSAGES_FRAIS = {
    negatif: 'Les frais ne peuvent pas être négatifs',
    illisible: 'Frais illisibles : tape par exemple 2,50', plafond: 'Les frais ne peuvent pas dépasser 100 000 €',
  };

  // Tronc commun : lit un montant tapé (« 12,50 » ou « 12.50 ») sur la chaîne, sans calcul à virgule.
  function lireCentimes(t, msg) {
    if (t.startsWith('-')) return { erreur: msg.negatif };
    // Espace des milliers (ordinaire, insécable, fine insécable) : seulement par groupes de 3 chiffres.
    if (/^\d{1,3}([ \u00a0\u202f]\d{3})+([.,]\d*)?$/.test(t)) t = t.replace(/[ \u00a0\u202f]/g, '');
    const m = /^(\d*)(?:[.,](\d+))?$/.exec(t);
    if (!m || (m[1] === '' && m[2] === undefined)) return { erreur: msg.illisible };
    if (m[2] !== undefined && m[2].length > 2) return { erreur: 'Pas plus de deux chiffres après la virgule' };
    const euros = m[1] === '' ? 0 : Number(m[1]);
    const cts = m[2] === undefined ? 0 : Number(m[2].padEnd(2, '0'));
    const centimes = euros * 100 + cts;
    if (!Number.isSafeInteger(centimes) || centimes > PLAFOND_CENTIMES) return { erreur: msg.plafond };
    return { centimes };
  }

  function lireMontant(texte) {
    const t = String(texte == null ? '' : texte).trim();
    if (t === '') return { erreur: MESSAGES_PRIX.vide };
    return lireCentimes(t, MESSAGES_PRIX);
  }

  // Prix des lignes d'un achat (US-2.9, choix 66) : prix d'un article, facultatif (vide = null).
  // total = somme prix × quantité quand toutes les lignes (au moins une) ont un prix et une quantité lisible, sinon null.
  function prixDesLignes(lignes) {
    const prix = [];
    let total = lignes.length ? 0 : null;
    for (const l of lignes) {
      const t = String(l.prix == null ? '' : l.prix).trim();
      if (t === '') { prix.push(null); total = null; continue; }
      const lu = lireCentimes(t, MESSAGES_PRIX);
      if (lu.erreur) return { erreur: `Prix de l'article : ${lu.erreur.charAt(0).toLowerCase()}${lu.erreur.slice(1)}` };
      prix.push(lu.centimes);
      const q = Number(String(l.quantite == null ? '' : l.quantite).trim() || NaN);
      if (total !== null) total = Number.isInteger(q) && q >= 1 ? total + lu.centimes * q : null;
    }
    return { prix, total };
  }

  // Frais d'une vente (DC-35) : vide = 0 €.
  function lireFrais(texte) {
    const t = String(texte == null ? '' : texte).trim();
    if (t === '') return { centimes: 0 };
    return lireCentimes(t, MESSAGES_FRAIS);
  }

  // Texte trop long : refusé avec un message, jamais coupé en silence (choix 13, ANO-2 de la recette V1).
  // Compté en caractères comme char_length() de la base (un émoji vaut un), sur le texte sans espaces autour ;
  // nom : espaces répétés comptés pour un, comme le nettoyage des noms de liste en base (DC-13).
  function messageLongueur(libelle, texte, max, nom) {
    let t = String(texte == null ? '' : texte).trim();
    if (nom) t = t.replace(/\s+/g, ' ');
    const n = [...t].length;
    if (n <= max) return '';
    const milliers = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${libelle} ne peut pas dépasser ${milliers(max)} caractères (il en a ${milliers(n)})`;
  }

  function formatMontant(centimes) {
    if (centimes < 0) return '-' + formatMontant(-centimes);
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

  // Lettres que unaccent() réécrit en base et que NFD ne décompose pas (relecture R-5).
  const LIGATURES = { œ: 'oe', Œ: 'OE', æ: 'ae', Æ: 'AE', ß: 'ss', ø: 'o', Ø: 'O', ł: 'l', Ł: 'L' };
  // Même règle que cle_nom() en base (DC-13) : sert aux suggestions de la page.
  function cleNom(nom) {
    return String(nom == null ? '' : nom)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[’‘ʼ]/g, "'")
      .replace(/[œŒæÆßøØłŁ]/g, (c) => LIGATURES[c])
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

  // ---------- Tranche 2 : stock et ventes (DC-35) ----------

  // Jours de calendrier entre deux dates AAAA-MM-JJ, comptés en UTC (sans effet d'heure d'été).
  function joursEnStock(dateAchat, aujourdhui) {
    const jour = (iso) => { const [a, m, j] = String(iso).split('-').map(Number); return Date.UTC(a, m - 1, j); };
    return Math.max(0, Math.round((jour(aujourdhui) - jour(dateAchat)) / 86400000));
  }

  function texteJours(n) { return `${n} ${n > 1 ? 'jours' : 'jour'}`; }

  function benefice(prix, frais, cout) { return prix - frais - cout; }

  function filtreActif(f) {
    return Boolean(f && (f.categorie || f.sousCategorie || f.marque || String(f.texte || '').trim()));
  }

  // Filtres faits dans la page ; le texte est cherché par inclusion, jamais en expression régulière.
  function filtrerStock(articles, f) {
    f = f || {};
    const mots = cleNom(f.texte).split(' ').filter(Boolean);
    return articles.filter((a) => {
      if (f.categorie && a.categorie_id !== f.categorie) return false;
      if (f.sousCategorie && a.sous_categorie_id !== f.sousCategorie) return false;
      if (f.marque && a.marque_id !== f.marque) return false;
      if (mots.length === 0) return true;
      const texte = cleNom([a.detail, a.categorie_nom, a.sous_categorie_nom, a.marque_nom, a.emplacement].filter(Boolean).join(' '));
      return mots.every((m) => texte.includes(m));
    });
  }

  function comparerAncien(a, b) {
    if (a.date_achat !== b.date_achat) return a.date_achat < b.date_achat ? -1 : 1;
    if (a.achat_id !== b.achat_id) return a.achat_id < b.achat_id ? -1 : 1;
    return comparer(a, b);
  }

  // Noms en ordre alphabétique français ; un nom vide va à la fin de son niveau.
  function comparerNoms(x, y) {
    if (!x && !y) return 0;
    if (!x) return 1;
    if (!y) return -1;
    return x.localeCompare(y, 'fr', { sensitivity: 'base' });
  }

  function trierStock(articles, tri) {
    const copie = [...articles];
    if (tri === 'categorie') {
      return copie.sort((a, b) => comparerNoms(a.categorie_nom, b.categorie_nom)
        || comparerNoms(a.sous_categorie_nom, b.sous_categorie_nom)
        || comparerNoms(a.marque_nom, b.marque_nom)
        || comparerAncien(a, b));
    }
    return copie.sort(comparerAncien);
  }

  function resumeStock(articles) {
    return { nombre: articles.length, valeurCentimes: articles.reduce((s, a) => s + a.cout_centimes, 0) };
  }

  function compter(articles, cleId, cleNomListe) {
    const vus = new Map();
    for (const a of articles) {
      const id = a[cleId];
      if (!id) continue;
      const v = vus.get(id) || { id, nom: a[cleNomListe], nombre: 0 };
      v.nombre += 1;
      vus.set(id, v);
    }
    return [...vus.values()].sort((x, y) => comparerNoms(x.nom, y.nom));
  }

  // Valeurs présentes dans le stock ; les sous-catégories seulement pour la catégorie choisie.
  function choixFiltres(articles, categorieId) {
    return {
      categories: compter(articles, 'categorie_id', 'categorie_nom'),
      sousCategories: categorieId
        ? compter(articles.filter((a) => a.categorie_id === categorieId), 'sous_categorie_id', 'sous_categorie_nom')
        : [],
      marques: compter(articles, 'marque_id', 'marque_nom'),
    };
  }

  // Remet à « tous » un filtre dont la valeur n'est plus dans le stock (choix 21).
  function ajusterFiltres(f, articles) {
    const r = { ...f };
    if (r.categorie && !articles.some((a) => a.categorie_id === r.categorie)) r.categorie = '';
    if (r.sousCategorie && !articles.some((a) => a.categorie_id === r.categorie && a.sous_categorie_id === r.sousCategorie)) r.sousCategorie = '';
    if (r.marque && !articles.some((a) => a.marque_id === r.marque)) r.marque = '';
    return r;
  }

  const MOTIFS = { vendu: 'vendu', donne: 'donné', perdu: 'perdu', garde: 'gardé' };
  function libelleMotif(motif) { return MOTIFS[motif] || String(motif); }

  // Bandeau affiché après l'enregistrement, d'après la réponse de la base (DC-29 étape 7).
  function texteBandeau(s) {
    if (s.motif === 'vendu') {
      const b = benefice(s.prix_centimes, s.frais_centimes, s.cout_centimes);
      return `Vendu ${formatMontant(s.prix_centimes)} − ${formatMontant(s.frais_centimes)} de frais − `
        + `${formatMontant(s.cout_centimes)} de coût = ${formatMontant(b)} de bénéfice`;
    }
    return `Sorti du stock (${libelleMotif(s.motif)}), coût ${formatMontant(s.cout_centimes)}`;
  }

  // ---------- Tranche 3 (DC-46) ----------
  // Montant en centimes remis dans un champ de saisie : « 12,50 », sans espace ni « € » (relu par lireMontant).
  function montantSaisie(centimes) {
    if (centimes === null || centimes === undefined) return '';
    return `${Math.floor(centimes / 100)},${String(centimes % 100).padStart(2, '0')}`;
  }
  const deux = (n) => String(n).padStart(2, '0');
  // Date AAAA-MM-JJ d'un horodatage, à l'heure du téléphone.
  function jourLocal(horodatage) {
    if (!horodatage) return '';
    const d = new Date(horodatage);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  }
  function prenomDe(profils, id) {
    const p = (profils || []).find((x) => x.id === id);
    return p ? p.prenom : '?';
  }
  // « le 11/12/2026 à 9 h 05 », à l'heure du téléphone (US-2.8, ANO-1 de la recette V1).
  function dateHeure(horodatage) {
    const d = new Date(horodatage);
    if (!horodatage || Number.isNaN(d.getTime())) return '';
    return `${formatDate(jourLocal(horodatage))} à ${d.getHours()} h ${deux(d.getMinutes())}`;
  }
  // « Saisi par Lys le 11/12/2026 à 11 h 00 · modifié par Léa le 12/12/2026 à 9 h 00 » (US-2.8, US-5.5).
  function texteQui(profils, l) {
    let t = `Saisi par ${prenomDe(profils, l.cree_par)} le ${dateHeure(l.cree_le)}`;
    if (l.modifie_par && l.modifie_le) t += ` · modifié par ${prenomDe(profils, l.modifie_par)} le ${dateHeure(l.modifie_le)}`;
    return t;
  }
  // Confirmations de suppression : elles disent ce qui sera supprimé (US-5.2, US-5.3).
  function texteConfirmationAchat(date, nbArticles, nbSorties) {
    let t = `Supprimer cet achat du ${formatDate(date)}`;
    if (nbArticles === 0) t += ' (aucun article)';
    else {
      t += nbArticles === 1 ? ', son article' : `, ses ${nbArticles} articles`;
      if (nbSorties === 0) t += ' (aucune vente)';
      else t += nbSorties === 1 ? ' et 1 vente ou sortie' : ` et ${nbSorties} ventes ou sorties`;
    }
    return `${t} ? C'est définitif.`;
  }
  function texteConfirmationArticle(sortie) {
    if (!sortie) return 'Supprimer cet article ? C\'est définitif.';
    if (sortie.motif === 'vendu') return 'Supprimer cet article et sa vente ? C\'est définitif.';
    return `Supprimer cet article et sa sortie (${libelleMotif(sortie.motif)}) ? C'est définitif.`;
  }
  function texteConfirmationAnnulation(sortie) {
    if (sortie.motif === 'vendu') return 'Annuler la vente de cet article ? Il revient en stock.';
    return `Annuler la sortie (${libelleMotif(sortie.motif)}) de cet article ? Il revient en stock.`;
  }
  // État d'un article dans sa fiche ; vendu, le bénéfice suit le coût actuel de l'article (US-3.3, CD-24, ANO-4 de la recette V1).
  function texteSortie(s, profils, cout) {
    if (!s) return 'En stock';
    const quand = `le ${formatDate(s.date_sortie)}`;
    if (s.motif === 'vendu') {
      const t = `Vendu ${quand} : ${formatMontant(s.prix_centimes)} − ${formatMontant(s.frais_centimes)} de frais, encaissé par ${prenomDe(profils, s.encaisse_par)}`;
      return cout == null ? t : `${t} · bénéfice ${formatMontant(benefice(s.prix_centimes, s.frais_centimes, cout))}`;
    }
    const m = libelleMotif(s.motif);
    return `${m.charAt(0).toUpperCase()}${m.slice(1)} ${quand}`;
  }
  // Base en pause : Supabase répond HTTP 540 (DC-45).
  function estSommeil(err) {
    if (!err) return false;
    return err.status === 540 || /paused/i.test(String(err.message || ''));
  }
  function messageSommeil(admin) { return `La base est en sommeil : demande à ${admin} de la réveiller`; }
  // Brouillon (DC-44) : une clé par personne ; tout échec du stockage = pas de brouillon, jamais d'erreur.
  const cleBrouillon = (idCompte) => `rr-brouillon-${idCompte}`;
  function lireBrouillon(stockage, idCompte) {
    try {
      const t = stockage && stockage.getItem(cleBrouillon(idCompte));
      if (!t) return null;
      const b = JSON.parse(t);
      return b && typeof b === 'object' ? b : null;
    } catch { return null; }
  }
  // Forme d'un brouillon relu (RD-9) : type connu, id texte, cible pour « articles » et « vente »,
  // champs texte seulement, lignes = liste d'objets de champs texte. Sinon il est ignoré.
  const TYPES_BROUILLON = ['achat', 'articles', 'vente'];
  const objet = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);
  const textes = (o) => objet(o) && Object.values(o).every((v) => typeof v === 'string');
  function brouillonValide(b) {
    if (!objet(b) || !TYPES_BROUILLON.includes(b.type) || typeof b.id !== 'string' || !b.id) return false;
    if (b.type !== 'achat' && (typeof b.cible !== 'string' || !b.cible)) return false;
    if (!objet(b.champs)) return false;
    const { lignes, ...autres } = b.champs;
    if (!textes(autres)) return false;
    return lignes === undefined || (Array.isArray(lignes) && lignes.every(textes));
  }
  function ecrireBrouillon(stockage, idCompte, b) {
    try { stockage.setItem(cleBrouillon(idCompte), JSON.stringify(b)); return true; } catch { return false; }
  }
  function effacerBrouillon(stockage, idCompte) {
    try { stockage.removeItem(cleBrouillon(idCompte)); } catch { /* rien à faire */ }
  }

  // ---------- Tranche 5 (US-8, DC-64) ----------
  // Solde = payé − encaissé net + versé − reçu. Dette = moitié de l'écart des deux soldes, au centime inférieur (choix 41),
  // due par celle dont le solde est le plus bas. null = quittes. Même formule en SQL dans enregistrer_reglement.
  function dette(totaux) {
    if (!totaux || totaux.length < 2) return null;
    const solde = (t) => t.paye_centimes - t.encaisse_centimes + t.verse_centimes - t.recu_centimes;
    const [x, y] = totaux;
    const ecart = solde(x) - solde(y);
    const centimes = Math.floor(Math.abs(ecart) / 2);
    if (centimes === 0) return null;
    return ecart > 0 ? { de: y.profil, a: x.profil, centimes } : { de: x.profil, a: y.profil, centimes };
  }
  // « Léa doit 12,50 € à Lys » ou « Vous êtes quittes » (US-8.2).
  function phraseDette(d, profils) {
    if (!d) return 'Vous êtes quittes';
    return `${prenomDe(profils, d.de)} doit ${formatMontant(d.centimes)} à ${prenomDe(profils, d.a)}`;
  }

  // ---------- Tranche 6 (US-10, US-11, DC-74) ----------
  // Année et mois lus dans la chaîne AAAA-MM-JJ (DC-8) : pas d'objet Date, pas de décalage de fuseau.
  const anneeDe = (d) => Number(String(d).slice(0, 4));
  const moisDe = (d) => Number(String(d).slice(5, 7));
  // Années décroissantes qui ont un achat ou une sortie, plus l'année en cours (choix 47).
  function anneesBilan(achats, sorties, anneeCourante) {
    const a = new Set([anneeCourante]);
    achats.forEach((x) => a.add(anneeDe(x.date_achat)));
    sorties.forEach((x) => a.add(anneeDe(x.date_sortie)));
    return [...a].sort((x, y) => y - x);
  }
  // 12 mois { mois, depense, encaisse, benefice, sansVente } et le total. Bénéfice = encaissé net − dépensé (US-10) ;
  // le coût des sorties sans vente est affiché à part, jamais retiré du bénéfice (choix 28).
  function bilanMensuel(annee, achats, sorties, couts) {
    const mois = Array.from({ length: 12 }, (_, k) => ({ mois: k + 1, depense: 0, encaisse: 0, benefice: 0, sansVente: 0 }));
    achats.forEach((x) => { if (anneeDe(x.date_achat) === annee) mois[moisDe(x.date_achat) - 1].depense += x.prix_centimes; });
    sorties.forEach((s) => {
      if (anneeDe(s.date_sortie) !== annee) return;
      const m = mois[moisDe(s.date_sortie) - 1];
      if (s.motif === 'vendu') m.encaisse += s.prix_centimes - (s.frais_centimes || 0);
      else m.sansVente += (couts && couts[s.article_id]) || 0;
    });
    const total = { depense: 0, encaisse: 0, benefice: 0, sansVente: 0 };
    mois.forEach((m) => {
      m.benefice = m.encaisse - m.depense;
      for (const k of Object.keys(total)) total[k] += m[k];
    });
    return { annee, mois, total };
  }
  // Cumul des bénéfices du même bilan, de janvier à dernierMois (US-11.3 : rien n'est recalculé).
  function beneficeCumule(bilan, dernierMois) {
    let cumul = 0;
    return bilan.mois.slice(0, dernierMois).map((m) => { cumul += m.benefice; return { mois: m.mois, cumul }; });
  }
  // Ventes par catégorie sur une période : null (tout), { annee } ou { annee, mois } ; nombre décroissant, puis nom (choix 48).
  function ventesParCategorie(sorties, categories, periode) {
    const n = new Map();
    sorties.forEach((s) => {
      if (s.motif !== 'vendu') return;
      if (periode && anneeDe(s.date_sortie) !== periode.annee) return;
      if (periode && periode.mois && moisDe(s.date_sortie) !== periode.mois) return;
      const c = (categories && categories[s.article_id]) || '?';
      n.set(c, (n.get(c) || 0) + 1);
    });
    return [...n].map(([categorie, k]) => ({ categorie, n: k }))
      .sort((x, y) => y.n - x.n || x.categorie.localeCompare(y.categorie, 'fr'));
  }

  // ---------- Tranche 7 (US-12, choix 51 à 58, DC-80) ----------
  const ASSEZ_DE_VENTES = 3;
  // Moyenne de centimes (ou de jours) entiers, arrondie au plus proche, symétrique pour une perte.
  const moyenne = (total, n) => Math.sign(total) * Math.round(Math.abs(total) / n);
  const parNom = (x, y) => x.nom.localeCompare(y.nom, 'fr');
  const dansPeriode = (d, periode) => !periode || (anneeDe(d) === periode.annee && (!periode.mois || moisDe(d) === periode.mois));

  // Une ligne par vente : tout ce que les statistiques lisent. Le bénéfice d'une vente se calcule ici seulement.
  function ventesDetaillees(sorties, articles, achats) {
    const art = new Map(articles.map((a) => [a.id, a]));
    const ach = new Map(achats.map((a) => [a.id, a]));
    return sorties.filter((s) => s.motif === 'vendu').map((s) => {
      const a = art.get(s.article_id) || {};
      const prix = s.prix_centimes || 0, frais = s.frais_centimes || 0, cout = a.cout_centimes || 0;
      return { id: s.id, article_id: s.article_id, date_vente: s.date_sortie, date_achat: a.date_achat, prix, frais, cout,
        benefice: benefice(prix, frais, cout), categorie: a.categorie_nom || '?', sous_categorie: a.sous_categorie_nom || null,
        marque: a.marque_nom || null, lieu: (ach.get(a.achat_id) || {}).lieu || null };
    });
  }
  function filtrerVentes(ventes, periode, categorie) {
    return ventes.filter((v) => dansPeriode(v.date_vente, periode) && (!categorie || v.categorie === categorie));
  }
  // Regroupe les ventes par nom ; f(groupe) donne la ligne affichée.
  function grouper(ventes, nomDe, f) {
    const g = new Map();
    ventes.forEach((v) => { const k = nomDe(v); if (!g.has(k)) g.set(k, []); g.get(k).push(v); });
    return [...g].map(([nom, l]) => ({ nom, n: l.length, ...f(l) }));
  }
  const SANS = { categorie: '?', sous_categorie: 'Sans sous-catégorie', marque: 'Sans marque' };
  function rentables(ventes, champ) {
    return grouper(ventes, (v) => v[champ] || SANS[champ], (l) => {
      const b = l.reduce((s, v) => s + v.benefice, 0);
      return { benefice: b, marge: moyenne(b, l.length) };
    }).sort((x, y) => y.benefice - x.benefice || parNom(x, y));
  }
  function delaisDeVente(ventes) {
    return grouper(ventes, (v) => v.categorie, (l) => ({ jours: moyenne(l.reduce((s, v) => s + joursEnStock(v.date_achat, v.date_vente), 0), l.length) }))
      .sort((x, y) => x.jours - y.jours || parNom(x, y));
  }
  function prixMoyens(ventes) {
    return grouper(ventes, (v) => v.categorie, (l) => ({ prix: moyenne(l.reduce((s, v) => s + v.prix, 0), l.length) }))
      .sort((x, y) => y.prix - x.prix || parNom(x, y));
  }
  function saisonnalite(ventes) {
    const m = Array.from({ length: 12 }, (_, k) => ({ mois: k + 1, n: 0, benefice: 0 }));
    ventes.forEach((v) => { const x = m[moisDe(v.date_vente) - 1]; x.n += 1; x.benefice += v.benefice; });
    return m;
  }
  // Lieux regroupés par clé de nom (choix 14) ; nom affiché = celui du plus ancien achat ; sans lieu : « Lieu non noté ».
  function meilleursLieux(ventes, articles, achats, periode, categorie) {
    const lieux = new Map();
    const cle = (lieu) => (lieu && cleNom(lieu)) || '';
    [...achats].sort((x, y) => (x.date_achat < y.date_achat ? -1 : x.date_achat > y.date_achat ? 1 : x.id < y.id ? -1 : 1)).forEach((a) => {
      const k = cle(a.lieu);
      if (!lieux.has(k)) lieux.set(k, { nom: k ? a.lieu.trim() : 'Lieu non noté', achetes: 0, vendus: 0, benefice: 0, vu: false });
    });
    const ach = new Map(achats.map((a) => [a.id, a]));
    const lieuDe = (achatId) => lieux.get(cle((ach.get(achatId) || {}).lieu)) || lieux.get('');
    articles.forEach((a) => {
      if (categorie && a.categorie_nom !== categorie) return;
      if (!dansPeriode(a.date_achat, periode)) return;
      const l = lieuDe(a.achat_id); if (l) { l.achetes += 1; l.vu = true; }
    });
    const artAchat = new Map(articles.map((a) => [a.id, a.achat_id]));
    filtrerVentes(ventes, periode, categorie).forEach((v) => {
      const l = lieuDe(artAchat.get(v.article_id)); if (l) { l.vendus += 1; l.benefice += v.benefice; l.vu = true; }
    });
    return [...lieux.values()].filter((l) => l.vu).map(({ vu, ...l }) => l).sort((x, y) => y.benefice - x.benefice || parNom(x, y));
  }
  // Stock qui dort : strictement plus de N jours (choix 54) ; plus anciens d'abord.
  function stockQuiDort(articles, jours, aujourdhui, categorie) {
    const l = articles.filter((a) => a.en_stock && (!categorie || a.categorie_nom === categorie))
      .map((a) => ({ ...a, jours: joursEnStock(a.date_achat, aujourdhui) })).filter((a) => a.jours > jours)
      .sort((x, y) => y.jours - x.jours || (x.id < y.id ? -1 : 1));
    return { n: l.length, valeur: l.reduce((s, a) => s + a.cout_centimes, 0), articles: l };
  }
  function lireJours(texte) {
    const t = String(texte == null ? '' : texte).trim();
    const n = /^\d+$/.test(t) ? Number(t) : NaN;
    return n >= 1 && n <= 3650 ? { jours: n } : { erreur: 'Indique un nombre de jours entre 1 et 3 650' };
  }

  // Textes des lignes de statistiques (DC-81).
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  function texteStat(type, x) {
    const fm = formatMontant;
    switch (type) {
      case 'rentables': return `${pl(x.n, 'vendu', 'vendus')} · bénéfice ${fm(x.benefice)} · marge ${fm(x.marge)}`;
      case 'delais': return `${pl(x.n, 'vente', 'ventes')} · ${texteJours(x.jours)} en moyenne`;
      case 'prix': return `${pl(x.n, 'vente', 'ventes')} · ${fm(x.prix)} en moyenne`;
      case 'lieux': return `${pl(x.achetes, 'acheté', 'achetés')} · ${pl(x.vendus, 'vendu', 'vendus')} · bénéfice ${fm(x.benefice)}`;
      case 'saison': return `${pl(x.n, 'vente', 'ventes')} · bénéfice ${fm(x.benefice)}`;
      case 'dort': return texteJours(x.jours);
      case 'dort-total': return `${pl(x.n, 'article', 'articles')} · valeur ${fm(x.valeur)}`;
      default: return '';
    }
  }
  const nomArticleDort = (a) => [a.categorie_nom, a.sous_categorie_nom, a.marque_nom, a.detail].filter(Boolean).join(' · ');

  // ---------- Export CSV pour Excel en français (US-13.1, choix 59 à 61, DC-87) ----------
  // Un montant est marqué « brut » : écrit tel quel, jamais protégé comme une formule (« -3,00 » est un nombre).
  function montantCsv(centimes) {
    const c = Number(centimes) || 0;
    const a = Math.abs(c);
    return { brut: `${c < 0 ? '-' : ''}${Math.floor(a / 100)},${String(a % 100).padStart(2, '0')}` };
  }
  // Un texte saisi qui commence comme une formule est précédé d'une apostrophe (choix 60) ; guillemets si besoin.
  function champCsv(v) {
    if (v == null) return '';
    let s;
    if (typeof v === 'object' && 'brut' in v) s = String(v.brut);
    else {
      s = String(v);
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    }
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function versCsv(titres, lignes) {
    return '\uFEFF' + [titres, ...lignes].map((l) => l.map(champCsv).join(';') + '\r\n').join('');
  }
  const nomFichierCsv = (quoi, d) => `reines-recup-${quoi}-${dateDuJour(d)}.csv`;
  const dateCsv = (iso) => (iso ? formatDate(iso) : '');
  const parCles = (...cles) => (x, y) => {
    for (const k of cles) {
      const a = x[k] == null ? '' : x[k], b = y[k] == null ? '' : y[k];
      if (a < b) return -1;
      if (a > b) return 1;
    }
    return 0;
  };
  function csvAchats(achats, profils) {
    const l = [...achats].sort(parCles('date_achat', 'cree_le', 'id')).map((a) => [dateCsv(a.date_achat), a.lieu, montantCsv(a.prix_centimes),
      prenomDe(profils, a.paye_par), a.nb_articles, a.consommable ? 'oui' : 'non', a.detail, prenomDe(profils, a.cree_par), dateCsv(jourLocal(a.cree_le)), a.id]);
    return versCsv(['Date', 'Lieu', 'Prix payé', 'Payé par', "Nombre d'articles", 'Consommables', 'Détail', 'Saisi par', 'Saisi le', 'Identifiant'], l);
  }
  function csvArticles(articles, sorties, achats) {
    const sortie = new Map(sorties.map((s) => [s.article_id, s]));
    const lieu = new Map(achats.map((a) => [a.id, a.lieu]));
    const l = [...articles].sort(parCles('date_achat', 'achat_id', 'rang', 'id')).map((a) => {
      const s = sortie.get(a.id);
      return [dateCsv(a.date_achat), lieu.get(a.achat_id), a.categorie_nom, a.sous_categorie_nom, a.marque_nom, a.detail, a.emplacement, montantCsv(a.cout_centimes),
        s ? libelleMotif(s.motif) : 'en stock', s ? dateCsv(s.date_sortie) : '', a.achat_id, a.id];
    });
    return versCsv(["Date d'achat", 'Lieu', 'Catégorie', 'Sous-catégorie', 'Marque', 'Détail', 'Emplacement', 'Coût', 'État', 'Date de sortie', "Identifiant de l'achat", 'Identifiant'], l);
  }
  function csvVentes(sorties, articles, achats, profils) {
    const art = new Map(articles.map((a) => [a.id, a]));
    const lieu = new Map(achats.map((a) => [a.id, a.lieu]));
    const l = sorties.filter((s) => s.motif === 'vendu').sort(parCles('date_sortie', 'id')).map((s) => {
      const a = art.get(s.article_id) || {};
      const prix = s.prix_centimes || 0, frais = s.frais_centimes || 0, cout = a.cout_centimes || 0;
      return [dateCsv(s.date_sortie), a.categorie_nom, a.sous_categorie_nom, a.marque_nom, a.detail, montantCsv(prix), montantCsv(frais), montantCsv(cout),
        montantCsv(benefice(prix, frais, cout)), prenomDe(profils, s.encaisse_par), dateCsv(a.date_achat), lieu.get(a.achat_id), s.id];
    });
    return versCsv(['Date de vente', 'Catégorie', 'Sous-catégorie', 'Marque', 'Détail', 'Prix', 'Frais', 'Coût', 'Bénéfice', 'Encaissé par', "Date d'achat", "Lieu d'achat", 'Identifiant'], l);
  }
  function csvReglements(reglements, profils) {
    const l = [...reglements].sort(parCles('date_reglement', 'id')).map((g) => [dateCsv(g.date_reglement), montantCsv(g.montant_centimes),
      prenomDe(profils, g.de), prenomDe(profils, g.a), g.id]);
    return versCsv(['Date', 'Montant', 'De', 'À', 'Identifiant'], l);
  }
  function csvListes(categories, sousCategories, marques) {
    const fr = (x, y) => String(x).localeCompare(String(y), 'fr');
    const nomCat = new Map(categories.map((c) => [c.id, c.nom]));
    const oui = (m) => (m ? 'oui' : 'non');
    const l = [
      ...[...categories].sort((x, y) => fr(x.nom, y.nom)).map((c) => ['Catégorie', c.nom, '', oui(c.masque)]),
      ...[...sousCategories].sort((x, y) => fr(nomCat.get(x.categorie_id), nomCat.get(y.categorie_id)) || fr(x.nom, y.nom))
        .map((s) => ['Sous-catégorie', s.nom, nomCat.get(s.categorie_id), oui(s.masque)]),
      ...[...marques].sort((x, y) => fr(x.nom, y.nom)).map((m) => ['Marque', m.nom, '', oui(m.masque)]),
    ];
    return versCsv(['Liste', 'Nom', 'Catégorie', 'Masqué'], l);
  }

  // Photo (US-15.3, DC-106) : dimensions ramenées à un grand côté de « max » px au plus, jamais agrandies.
  function tailleReduite(largeur, hauteur, max) {
    const r = Math.min(1, max / Math.max(largeur, hauteur));
    return { largeur: Math.max(1, Math.round(largeur * r)), hauteur: Math.max(1, Math.round(hauteur * r)) };
  }

  // US-17 : le look « verre » ne s'active que par ?verre dans l'adresse (?verre=0 le laisse éteint).
  function verreDemande(recherche) {
    const v = new URLSearchParams(recherche || '').get('verre');
    return v !== null && v !== '0';
  }

  const Calculs = { repartirCout, coutsDesArticles, lireMontant, lireFrais, prixDesLignes, messageLongueur, formatMontant, formatDate, dateDuJour, cleNom, echapper, nouvelId, PLAFOND_CENTIMES,
    joursEnStock, texteJours, benefice, filtreActif, filtrerStock, trierStock, resumeStock, choixFiltres, ajusterFiltres, libelleMotif, texteBandeau,
    jourLocal, texteQui, texteConfirmationAchat, texteConfirmationArticle, texteConfirmationAnnulation, texteSortie, estSommeil, messageSommeil,
    lireBrouillon, ecrireBrouillon, effacerBrouillon, brouillonValide, montantSaisie, dette, phraseDette,
    anneesBilan, bilanMensuel, beneficeCumule, ventesParCategorie,
    ASSEZ_DE_VENTES, ventesDetaillees, filtrerVentes, rentables, delaisDeVente, prixMoyens, saisonnalite, meilleursLieux, stockQuiDort, lireJours, texteStat, nomArticleDort,
    montantCsv, champCsv, versCsv, nomFichierCsv, csvAchats, csvArticles, csvVentes, csvReglements, csvListes, tailleReduite, verreDemande };
  if (typeof module !== 'undefined' && module.exports) module.exports = Calculs;
  else racine.Calculs = Calculs;
})(typeof window !== 'undefined' ? window : globalThis);
