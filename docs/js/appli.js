// Écrans des tranches 1 à 4 (DC-19, DC-34, DC-42, DC-56) : connexion, onglets, stock, vente ou sortie, achats, détail, fiche, saisie, corrections, listes.
// Tout texte venu de la base ou de la saisie passe par echapper() avant d'être affiché.
(function () {
  'use strict';
  const C = window.Calculs;
  const e = C.echapper;
  if (C.verreDemande(location.search)) document.documentElement.classList.add('verre'); // US-17 : essai du look « verre »
  const db = window.supabase.createClient(window.CONFIG.supabaseUrl, window.CONFIG.clePublique, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  const ecran = document.getElementById('ecran');
  const barre = document.getElementById('barre');
  const PAGE = 50;

  const etat = {
    moi: null, // { id, prenom }
    profils: [],
    listes: { categories: [], sous: [], marques: [], liens: [], lieux: [], emplacements: [] },
    achats: [], nbAffiches: PAGE, finDeListe: false,
    vue: 'aucune', // connexion | interdit | message | stock | achats | detail | fiche | listes | saisie (achat, vente, correction ou renommage)
    achatOuvert: null,
    articleOuvert: null, // id de l'article dont la fiche est ouverte
    onglet: 'stock', // l'appli s'ouvre sur le stock (choix 18)
    // Filtres, tri et bandeau vivent ici, jamais relus dans le DOM : ils survivent aux rechargements (DC-33).
    // Écran « Listes » : liste choisie, catégorie des sous-catégories, élément en cours de renommage (DC-56).
    gestion: { liste: 'categorie', categorie: null, renomme: null, nouveau: '', elements: { categorie: [], sous_categorie: [], marque: [] } },
    comptes: { totaux: [], reglements: [], nbAffiches: PAGE, finDeListe: true }, // écran « Comptes » (DC-66)
    // Écran « Bilan » (DC-75) : année, période des barres et mois touché sur la courbe gardés aux rechargements.
    bilan: { annee: null, periode: 'annee', point: null, lu: false, achats: [], sorties: [], couts: {}, categories: {}, articles: [],
      // Statistiques (choix 50, 51, 54, DC-81) : vue choisie, période, catégorie et N gardés tant que l'appli est ouverte.
      vue: 'mois', preparation: null, stats: { periode: 'tout', categorie: '', jours: 90, saisie: null, erreur: '' } },
    stock: { articles: [], filtres: { categorie: '', sousCategorie: '', marque: '', texte: '' }, tri: 'ancien', nbAffiches: PAGE, bandeau: '', derniereSortie: null },
  };
  const onglets = document.getElementById('onglets');
  function montrerBarre(oui) {
    barre.hidden = !oui;
    onglets.hidden = !oui;
    if (!oui) bandeauSaisie.hidden = true;
  }
  function majOnglets() {
    onglets.querySelectorAll('button').forEach((b) => {
      if (b.dataset.onglet === etat.onglet) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }
  // Chaque changement d'écran incrémente gen : un chargement qui revient après ne réaffiche rien (DC-19).
  let gen = 0;
  // Saisie en cours (US-16, DC-108) : changée si l'utilisatrice a tapé ou choisi quelque chose ; avec brouillon si l'écran en écrit un.
  function changerVue(v) {
    etat.vue = v;
    etat.saisieModifiee = false;
    etat.saisieAvecBrouillon = false;
    majBandeauSaisie();
    return ++gen;
  }

  // ---------- Messages d'erreur ----------
  function estReseau(err) {
    if (!navigator.onLine) return true;
    const t = `${err && err.name} ${err && err.message}`;
    return /fetch|network|réseau|Load failed|NetworkError/i.test(t) || (err && err.status === 0);
  }
  function estSessionExpiree(err) {
    return err && (err.code === 'PGRST301' || err.code === 'PGRST303' || err.code === '42501'
      || err.status === 401 || /JWT|expired/i.test(err.message || ''));
  }
  // Message de l'écran de connexion : identifiants faux ou inconnus = un seul message (US-1.3).
  // Base en pause (US-9.4, DC-45) : testé avant tout le reste (RD-4).
  const sommeil = () => C.messageSommeil(window.CONFIG.administratrice || 'l\'administratrice');
  function messageConnexion(err) {
    if (C.estSommeil(err)) return sommeil();
    if (estReseau(err)) return 'Pas de réseau, réessaie';
    if (err && (err.status === 429 || err.code === 'over_request_rate_limit')) return 'Trop d\'essais, attends quelques minutes';
    if (err && err.status >= 500) return 'Service indisponible, réessaie';
    return 'Mail ou mot de passe incorrect';
  }
  // ecriture : vrai pour un enregistrement, faux pour une lecture.
  function messageErreur(err, ecriture) {
    if (C.estSommeil(err)) return sommeil();
    if (estReseau(err)) return 'Pas de réseau, réessaie';
    if (estSessionExpiree(err)) return 'Reconnecte-toi';
    const detail = err && err.message ? err.message : 'erreur inconnue';
    return ecriture ? `Enregistrement refusé : ${detail}` : `Chargement impossible : ${detail}`;
  }
  const SUPPRIMEE = 'Cette saisie a été supprimée sur l\'autre téléphone';
  const LOT_CHANGE = 'Ce lot a changé sur l\'autre téléphone : relis avant de supprimer';
  // Saisie supprimée par l'autre téléphone pendant qu'on la corrigeait ou la vendait (DC-42, RD-1).
  function estSupprimee(err) {
    return Boolean(err && (err.code === 'P0002' || /Article inconnu/.test(err.message || '')));
  }
  // Le statut HTTP de la réponse est joint à l'erreur : 540 = base en pause (RD-4).
  function avecStatut(r) {
    if (r && r.error && r.error.status == null) { try { r.error.status = r.status; } catch { /* erreur figée : tant pis */ } }
    return r;
  }
  // Appel d'une fonction de la base : une panne réseau rend { error } comme les autres refus.
  async function rpc(nom, args) {
    try { return avecStatut(await db.rpc(nom, args)); } catch (x) { return { data: null, error: x }; }
  }
  // Une ligne lue par son id ; un id mal formé (22P02, brouillon abîmé) vaut « absente ».
  async function lireUne(requete) {
    const r = avecStatut(await requete);
    if (r.error && r.error.code !== '22P02') throw r.error;
    return r.error ? null : r.data;
  }

  // ---------- Brouillon (US-9.2, DC-44, RD-2, RD-3, RD-9) ----------
  const stockage = (() => { try { return window.localStorage; } catch { return null; } })();
  const CHAMPS_ACHAT = ['date_achat', 'lieu', 'prix', 'paye_par', 'detail'];
  const CHAMPS_LIGNE = ['categorie', 'sous_categorie', 'marque', 'quantite', 'prix', 'detail', 'emplacement'];
  const CHAMPS_VENTE = ['date_sortie', 'prix', 'frais', 'encaisse_par'];
  const BROUILLON_RETROUVE = 'Brouillon retrouvé : vérifie puis enregistre';
  // Brouillon de la personne connectée, s'il a la bonne forme ; sinon effacé (RD-9).
  function brouillonEnAttente() {
    if (!etat.moi) return null;
    const b = C.lireBrouillon(stockage, etat.moi.id);
    if (b && C.brouillonValide(b)) return b;
    if (b) C.effacerBrouillon(stockage, etat.moi.id);
    return null;
  }
  // Remet des valeurs de brouillon dans des champs, par .value seulement (jamais du HTML, RD-9).
  // Une liste déroulante ne prend qu'une valeur qu'elle propose.
  function remplir(champ, valeur) {
    if (!champ || typeof valeur !== 'string') return;
    if (champ.tagName === 'SELECT' && ![...champ.options].some((o) => o.value === valeur)) return;
    champ.value = valeur;
  }
  // Rouvre l'écran d'un brouillon, prérempli, avec le même id (DC-44). Lève une erreur de chargement.
  async function reprendreBrouillon(b) {
    const g = changerVue('saisie'); // ni rechargement ni onglet pendant la reprise
    await chargerListes();
    if (g !== gen) return;
    if (b.type === 'achat') { etat.onglet = 'achats'; majOnglets(); return afficherSaisie(null, b); }
    if (b.type === 'articles') {
      const achat = await lireUne(db.from('achats_resume').select('id, date_achat, lieu').eq('id', b.cible).maybeSingle());
      if (g !== gen) return;
      etat.onglet = 'achats'; majOnglets();
      if (!achat) return afficherAbandon();
      etat.achatOuvert = achat;
      return afficherSaisie(achat, b);
    }
    const [art, sortie] = await Promise.all([
      lireUne(db.from('articles_etat').select('id, achat_id, date_achat, categorie_nom, sous_categorie_nom, marque_nom, detail, cout_centimes, en_stock')
        .eq('id', b.cible).maybeSingle()),
      lireUne(db.from('sorties').select('id').eq('id', b.id).maybeSingle()),
    ]);
    if (g !== gen) return;
    etat.onglet = 'stock'; majOnglets();
    // Plus en stock sans sortie de même id : vendu ou sorti sur l'autre téléphone (RD-3).
    if (!art || (!art.en_stock && !sortie)) return afficherAbandon();
    return afficherVente(art, null, b);
  }
  function afficherAbandon() {
    changerVue('message');
    ecran.innerHTML = `<p class="erreur" role="alert">Ce brouillon visait une saisie supprimée ou déjà vendue</p>
      <button type="button" id="btn-abandon">Abandonner le brouillon</button>`;
    document.getElementById('btn-abandon').addEventListener('click', () => {
      if (etat.moi) C.effacerBrouillon(stockage, etat.moi.id);
      recharger();
    });
  }

  // ---------- Saisie en cours : bandeau « Reprendre », « Annuler » confirmé, une seule saisie à la fois (US-16, DC-108) ----------
  const bandeauSaisie = document.getElementById('bandeau-saisie');
  function majBandeauSaisie() {
    const b = etat.vue !== 'saisie' && !onglets.hidden ? brouillonEnAttente() : null;
    bandeauSaisie.hidden = !b;
    if (!b) { bandeauSaisie.innerHTML = ''; return; }
    bandeauSaisie.innerHTML = '<span>Saisie en cours</span><button type="button" class="principal" id="btn-reprendre">Reprendre</button>';
    document.getElementById('btn-reprendre').addEventListener('click', () => {
      const x = brouillonEnAttente();
      if (x) reprendreBrouillon(x).catch((err) => afficherMessage(messageErreur(err))); else majBandeauSaisie();
    });
  }
  const saisieModifiee = () => etat.vue === 'saisie' && (etat.saisieModifiee || (etat.saisieAvecBrouillon && Boolean(brouillonEnAttente())));
  const noterModif = () => { if (etat.vue === 'saisie') etat.saisieModifiee = true; };
  ecran.addEventListener('input', noterModif);
  ecran.addEventListener('change', noterModif);
  // « Annuler » d'une saisie : question seulement si quelque chose a été tapé ; « Abandonner » rejoue le clic (efface brouillon et écran).
  let annulerConfirme = false;
  ecran.addEventListener('click', (ev) => {
    const b = ev.target.closest('#btn-annuler');
    if (!b || etat.vue !== 'saisie') return;
    if (annulerConfirme) { annulerConfirme = false; return; }
    if (!saisieModifiee()) return;
    ev.stopImmediatePropagation();
    confirmer('Abandonner la saisie ?', 'Abandonner', () => {
      document.getElementById('confirmation').remove();
      annulerConfirme = true;
      b.click();
    });
  }, true);
  // Nouvelle saisie alors qu'un brouillon attend : le reprendre, ou l'effacer et commencer (suite).
  function proposerReprise(b, suite) {
    confirmer('Une saisie est déjà en cours : la reprendre ?', 'Reprendre', () => {
      document.getElementById('confirmation').remove();
      return reprendreBrouillon(b).catch((err) => afficherMessage(messageErreur(err)));
    }, { non: 'Abandonner et commencer', classe: 'principal', siNon: () => {
      if (etat.moi) C.effacerBrouillon(stockage, etat.moi.id);
      majBandeauSaisie();
      suite();
    } });
  }
  // En-tête d'un écran de saisie : « Annuler » en haut à gauche, à côté du titre (choix 75).
  const enteteSaisie = (titre) => `<div class="entete-saisie"><button type="button" id="btn-annuler" class="secondaire">Annuler</button><h2>${e(titre)}</h2></div>`;

  // ---------- Confirmation dans la page, jamais window.confirm (DC-42) ----------
  // action() rend un message à afficher si elle échoue ; sinon elle a déjà changé d'écran.
  // options : non (texte du second bouton, « Non » par défaut), siNon (action du second bouton), classe (du premier).
  function confirmer(texte, oui, action, options = {}) {
    const ancienne = document.getElementById('confirmation');
    if (ancienne) ancienne.remove();
    const zone = document.createElement('div');
    zone.id = 'confirmation';
    zone.className = 'confirmation';
    zone.setAttribute('role', 'alertdialog');
    zone.setAttribute('aria-labelledby', 'conf-texte');
    zone.innerHTML = `<p id="conf-texte">${e(texte)}</p>
      <div class="actions"><button type="button" class="${e(options.classe || 'danger')}" id="conf-oui">${e(oui)}</button>
      <button type="button" class="secondaire" id="conf-non">${e(options.non || 'Non')}</button></div>`;
    ecran.prepend(zone);
    const zoneMsg = () => document.getElementById('msg') || document.getElementById('stock-msg');
    if (zoneMsg()) zoneMsg().textContent = '';
    const boutons = zone.querySelectorAll('button');
    zone.querySelector('#conf-non').addEventListener('click', () => { zone.remove(); if (options.siNon) options.siNon(); });
    zone.querySelector('#conf-oui').addEventListener('click', async () => {
      boutons.forEach((b) => { b.disabled = true; });
      const erreur = await action();
      if (!zone.isConnected) return;
      boutons.forEach((b) => { b.disabled = false; });
      if (erreur && zoneMsg()) zoneMsg().textContent = erreur;
    });
    window.scrollTo(0, 0);
    zone.querySelector('#conf-non').focus();
  }

  // ---------- Connexion ----------
  function afficherConnexion(message) {
    changerVue('connexion');
    montrerBarre(false);
    ecran.innerHTML = `
      <section class="accueil">
        <img src="icones/icone-192.png" alt="" class="logo" width="96" height="96">
        <h1>Les Reines de la Récup</h1>
        <form id="f-connexion" class="formulaire" novalidate>
          <label>Mail<input type="email" name="mail" autocomplete="username" required></label>
          <label>Mot de passe<input type="password" name="mdp" autocomplete="current-password" required></label>
          <p class="erreur" role="alert" id="msg">${e(message || '')}</p>
          <button type="submit">Se connecter</button>
        </form>
        <p class="lien-page"><a href="installer.html">Comment installer l'appli ?</a></p>
      </section>`;
    const f = document.getElementById('f-connexion');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const bouton = f.querySelector('button');
      const msg = document.getElementById('msg');
      msg.textContent = '';
      bouton.disabled = true;
      let error;
      try {
        ({ error } = await db.auth.signInWithPassword({ email: f.mail.value.trim(), password: f.mdp.value }));
      } catch (err) {
        error = err;
      }
      bouton.disabled = false;
      if (error) { msg.textContent = messageConnexion(error); return; }
      demarrerSession().catch((err) => afficherMessage(messageErreur(err)));
    });
  }

  async function seDeconnecter() {
    etat.stock = { ...etat.stock, articles: [], bandeau: '' };
    etat.moi = null; // avant signOut : la déconnexion voulue n'affiche pas « Reconnecte-toi »
    await db.auth.signOut({ scope: 'local' }).catch(() => {});
    afficherConnexion();
  }

  async function demarrerSession() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return afficherConnexion();
    const { data: profils, error } = avecStatut(await db.from('profils').select('id, prenom').order('prenom'));
    if (error) return afficherMessage(messageErreur(error));
    const moi = (profils || []).find((p) => p.id === session.user.id);
    if (!moi) return afficherInterdit();
    etat.moi = moi;
    etat.profils = profils;
    montrerBarre(true);
    majOnglets();
    document.getElementById('prenom').textContent = moi.prenom;
    // Un brouillon de cette personne rouvre son écran avant tout (DC-44, RD-2).
    const b = brouillonEnAttente();
    if (b) return reprendreBrouillon(b);
    await recharger();
  }

  function afficherInterdit() {
    changerVue('interdit');
    montrerBarre(false);
    ecran.innerHTML = `
      <section class="accueil">
        <h1>Les Reines de la Récup</h1>
        <p>Ce compte n'a pas accès à l'appli.</p>
        <button type="button" id="btn-sortir">Se déconnecter</button>
      </section>`;
    document.getElementById('btn-sortir').addEventListener('click', seDeconnecter);
  }

  function afficherMessage(texte) {
    changerVue('message');
    ecran.innerHTML = `<p class="erreur" role="alert">${e(texte)}</p>
      <button type="button" id="btn-reessayer">Réessayer</button>`;
    document.getElementById('btn-reessayer').addEventListener('click', () =>
      demarrerSession().catch((err) => afficherMessage(messageErreur(err))));
  }

  // ---------- Chargement ----------
  async function chargerListes() {
    const [cat, sous, mar, liens, lieux, empl] = await Promise.all([
      db.from('categories').select('id, nom, ordre').eq('masque', false).order('ordre').order('nom'),
      // Sous-catégories : toutes, une masquée (restauration) se comporte comme les autres (choix 74, DC-107).
      db.from('sous_categories').select('id, categorie_id, nom, ordre').order('ordre').order('nom'),
      db.from('marques').select('id, nom').eq('masque', false).order('nom'),
      db.from('marques_categories').select('marque_id, categorie_id, ordre').order('ordre'),
      db.from('lieux').select('lieu'),
      db.from('emplacements').select('emplacement'),
    ]);
    const err = [cat, sous, mar, liens, lieux, empl].find((r) => r.error);
    if (err) throw avecStatut(err).error;
    etat.listes = { categories: cat.data, sous: sous.data, marques: mar.data, liens: liens.data, lieux: lieux.data.map((l) => l.lieu),
      emplacements: empl.data.map((l) => l.emplacement) };
  }

  async function chargerAchats() {
    const { data, error } = avecStatut(await db.from('achats_resume')
      .select('id, date_achat, lieu, prix_centimes, paye_par_prenom, detail, nb_articles, consommable')
      .order('date_achat', { ascending: false }).order('cree_le', { ascending: false })
      .range(0, etat.nbAffiches)); // un de plus pour savoir s'il en reste
    if (error) throw error;
    etat.finDeListe = data.length <= etat.nbAffiches;
    etat.achats = data.slice(0, etat.nbAffiches);
  }

  // Stock : articles_etat en stock, par pages de 1 000 enchaînées sur le dernier id, jusqu'à une page vide (DC-33).
  async function chargerStock() {
    const tous = [];
    let dernier = null;
    for (;;) {
      let q = db.from('articles_etat')
        .select('id, achat_id, date_achat, rang, cree_le, categorie_id, categorie_nom, sous_categorie_id, sous_categorie_nom, marque_id, marque_nom, detail, emplacement, cout_centimes, photo')
        .eq('en_stock', true).order('id').limit(1000);
      if (dernier) q = q.gt('id', dernier);
      const { data, error } = avecStatut(await q);
      if (error) throw error;
      if (!data.length) break;
      tous.push(...data);
      dernier = data[data.length - 1].id;
    }
    return tous;
  }

  // Recharge les listes et les données de l'onglet, puis réaffiche l'écran courant. Jamais pendant une saisie (DC-19).
  let rechargement = 0;
  async function recharger() {
    // Ni pendant une saisie, ni pendant une confirmation (elle disparaîtrait sous le doigt).
    if (!etat.moi || etat.vue === 'saisie' || document.getElementById('confirmation')) return;
    const g = gen;
    const r = ++rechargement;
    const stock = etat.onglet === 'stock';
    const listes = etat.onglet === 'listes'; // l'onglet « Listes » a ses propres lectures (DC-57, RD-2)
    const comptes = etat.onglet === 'comptes'; // l'onglet « Comptes » aussi (DC-67)
    const bilan = etat.onglet === 'bilan'; // et l'onglet « Bilan » (DC-75)
    let articles;
    try {
      [, articles] = await Promise.all([chargerListes(), stock ? chargerStock() : listes ? chargerGestion() : comptes ? chargerComptes() : bilan ? chargerBilan() : chargerAchats()]);
    } catch (err) {
      if (g === gen) afficherMessage(messageErreur(err));
      return;
    }
    if (g !== gen) return; // l'écran a changé pendant le chargement (une saisie a pu commencer)
    // Un rechargement plus récent est parti : lui seul affiche, sinon l'ancien, fini d'abord, le ferait jeter (bug tranche 7).
    if (r !== rechargement) return;
    if (document.getElementById('confirmation')) return; // ouverte pendant le chargement : elle ne disparaît pas sous le doigt
    if (stock) { etat.stock.articles = articles; return afficherStock(); }
    if (listes) return afficherListes();
    if (comptes) return afficherComptes();
    if (bilan) return afficherBilan();
    if (etat.vue === 'fiche' && etat.articleOuvert) return ouvrirArticle(etat.articleOuvert);
    if (etat.vue === 'detail' && etat.achatOuvert) return ouvrirDetail(etat.achatOuvert.id);
    afficherAchats();
  }

  // ---------- Onglets (DC-34) ----------
  function changerOnglet(nom) {
    if (etat.vue === 'saisie' && etat.gestion.renomme) { // renommage ouvert dans « Listes » : onglet bloqué comme avant (DC-19)
      const msg = document.getElementById('msg');
      if (msg) msg.textContent = 'Enregistre ou annule d\'abord';
      return;
    }
    if (etat.vue === 'saisie') {
      const annuler = document.getElementById('btn-annuler');
      if (annuler && annuler.disabled) { // enregistrement en cours : sa réponse changera d'écran
        const msg = document.getElementById('msg');
        if (msg) msg.textContent = 'Enregistrement en cours, patiente';
        return;
      }
      // Correction changée : pas de brouillon, on demande (US-16.5). Sinon le brouillon reste et le bandeau s'affiche.
      if (!etat.saisieAvecBrouillon && saisieModifiee()) {
        confirmer('Abandonner la correction ?', 'Abandonner', () => {
          document.getElementById('confirmation').remove();
          etat.saisieModifiee = false;
          changerOnglet(nom);
        });
        return;
      }
      changerVue('quitte');
    }
    etat.onglet = nom;
    etat.stock.bandeau = ''; // le bandeau se vide au changement d'onglet
    etat.stock.derniereSortie = null;
    majOnglets();
    // Données en mémoire tout de suite, puis rechargées.
    if (nom === 'stock') afficherStock(); else if (nom === 'listes') afficherListes(); else if (nom === 'comptes') afficherComptes(); else if (nom === 'bilan') afficherBilan(); else afficherAchats();
    recharger();
  }

  // ---------- Comptes (US-8, choix 42 à 45, DC-64 à DC-66) : qui doit combien, règlements ----------
  const CHANGE = 'Les comptes ont changé, regarde le nouveau montant';
  async function chargerComptes() {
    const c = etat.comptes;
    const [t, g] = await Promise.all([
      db.from('comptes_totaux').select('profil, paye_centimes, encaisse_centimes, verse_centimes, recu_centimes').order('profil'),
      db.from('reglements').select('id, date_reglement, montant_centimes, de, a')
        .order('date_reglement', { ascending: false }).order('cree_le', { ascending: false })
        .range(0, c.nbAffiches), // un de plus pour savoir s'il en reste
    ]);
    const err = [t, g].find((r) => r.error);
    if (err) throw avecStatut(err).error;
    // Moins de deux personnes lues : lecture incomplète, jamais « Vous êtes quittes » (RD-8).
    if (t.data.length < 2) throw new Error('comptes incomplets');
    c.totaux = t.data;
    c.finDeListe = g.data.length <= c.nbAffiches;
    c.reglements = g.data.slice(0, c.nbAffiches);
  }
  // Action sur la base puis comptes relus. Le refus « Les comptes ont changé » s'affiche seul, sans préfixe (RD-3).
  async function agirComptes(fonction, args) {
    const { error } = await rpc(fonction, args);
    const change = error && error.code === 'P0001' && error.message === CHANGE;
    if (error && !change) return messageErreur(error, true);
    const n = changerVue('comptes');
    try { await chargerComptes(); } catch (err) {
      if (n === gen) afficherComptes(`${change ? CHANGE : 'Enregistré'}, mais les comptes n'ont pas pu être relus : ${messageErreur(err)}`);
      return null;
    }
    if (n === gen) afficherComptes(change ? CHANGE : '');
    return null;
  }
  function afficherComptes(alerte) {
    changerVue('comptes');
    etat.achatOuvert = null;
    etat.articleOuvert = null;
    const c = etat.comptes;
    const prenom = (id) => (etat.profils.find((p) => p.id === id) || {}).prenom || '?';
    // Rien de lu encore (premier affichage) : pas de phrase, le chargement suit.
    const d = c.totaux.length >= 2 ? C.dette(c.totaux) : null;
    const phrase = c.totaux.length >= 2 ? C.phraseDette(d, etat.profils) : '';
    const lignes = c.reglements.map((g) => `
      <li class="element reglement" data-id="${e(g.id)}">
        <div class="ligne"><span class="date">${e(C.formatDate(g.date_reglement))}</span><span class="montant">${e(C.formatMontant(g.montant_centimes))}</span><span>${e(`de ${prenom(g.de)} à ${prenom(g.a)}`)}</span></div>
        <div class="actions"><button type="button" class="secondaire" data-suppr="${e(g.id)}">Supprimer</button></div>
      </li>`).join('');
    ecran.innerHTML = `
      <h2>Comptes entre nous</h2>
      <p class="phrase" id="phrase-dette">${e(phrase)}</p>
      ${d ? '<button type="button" id="btn-regler" class="principal">On a fait les comptes</button>' : ''}
      <p class="erreur" role="alert" id="msg">${e(alerte || '')}</p>
      <h3>Règlements</h3>
      ${c.reglements.length ? `<ul class="liste" id="reglements">${lignes}</ul>` : '<p class="discret">Aucun règlement pour l\'instant.</p>'}
      ${c.finDeListe ? '' : '<button type="button" id="btn-plus" class="secondaire">Voir plus</button>'}`;
    const regler = document.getElementById('btn-regler');
    if (regler) regler.addEventListener('click', () => {
      // L'id est tiré à l'ouverture de la confirmation : un renvoi après une coupure réseau ne double pas (DC-16, RD-7).
      const p = { id: C.nouvelId(), de: d.de, a: d.a, montant_centimes: d.centimes };
      confirmer(`${prenom(d.de)} a donné ${C.formatMontant(d.centimes)} à ${prenom(d.a)} ?`, 'Oui',
        () => agirComptes('enregistrer_reglement', { p }));
    });
    ecran.querySelectorAll('[data-suppr]').forEach((b) => b.addEventListener('click', () => {
      const g = c.reglements.find((x) => x.id === b.dataset.suppr);
      if (!g) return;
      confirmer(`Supprimer ce règlement de ${C.formatMontant(g.montant_centimes)} ?`, 'Supprimer',
        () => agirComptes('supprimer_reglement', { p_id: g.id }));
    }));
    const plus = document.getElementById('btn-plus');
    if (plus) plus.addEventListener('click', async () => {
      const n = gen;
      c.nbAffiches += PAGE;
      try { await chargerComptes(); } catch (err) { if (n === gen) afficherMessage(messageErreur(err)); return; }
      if (n === gen) afficherComptes();
    });
  }

  // ---------- Bilan (US-10, US-11, choix 28, 46 à 49, DC-72 à DC-75) : page mensuelle et graphiques ----------
  const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // Toutes les lignes d'une table, par pages de 1 000 enchaînées sur l'id (plafond de Supabase, DC-33, DC-73).
  async function toutLire(table, colonnes, filtrer) {
    const tous = [];
    let dernier = null;
    for (;;) {
      let q = db.from(table).select(colonnes).order('id').limit(1000);
      if (filtrer) q = filtrer(q);
      if (dernier) q = q.gt('id', dernier);
      const { data, error } = avecStatut(await q);
      if (error) throw error;
      if (!data.length) return tous;
      tous.push(...data);
      dernier = data[data.length - 1].id;
    }
  }
  async function chargerBilan() {
    const [achats, sorties, arts] = await Promise.all([
      toutLire('achats_resume', 'id, date_achat, lieu, prix_centimes'),
      toutLire('sorties', 'id, article_id, motif, date_sortie, prix_centimes, frais_centimes'),
      // Tous les articles, stock compris : le stock qui dort en a besoin (DC-79).
      toutLire('articles_etat', 'id, achat_id, date_achat, categorie_nom, sous_categorie_nom, marque_nom, detail, cout_centimes, en_stock'),
    ]);
    const b = etat.bilan;
    Object.assign(b, { lu: true, achats, sorties, articles: arts, couts: {}, categories: {} });
    arts.forEach((a) => { b.couts[a.id] = a.cout_centimes; b.categories[a.id] = a.categorie_nom; });
  }
  // Courbe du bénéfice cumulé en SVG écrit à la main (choix 3). Pas de texte dans le dessin : la valeur est écrite dessous.
  function dessinerCourbe(cumul, point) {
    const L = 320, H = 160, M = 12;
    const valeurs = cumul.map((c) => c.cumul);
    const haut = Math.max(0, ...valeurs), bas = Math.min(0, ...valeurs);
    const x = (k) => (cumul.length < 2 ? L / 2 : M + (k * (L - 2 * M)) / (cumul.length - 1));
    const y = (v) => (haut === bas ? H / 2 : M + ((haut - v) * (H - 2 * M)) / (haut - bas));
    const ligne = cumul.map((c, k) => `${x(k).toFixed(1)},${y(c.cumul).toFixed(1)}`).join(' ');
    const points = cumul.map((c, k) => `<circle class="point${c.mois === point ? ' choisi' : ''}" data-mois="${c.mois}" cx="${x(k).toFixed(1)}" cy="${y(c.cumul).toFixed(1)}" r="${c.mois === point ? 7 : 5}"></circle>`).join('');
    return `<svg id="courbe" viewBox="0 0 ${L} ${H}" role="img" aria-label="Bénéfice cumulé mois par mois">
      <line class="zero" x1="0" x2="${L}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"></line>
      <polyline points="${ligne}"></polyline>${points}</svg>`;
  }
  // Haut commun de « Bilan » : boutons « Mois » / « Statistiques » / « Exporter » (choix 50, 59), message, année (sauf « Exporter », RD-9).
  function hautBilan(alerte, annees) {
    const b = etat.bilan;
    const bouton = (v, t) => `<button type="button" data-vue-bilan="${v}" aria-pressed="${b.vue === v}">${t}</button>`;
    return `
      <h2>Bilan</h2>
      <div class="choix-liste choix-vue">${bouton('mois', 'Mois')}${bouton('stats', 'Statistiques')}${bouton('export', 'Exporter')}</div>
      <p class="erreur" role="alert" id="msg">${e(alerte || '')}</p>
      ${b.lu || !annees ? '' : '<p class="discret">Chargement…</p>'}
      ${annees ? `<div class="champ"><label for="bilan-annee">Année</label>
        <select id="bilan-annee">${annees.map((a) => `<option value="${a}"${a === b.annee ? ' selected' : ''}>${a}</option>`).join('')}</select></div>` : ''}`;
  }
  function brancherHautBilan() {
    const b = etat.bilan;
    ecran.querySelectorAll('[data-vue-bilan]').forEach((x) => x.addEventListener('click', () => { b.vue = x.dataset.vueBilan; afficherBilan(); }));
    const annee = document.getElementById('bilan-annee');
    if (annee) annee.addEventListener('change', (ev) => { b.annee = Number(ev.target.value); b.point = null; afficherBilan(); });
  }
  function afficherBilan(alerte) {
    changerVue('bilan');
    etat.achatOuvert = null;
    etat.articleOuvert = null;
    const b = etat.bilan;
    const maintenant = new Date();
    const anneeCourante = maintenant.getFullYear();
    const annees = C.anneesBilan(b.achats, b.sorties, anneeCourante);
    if (!annees.includes(b.annee)) b.annee = anneeCourante;
    if (b.vue === 'stats') return afficherStats(alerte, annees);
    if (b.vue === 'export') return afficherExport(alerte);
    const bilan = C.bilanMensuel(b.annee, b.achats, b.sorties, b.couts);
    const dernier = b.annee === anneeCourante ? maintenant.getMonth() + 1 : 12; // choix 49
    const cumul = C.beneficeCumule(bilan, b.annee > anneeCourante ? 0 : dernier);
    if (!cumul.some((c) => c.mois === b.point)) b.point = cumul.length ? cumul[cumul.length - 1].mois : null;
    const periode = b.periode === 'tout' ? null : b.periode === 'annee' ? { annee: b.annee } : { annee: b.annee, mois: Number(b.periode) };
    const barres = C.ventesParCategorie(b.sorties, b.categories, periode);
    const plusGrande = Math.max(1, ...barres.map((x) => x.n));
    const chiffres = (m) => `<div class="chiffres">
        <span class="depense">Dépensé <b>${e(C.formatMontant(m.depense))}</b></span>
        <span class="encaisse">Encaissé <b>${e(C.formatMontant(m.encaisse))}</b></span>
        <span class="benefice">Bénéfice <b>${e(C.formatMontant(m.benefice))}</b></span>
      </div>`;
    const mois = bilan.mois.map((m) => `<li class="element mois" data-mois="${m.mois}">
        <span class="nom">${e(majuscule(NOMS_MOIS[m.mois - 1]))}</span>${chiffres(m)}
        ${m.sansVente ? `<span class="sans-vente">dont sorti sans vente : ${e(C.formatMontant(m.sansVente))}</span>` : ''}
      </li>`).join('');
    const choixPeriode = [['tout', 'Tout'], ['annee', `Année ${b.annee}`], ...NOMS_MOIS.map((n, k) => [String(k + 1), `${majuscule(n)} ${b.annee}`])]
      .map(([v, t]) => `<option value="${e(v)}"${v === b.periode ? ' selected' : ''}>${e(t)}</option>`).join('');
    const lignesBarres = barres.map((x) => `<li class="barre">
        <span class="nom">${e(x.categorie)}</span>
        <span class="trait"><span class="plein" data-largeur="${((100 * x.n) / plusGrande).toFixed(1)}"></span><span class="valeur">${e(String(x.n))}</span></span>
      </li>`).join('');
    const choisi = cumul.find((c) => c.mois === b.point);
    ecran.innerHTML = `${hautBilan(alerte, annees)}
      <h3>Mois par mois</h3>
      <ul class="liste" id="bilan-mois" data-annee="${b.annee}"${b.lu ? ' data-lu="1"' : ''}>${mois}</ul>
      <div class="element" id="bilan-total"><span class="nom">Total ${b.annee}</span>${chiffres(bilan.total)}
        ${bilan.total.sansVente ? `<span class="sans-vente">dont sorti sans vente : ${e(C.formatMontant(bilan.total.sansVente))}</span>` : ''}</div>
      <h3>Ce qu'on vend le plus</h3>
      <div class="champ"><label for="bilan-periode">Période</label><select id="bilan-periode">${choixPeriode}</select></div>
      ${barres.length ? `<ul class="liste" id="barres" data-periode="${e(b.periode)}">${lignesBarres}</ul>`
        : `<p class="discret" id="barres" data-periode="${e(b.periode)}">Aucune vente sur cette période.</p>`}
      <h3>Bénéfice sur l'année</h3>
      ${cumul.length ? `${dessinerCourbe(cumul, b.point)}
        <p class="valeur-courbe" id="courbe-valeur">${choisi ? e(`${NOMS_MOIS[choisi.mois - 1]} : ${C.formatMontant(choisi.cumul)}`) : ''}</p>`
        : '<p class="discret">Cette année n\'a pas commencé.</p>'}`;
    // S-1 : largeur posée par le JS, pas de style en ligne (refusé par la règle CSP).
    ecran.querySelectorAll('#barres .plein').forEach((x) => { x.style.width = `${x.dataset.largeur}%`; });
    brancherHautBilan();
    document.getElementById('bilan-periode').addEventListener('change', (ev) => { b.periode = ev.target.value; afficherBilan(); });
    // Toucher la courbe : le mois le plus proche du doigt (toute la courbe est la cible, EG-5).
    const svg = document.getElementById('courbe');
    if (svg) svg.addEventListener('click', (ev) => {
      const r = svg.getBoundingClientRect();
      const k = cumul.length < 2 ? 0 : Math.round(((ev.clientX - r.left) / r.width * 320 - 12) / ((320 - 24) / (cumul.length - 1)));
      b.point = cumul[Math.max(0, Math.min(cumul.length - 1, k))].mois;
      afficherBilan();
    });
  }

  // ---------- Exporter (US-13.1, choix 59 à 61, DC-89, DC-91) : un fichier CSV par bouton ----------
  const FICHIERS_EXPORT = [['achats', 'Achats'], ['articles', 'Articles'], ['ventes', 'Ventes'], ['reglements', 'Règlements'], ['listes', 'Listes']];
  function afficherExport(alerte) {
    const b = etat.bilan;
    if (!alerte && b.erreurExport && !b.preparation) { alerte = b.erreurExport; b.erreurExport = ''; }
    const boutons = FICHIERS_EXPORT.map(([q, t]) => `<button type="button" data-export="${q}"${b.preparation ? ' disabled' : ''}>${b.preparation === q ? 'Préparation…' : t}</button>`).join('');
    ecran.innerHTML = `${hautBilan(alerte, null)}
      <p>Un fichier par bouton, à ouvrir dans Excel. Il reprend tout depuis le début, au moment où tu appuies : de préférence quand personne ne saisit.</p>
      <div class="boutons-export" id="export">${boutons}</div>`;
    brancherHautBilan();
    ecran.querySelectorAll('[data-export]').forEach((x) => x.addEventListener('click', () => exporter(x.dataset.export)));
  }
  // Tout est lu avant de fabriquer le fichier : une coupure ne télécharge rien à moitié (DC-91).
  async function texteExport(quoi) {
    const lieux = () => toutLire('achats_resume', 'id, lieu');
    const articles = () => toutLire('articles_etat', 'id, achat_id, date_achat, rang, categorie_nom, sous_categorie_nom, marque_nom, detail, emplacement, cout_centimes');
    switch (quoi) {
      case 'achats':
        return C.csvAchats(await toutLire('achats_resume', 'id, date_achat, lieu, prix_centimes, paye_par, nb_articles, consommable, detail, cree_par, cree_le'), etat.profils);
      case 'articles': {
        const [arts, sorties, achats] = await Promise.all([articles(), toutLire('sorties', 'id, article_id, motif, date_sortie'), lieux()]);
        return C.csvArticles(arts, sorties, achats);
      }
      case 'ventes': {
        const [sorties, arts, achats] = await Promise.all([
          toutLire('sorties', 'id, article_id, motif, date_sortie, prix_centimes, frais_centimes, encaisse_par'), articles(), lieux()]);
        return C.csvVentes(sorties, arts, achats, etat.profils);
      }
      case 'reglements':
        return C.csvReglements(await toutLire('reglements', 'id, date_reglement, montant_centimes, de, a'), etat.profils);
      default: {
        const [cats, sous, marques] = await Promise.all([toutLire('categories', 'id, nom, masque'),
          toutLire('sous_categories', 'id, categorie_id, nom, masque'), toutLire('marques', 'id, nom, masque')]);
        return C.csvListes(cats, sous, marques);
      }
    }
  }
  function telecharger(nom, texte) {
    const url = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function exporter(quoi) {
    const b = etat.bilan;
    if (b.preparation) return;
    b.preparation = quoi;
    b.erreurExport = '';
    // Hors de la vue « Exporter », l'erreur attend le retour sur la vue (relecture m4).
    const ici = () => etat.vue === 'bilan' && b.vue === 'export';
    try {
      if (ici()) afficherBilan();
      telecharger(C.nomFichierCsv(quoi, new Date()), await texteExport(quoi));
    } catch (err) {
      b.erreurExport = messageErreur(err);
    } finally {
      b.preparation = null; // jamais de boutons bloqués sur « Préparation… » (relecture m3)
    }
    if (ici()) afficherBilan();
  }

  // ---------- Statistiques (US-12, choix 50 à 58, DC-78 à DC-81) : listes chiffrées, période et catégorie ----------
  function afficherStats(alerte, annees) {
    const b = etat.bilan;
    const st = b.stats;
    const cats = [...new Set(b.articles.map((a) => a.categorie_nom))].sort((x, y) => C.cleNom(x).localeCompare(C.cleNom(y), 'fr'));
    if (st.categorie && !cats.includes(st.categorie) && b.lu) st.categorie = '';
    const periode = st.periode === 'tout' ? null : st.periode === 'annee' ? { annee: b.annee } : { annee: b.annee, mois: Number(st.periode) };
    const cat = st.categorie || null;
    const toutes = C.ventesDetaillees(b.sorties, b.articles, b.achats);
    const ventes = C.filtrerVentes(toutes, periode, cat);
    const assez = ventes.length >= C.ASSEZ_DE_VENTES;
    const lignes = (l, type, nom = (x) => x.nom) => `<ul class="liste">${l.map((x) => `<li class="element ligne-stat">
        <span class="nom">${e(nom(x))}</span><span class="valeurs">${e(C.texteStat(type, x))}</span></li>`).join('')}</ul>`;
    const PAS_ASSEZ = '<p class="discret pas-assez">Pas encore assez de ventes</p>';
    const bloc = (cle, titre, corps, attr = '') => `<section class="stat" data-stat="${cle}"${attr}><h3>${e(titre)}</h3>${corps}</section>`;
    const sale = (cle, titre, f) => bloc(cle, titre, assez ? f() : PAS_ASSEZ);
    // Saisonnalité : toutes années, la période est ignorée ; seulement la catégorie (choix 57).
    const saison = C.filtrerVentes(toutes, null, cat);
    const dort = C.stockQuiDort(b.articles, st.jours, C.dateDuJour(), cat);
    const reste = dort.n - Math.min(50, dort.n);
    const choixPeriode = [['tout', 'Tout'], ['annee', `Année ${b.annee}`], ...NOMS_MOIS.map((n, k) => [String(k + 1), `${majuscule(n)} ${b.annee}`])]
      .map(([v, t]) => `<option value="${e(v)}"${v === st.periode ? ' selected' : ''}>${e(t)}</option>`).join('');
    const choixCat = [['', 'Toutes'], ...cats.map((c) => [c, c])]
      .map(([v, t]) => `<option value="${e(v)}"${v === st.categorie ? ' selected' : ''}>${e(t)}</option>`).join('');
    ecran.innerHTML = `${hautBilan(alerte, annees)}
      <div class="champ"><label for="stat-periode">Période</label><select id="stat-periode">${choixPeriode}</select></div>
      <div class="champ"><label for="stat-categorie">Catégorie</label><select id="stat-categorie">${choixCat}</select></div>
      <div id="stats" data-periode="${e(st.periode)}" data-categorie="${e(st.categorie)}"${b.lu ? ' data-lu="1"' : ''}>
        ${sale('rentables-categorie', 'Catégories rentables', () => lignes(C.rentables(ventes, 'categorie'), 'rentables'))}
        ${sale('rentables-sous_categorie', 'Sous-catégories rentables', () => lignes(C.rentables(ventes, 'sous_categorie'), 'rentables'))}
        ${sale('rentables-marque', 'Marques rentables', () => lignes(C.rentables(ventes, 'marque'), 'rentables'))}
        ${sale('delais', 'Délai de vente', () => lignes(C.delaisDeVente(ventes), 'delais'))}
        ${bloc('dort', 'Stock qui dort', `
          <div class="champ"><label for="stat-jours">Stock qui dort depuis plus de (jours)</label>
            <input id="stat-jours" inputmode="numeric" autocomplete="off" value="${e(st.saisie == null ? String(st.jours) : st.saisie)}"></div>
          <p class="erreur" role="alert" id="msg-jours">${e(st.erreur)}</p>
          <p class="total-dort">${e(C.texteStat('dort-total', dort))}</p>
          ${dort.n ? lignes(dort.articles.slice(0, 50), 'dort', C.nomArticleDort) : ''}
          ${reste ? `<p class="discret">${e(`… et ${reste} ${reste > 1 ? 'autres' : 'autre'}`)}</p>` : ''}`, ` data-jours="${st.jours}"`)}
        ${sale('lieux', 'Meilleurs lieux d\'achat', () => lignes(C.meilleursLieux(toutes, b.articles, b.achats, periode, cat), 'lieux'))}
        ${sale('prix', 'Prix de vente moyen', () => lignes(C.prixMoyens(ventes), 'prix'))}
        ${bloc('saison', 'Saisonnalité (toutes années)', saison.length >= C.ASSEZ_DE_VENTES
          ? lignes(C.saisonnalite(saison), 'saison', (x) => majuscule(NOMS_MOIS[x.mois - 1])) : PAS_ASSEZ)}
      </div>`;
    brancherHautBilan();
    document.getElementById('stat-periode').addEventListener('change', (ev) => { st.periode = ev.target.value; afficherBilan(); });
    document.getElementById('stat-categorie').addEventListener('change', (ev) => { st.categorie = ev.target.value; afficherBilan(); });
    // N validé à la sortie du champ ; refusé : message, ancien N gardé, saisie laissée pour être corrigée (choix 54).
    document.getElementById('stat-jours').addEventListener('change', (ev) => {
      const r = C.lireJours(ev.target.value);
      if (r.erreur) { st.saisie = ev.target.value; st.erreur = r.erreur; } else { st.jours = r.jours; st.saisie = null; st.erreur = ''; }
      afficherBilan();
    });
  }

  // ---------- Listes (US-7.4 à US-7.7, DC-56, DC-105, DC-107) : ajouter, renommer ; catégories et sous-catégories se suppriment, les marques se masquent ----------
  const LISTES = [['categorie', 'Catégories'], ['sous_categorie', 'Sous-catégories'], ['marque', 'Marques']];
  async function chargerGestion() {
    const rs = await Promise.all([
      db.from('categories').select('id, nom, masque'),
      db.from('sous_categories').select('id, categorie_id, nom, masque'),
      db.from('marques').select('id, nom, masque'),
    ]);
    const err = rs.find((r) => r.error);
    if (err) throw avecStatut(err).error;
    const trier = (l) => l.sort((a, b) => C.cleNom(a.nom).localeCompare(C.cleNom(b.nom), 'fr'));
    etat.gestion.elements = { categorie: trier(rs[0].data), sous_categorie: trier(rs[1].data), marque: trier(rs[2].data) };
  }
  // Refus de la base pour un nom (choix 13, 34, 39) : son texte est déjà celui de l'écran.
  function messageListe(err) {
    if (err && ['23505', '23514', '22023'].includes(err.code) && err.message) return err.message;
    return messageErreur(err, true);
  }
  function afficherListes(alerte) {
    changerVue(etat.gestion.renomme ? 'saisie' : 'listes'); // un renommage ouvert est une saisie : ni rechargement ni changement d'onglet (DC-19)
    etat.achatOuvert = null;
    etat.articleOuvert = null;
    dessinerListes(alerte);
  }
  // Redessine sans changer d'écran : un chargement en cours n'est pas perdu (choix d'une liste, d'une catégorie).
  function dessinerListes(alerte) {
    const g = etat.gestion;
    const cats = g.elements.categorie;
    if (!cats.some((c) => c.id === g.categorie)) g.categorie = (cats.find((c) => !c.masque) || cats[0] || {}).id || null;
    const tous = g.liste === 'sous_categorie' ? g.elements.sous_categorie.filter((s) => s.categorie_id === g.categorie) : g.elements[g.liste];
    const occupe = g.renomme ? ' disabled' : '';
    const supprimable = g.liste === 'categorie' || g.liste === 'sous_categorie';
    const ligne = (x) => {
      if (x.id === g.renomme) {
        return `<li class="element"><form id="f-renommer" class="formulaire" novalidate>
          <label>Renommer en<input name="nom" autocomplete="off" value="${e(x.nom)}"></label>
          <div class="actions"><button type="submit">Enregistrer</button><button type="button" class="secondaire" id="btn-annuler-renommer">Annuler</button></div>
        </form></li>`;
      }
      // Catégorie et sous-catégorie : « Supprimer » à la place de « Masquer » (US-7.6, US-7.7) ; les marques gardent « Masquer ».
      // Une sous-catégorie masquée (restauration) s'affiche comme les autres : pas de « Réafficher » (choix 74).
      const bouton = (act, texte) => `<button type="button" class="secondaire" data-act="${act}" data-id="${e(x.id)}"${occupe}>${texte}</button>`;
      const retirer = supprimable ? bouton('supprimer', 'Supprimer') : bouton('masquer', 'Masquer');
      const boutons = x.masque && g.liste !== 'sous_categorie'
        ? `${bouton('afficher', 'Réafficher')}${supprimable ? retirer : ''}`
        : `${bouton('renommer', 'Renommer')}${retirer}`;
      return `<li class="element"><span class="nom">${e(x.nom)}</span><div class="actions">${boutons}</div></li>`;
    };
    const visibles = tous.filter((x) => !x.masque || g.liste === 'sous_categorie');
    const masques = tous.filter((x) => x.masque && g.liste !== 'sous_categorie');
    const tapait = document.activeElement && document.activeElement.closest('#f-ajout'); // un rechargement ne coupe pas la frappe (DC-19)
    ecran.innerHTML = `
      <h2>Listes</h2>
      <div class="choix-liste">${LISTES.map(([k, t]) =>
        `<button type="button" data-liste="${k}" aria-pressed="${k === g.liste}"${occupe}>${t}</button>`).join('')}</div>
      ${g.liste === 'sous_categorie' ? `<label class="champ-liste">Catégorie<select id="l-cat"${occupe}>${cats.map((c) =>
        `<option value="${e(c.id)}"${c.id === g.categorie ? ' selected' : ''}>${e(c.nom)}${c.masque ? ' (masquée)' : ''}</option>`).join('')}</select></label>` : ''}
      <form id="f-ajout" class="ajout" novalidate>
        <label>Nouveau nom<input name="nom" autocomplete="off" value="${e(g.nouveau)}"${occupe}></label>
        <button type="submit"${occupe}>Ajouter</button>
      </form>
      <p class="erreur" role="alert" id="msg">${e(alerte || '')}</p>
      ${visibles.length ? `<ul class="liste" id="visibles">${visibles.map(ligne).join('')}</ul>` : '<p class="discret">Aucun nom.</p>'}
      ${masques.length ? `<h3>Masqués</h3><ul class="liste" id="masques">${masques.map(ligne).join('')}</ul>` : ''}`;
    const msg = document.getElementById('msg');
    // Action sur la base, puis listes relues (saisie comprise, DC-56). Échec : rien n'a changé, le texte tapé reste.
    async function agir(fonction, args, apres) {
      // Seuls les contrôles actifs sont bloqués puis rendus : ceux bloqués par un renommage ouvert le restent.
      const actifs = [...ecran.querySelectorAll('button, input, select')].filter((x) => !x.disabled);
      actifs.forEach((x) => { x.disabled = true; });
      const { data, error } = await rpc(fonction, args);
      if (error) {
        actifs.forEach((x) => { x.disabled = false; });
        msg.textContent = messageListe(error);
        return;
      }
      g.renomme = null;
      if (fonction === 'ajouter_element') g.nouveau = '';
      const n = changerVue('listes');
      try { await Promise.all([chargerListes(), chargerGestion()]); } catch (err) {
        if (n === gen) afficherListes(`Enregistré, mais la liste n'a pas pu être relue : ${messageErreur(err)}`);
        return;
      }
      if (n === gen) afficherListes(apres ? apres(data) : '');
    }
    ecran.querySelectorAll('[data-liste]').forEach((b) => b.addEventListener('click', () => {
      g.liste = b.dataset.liste;
      dessinerListes();
    }));
    const sel = document.getElementById('l-cat');
    if (sel) sel.addEventListener('change', () => { g.categorie = Number(sel.value); dessinerListes(); });
    const fa = document.getElementById('f-ajout');
    fa.nom.addEventListener('input', () => { g.nouveau = fa.nom.value; });
    if (tapait) { fa.nom.focus(); fa.nom.setSelectionRange(g.nouveau.length, g.nouveau.length); } // curseur en fin de texte
    fa.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (!fa.nom.value.trim()) { msg.textContent = 'Indique un nom'; return; }
      const long = C.messageLongueur('Le nom', fa.nom.value, 200, true);
      if (long) { msg.textContent = long; return; }
      agir('ajouter_element', { p_liste: g.liste, p_nom: fa.nom.value, p_categorie: g.liste === 'sous_categorie' ? g.categorie : null },
        (d) => (d && d.deja ? 'Déjà dans la liste' : ''));
    });
    ecran.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const idEl = Number(b.dataset.id);
      if (b.dataset.act === 'renommer') { g.renomme = idEl; afficherListes(); document.querySelector('#f-renommer input').focus(); return; }
      if (b.dataset.act === 'supprimer') {
        const sous = g.liste === 'sous_categorie';
        const x = g.elements[g.liste].find((c) => c.id === idEl);
        const question = sous ? `Supprimer la sous-catégorie ${x ? x.nom : ''} ?`
          : `Supprimer la catégorie ${x ? x.nom : ''} ? Ses sous-catégories seront supprimées aussi.`;
        // Refus de la base (articles qui l'utilisent) : affiché tel quel dans la zone de message (agir).
        confirmer(question, 'Supprimer', async () => {
          document.getElementById('confirmation').remove();
          await agir(sous ? 'supprimer_sous_categorie' : 'supprimer_categorie', { p_id: idEl },
            (d) => (d && d.supprime === false ? 'Déjà supprimée sur l\'autre téléphone' : ''));
        });
        return;
      }
      agir('masquer_element', { p_liste: g.liste, p_id: idEl, p_masque: b.dataset.act === 'masquer' });
    }));
    const fr = document.getElementById('f-renommer');
    if (fr) {
      fr.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (!fr.nom.value.trim()) { msg.textContent = 'Indique un nom'; return; }
        const long = C.messageLongueur('Le nom', fr.nom.value, 200, true);
        if (long) { msg.textContent = long; return; }
        agir('renommer_element', { p_liste: g.liste, p_id: g.renomme, p_nom: fr.nom.value });
      });
      document.getElementById('btn-annuler-renommer').addEventListener('click', () => { g.renomme = null; etat.vue = 'listes'; dessinerListes(); });
    }
  }

  // ---------- Stock (DC-33, DC-34) ----------
  const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  function nomArticle(a) {
    return `${a.categorie_nom || ''}${a.sous_categorie_nom ? ` › ${a.sous_categorie_nom}` : ''}${a.marque_nom ? ` · ${a.marque_nom}` : ''}`;
  }
  function infoArticle(a) {
    return `Acheté le ${C.formatDate(a.date_achat)} · ${C.texteJours(C.joursEnStock(a.date_achat, C.dateDuJour()))} · coût ${C.formatMontant(a.cout_centimes)}`;
  }
  function optionsFiltre(liste, choisi, tous) {
    return `<option value="">${tous}</option>` + liste.map((v) =>
      `<option value="${e(v.id)}"${v.id === choisi ? ' selected' : ''}>${e(`${v.nom} (${v.nombre})`)}</option>`).join('');
  }

  function afficherStock(alerte) {
    changerVue('stock');
    const s = etat.stock;
    s.filtres = C.ajusterFiltres(s.filtres, s.articles);
    const f = s.filtres;
    const tout = C.resumeStock(s.articles);
    const choix = C.choixFiltres(s.articles, f.categorie);
    ecran.innerHTML = `
      <p class="bandeau" role="status" id="bandeau">${e(s.bandeau)}</p>
      ${s.bandeau && s.derniereSortie ? `<button type="button" id="btn-annuler-vente" class="secondaire">${s.derniereSortie.motif === 'vendu' ? 'Annuler cette vente' : 'Remettre en stock'}</button>` : ''}
      <p class="erreur" role="alert" id="stock-msg">${e(alerte || '')}</p>
      <p class="resume" id="stock-resume">${e(`${pluriel(tout.nombre, 'article', 'articles')} en stock, valeur ${C.formatMontant(tout.valeurCentimes)}`)}</p>
      <div class="filtres">
        <div class="champ"><label for="f-categorie">Catégorie</label><select id="f-categorie">${optionsFiltre(choix.categories, f.categorie, 'Toutes')}</select></div>
        <div class="champ"><label for="f-sous">Sous-catégorie</label><select id="f-sous"${f.categorie ? '' : ' disabled'}>${optionsFiltre(choix.sousCategories, f.sousCategorie, 'Toutes')}</select></div>
        <div class="champ"><label for="f-marque">Marque</label><select id="f-marque">${optionsFiltre(choix.marques, f.marque, 'Toutes')}</select></div>
        <div class="champ"><label for="f-tri">Trier</label><select id="f-tri">
          <option value="ancien"${s.tri === 'ancien' ? ' selected' : ''}>Plus ancien d'abord</option>
          <option value="categorie"${s.tri === 'categorie' ? ' selected' : ''}>Par catégorie</option></select></div>
        <label class="large">Rechercher<input type="search" id="f-texte" value="${e(f.texte)}" autocomplete="off" enterkeyhint="search"></label>
      </div>
      <div id="stock-resultats"></div>`;
    // Les listes rendent du texte ; les id de catégorie, sous-catégorie et marque sont des nombres en base.
    const changer = (cle, valeur) => {
      s.filtres = { ...s.filtres, [cle]: cle === 'texte' || valeur === '' ? valeur : Number(valeur) };
      if (cle === 'categorie') s.filtres.sousCategorie = ''; // changer de catégorie remet « toutes »
      s.nbAffiches = PAGE;
    };
    // Erreur de toucher juste après une vente : l'annuler tout de suite (DC-42).
    const annulerVente = document.getElementById('btn-annuler-vente');
    if (annulerVente) annulerVente.addEventListener('click', () => {
      const sortie = s.derniereSortie;
      confirmer(C.texteConfirmationAnnulation(sortie), 'Oui, remettre en stock', async () => {
        const { error } = await rpc('annuler_sortie', { p_id: sortie.id });
        if (error) return messageErreur(error, true);
        s.bandeau = '';
        s.derniereSortie = null;
        afficherStock();
        recharger();
      });
    });
    document.getElementById('f-categorie').addEventListener('change', (ev) => { changer('categorie', ev.target.value); afficherStock(); });
    document.getElementById('f-sous').addEventListener('change', (ev) => { changer('sousCategorie', ev.target.value); dessinerResultats(); });
    document.getElementById('f-marque').addEventListener('change', (ev) => { changer('marque', ev.target.value); dessinerResultats(); });
    document.getElementById('f-tri').addEventListener('change', (ev) => { s.tri = ev.target.value; s.nbAffiches = PAGE; dessinerResultats(); });
    // Le texte ne redessine que les résultats : le champ garde le focus pendant la frappe.
    document.getElementById('f-texte').addEventListener('input', (ev) => { changer('texte', ev.target.value); dessinerResultats(); });
    dessinerResultats();
  }

  function dessinerResultats() {
    const s = etat.stock;
    const zone = document.getElementById('stock-resultats');
    if (!zone) return;
    const choisis = C.trierStock(C.filtrerStock(s.articles, s.filtres), s.tri);
    const actif = C.filtreActif(s.filtres);
    const vus = choisis.slice(0, s.nbAffiches);
    const r = C.resumeStock(choisis);
    let corps;
    if (!s.articles.length) corps = '<p class="discret">Rien en stock</p>';
    else if (!choisis.length) corps = '<p class="discret">Aucun article ne correspond</p>';
    else {
      corps = `<ul class="liste">${vus.map((a) => `
        <li><button type="button" class="stock-article${a.photo ? ' avec-photo' : ''}" data-id="${e(a.id)}">
          ${a.photo ? `<img class="vignette" alt="" data-photo="${e(`${a.photo}-v.jpg`)}">` : ''}
          <span class="textes">
          <span class="nom">${e(nomArticle(a))}</span>
          ${a.detail ? `<span class="detail">${e(a.detail)}</span>` : ''}
          ${a.emplacement ? `<span class="info discret emplacement">${e(`Emplacement : ${a.emplacement}`)}</span>` : ''}
          <span class="info discret">${e(infoArticle(a))}</span>
          </span>
        </button></li>`).join('')}</ul>`;
    }
    zone.innerHTML = `
      ${actif ? `<p class="resume" id="stock-filtre">${e(`${pluriel(r.nombre, 'affiché', 'affichés')}, valeur ${C.formatMontant(r.valeurCentimes)}`)}</p>
        <button type="button" id="btn-effacer" class="secondaire">Effacer les filtres</button>` : ''}
      ${corps}
      ${choisis.length > vus.length ? '<button type="button" id="btn-stock-plus" class="secondaire principal">Voir plus</button>' : ''}`;
    const effacer = document.getElementById('btn-effacer');
    if (effacer) effacer.addEventListener('click', () => {
      s.filtres = { categorie: '', sousCategorie: '', marque: '', texte: '' };
      s.nbAffiches = PAGE;
      afficherStock();
    });
    const plus = document.getElementById('btn-stock-plus');
    if (plus) plus.addEventListener('click', () => { s.nbAffiches += PAGE; dessinerResultats(); });
    const parId = new Map(vus.map((a) => [a.id, a]));
    zone.querySelectorAll('.stock-article').forEach((b) => b.addEventListener('click', () => afficherVente(parId.get(b.dataset.id))));
    chargerVignettes(zone);
  }

  // ---------- Vente ou sortie d'un article (DC-29, DC-30, DC-34, DC-36) ----------
  const MOTIFS = [['vendu', 'Vendu'], ['donne', 'Donné'], ['perdu', 'Perdu'], ['garde', 'Gardé']];
  // sortie : la vente ou sortie à corriger, depuis la fiche (tranche 3) ; absente, nouvelle vente depuis le stock.
  // brouillon : vente reprise à l'ouverture de l'appli (DC-44), même id.
  function afficherVente(a, sortie, brouillon) {
    if (!sortie && !brouillon) { const ex = brouillonEnAttente(); if (ex) return void proposerReprise(ex, () => afficherVente(a)); } // RD-2, US-16.6
    changerVue('saisie'); // même garde que la saisie d'achat : ni rechargement ni « Rafraîchir » n'effacent la saisie
    etat.saisieAvecBrouillon = !sortie;
    if (!sortie) { etat.stock.bandeau = ''; etat.stock.derniereSortie = null; }
    // tiré à l'ouverture, gardé jusqu'au succès, même si le motif change (DC-30)
    const idEnvoi = sortie ? sortie.id : brouillon ? brouillon.id : C.nouvelId();
    const compte = etat.moi.id;
    const aujourdhui = C.dateDuJour();
    const motifBrouillon = brouillon && MOTIFS.some(([v]) => v === brouillon.champs.motif) ? brouillon.champs.motif : null;
    let motif = sortie ? sortie.motif : motifBrouillon || 'vendu';
    let echec = false; // après un échec d'envoi, le bouton devient « Réessayer » (DC-43)
    const texteBouton = () => (echec ? 'Réessayer' : sortie ? 'Enregistrer' : motif === 'vendu' ? 'Enregistrer la vente' : 'Sortir du stock');
    const encaisse = sortie && sortie.encaisse_par ? sortie.encaisse_par : etat.moi.id;
    ecran.innerHTML = `
      <form id="f-vente" class="formulaire" novalidate>
        ${enteteSaisie(sortie ? 'Modifier la vente' : 'Vendre ou sortir')}
        <div class="rappel">
          <p><strong>${e(nomArticle(a))}</strong></p>
          ${a.detail ? `<p>${e(a.detail)}</p>` : ''}
          ${a.emplacement ? `<p>${e(`Emplacement : ${a.emplacement}`)}</p>` : ''}
          <p class="discret">${e(infoArticle(a))}</p>
        </div>
        <div class="motifs" role="group" aria-label="Motif">
          ${MOTIFS.map(([v, t]) => `<button type="button" data-motif="${v}" aria-pressed="${v === motif}">${t}</button>`).join('')}
        </div>
        <label>Date<input type="date" name="date_sortie" value="${e(sortie ? sortie.date_sortie : aujourdhui)}" min="${e(a.date_achat)}" max="${e(aujourdhui)}" required></label>
        <div id="champs-vente" class="formulaire"${motif === 'vendu' ? '' : ' hidden'}>
          <label>Prix de vente<input name="prix" inputmode="decimal" autocomplete="off" placeholder="12,50" value="${e(sortie ? C.montantSaisie(sortie.prix_centimes) : '')}"></label>
          <label>Frais<input name="frais" inputmode="decimal" autocomplete="off" placeholder="0" value="${e(sortie ? C.montantSaisie(sortie.frais_centimes) : '')}"></label>
          <label>Encaissé par<select name="encaisse_par">${etat.profils.map((p) =>
            `<option value="${e(p.id)}"${p.id === encaisse ? ' selected' : ''}>${e(p.prenom)}</option>`).join('')}</select></label>
        </div>
        <p class="erreur" role="alert" id="msg"></p>
        <button type="button" id="btn-retour-stock" class="secondaire" hidden>Retour au stock</button>
        <button type="submit" class="principal">${texteBouton()}</button>
      </form>`;
    const f = document.getElementById('f-vente');
    const bouton = f.querySelector('[type=submit]');
    const msg = document.getElementById('msg');
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });
    // Brouillon : pas pour une correction (DC-44) ; réécrit à chaque frappe ou choix.
    const noter = () => {
      if (sortie) return;
      const champs = { motif };
      for (const n of CHAMPS_VENTE) champs[n] = f[n].value;
      C.ecrireBrouillon(stockage, compte, { type: 'vente', id: idEnvoi, cible: a.id, champs });
    };
    if (brouillon) {
      for (const n of CHAMPS_VENTE) remplir(f[n], brouillon.champs[n]);
      msg.textContent = BROUILLON_RETROUVE;
    }
    f.addEventListener('input', noter);
    f.addEventListener('change', noter);
    f.querySelectorAll('[data-motif]').forEach((b) => b.addEventListener('click', () => {
      motif = b.dataset.motif;
      f.querySelectorAll('[data-motif]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      document.getElementById('champs-vente').hidden = motif !== 'vendu';
      bouton.textContent = texteBouton();
      noter();
    }));
    const retourStock = () => {
      if (!sortie) C.effacerBrouillon(stockage, compte); // Annuler, ou article parti sur l'autre téléphone
      if (!etat.moi) return afficherConnexion('Reconnecte-toi');
      if (sortie) return ouvrirArticle(a.id);
      afficherStock(); // tout de suite, avec le stock en mémoire : la vente quitte l'écran sans attendre le réseau
      recharger();
    };
    document.getElementById('btn-annuler').addEventListener('click', retourStock);
    document.getElementById('btn-retour-stock').addEventListener('click', retourStock);
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      msg.textContent = '';
      const date = f.date_sortie.value;
      if (!date) { msg.textContent = 'Indique la date'; return; }
      if (date > C.dateDuJour()) { msg.textContent = 'La date ne peut pas être dans le futur'; return; }
      if (date < a.date_achat) { msg.textContent = 'La date ne peut pas être avant l\'achat'; return; }
      const p = { id: idEnvoi, article_id: a.id, motif, date_sortie: date };
      if (motif === 'vendu') {
        const prix = C.lireMontant(f.prix.value);
        if (prix.erreur) { msg.textContent = prix.erreur; return; }
        const frais = C.lireFrais(f.frais.value);
        if (frais.erreur) { msg.textContent = frais.erreur; return; }
        Object.assign(p, { prix_centimes: prix.centimes, frais_centimes: frais.centimes, encaisse_par: f.encaisse_par.value });
      }
      const annuler = document.getElementById('btn-annuler');
      bouton.disabled = true;
      annuler.disabled = true; // la réponse redessine l'écran : rien ne doit l'avoir quitté avant
      let data, err;
      ({ data, error: err } = await rpc(sortie ? 'modifier_sortie' : 'enregistrer_sortie', { p }));
      bouton.disabled = false;
      annuler.disabled = false;
      if (err) {
        if (sortie && estSupprimee(err)) return retourListe(SUPPRIMEE);
        if (err.code === '23505' || estSupprimee(err)) {
          msg.textContent = err.code === '23505' ? 'Cet article n\'est plus en stock : il a été vendu ou sorti sur l\'autre téléphone' : SUPPRIMEE;
          etat.stock.articles = etat.stock.articles.filter((x) => x.id !== a.id); // il n'est plus en stock
          document.getElementById('btn-retour-stock').hidden = false;
        } else {
          msg.textContent = messageErreur(err, true);
          echec = true;
          bouton.textContent = texteBouton();
        }
        return;
      }
      if (sortie) return ouvrirArticle(a.id);
      C.effacerBrouillon(stockage, compte);
      // Bandeau d'après la réponse de la base, pas d'après le formulaire (DC-29 étape 7, DC-30).
      etat.stock.bandeau = C.texteBandeau(data);
      etat.stock.derniereSortie = data;
      // Tout de suite, avec le stock en mémoire moins l'article : l'écran de vente part sans attendre le réseau.
      etat.stock.articles = etat.stock.articles.filter((x) => x.id !== a.id);
      afficherStock();
      const g = gen; // pris après afficherStock, qui change gen (R-1)
      let articles;
      try {
        [, articles] = await Promise.all([chargerListes(), chargerStock()]);
      } catch (x) {
        if (g !== gen) return;
        const texte = 'Enregistré, mais le stock n\'a pas pu être rechargé : touche Rafraîchir';
        if (!document.getElementById('confirmation')) return afficherStock(texte);
        document.getElementById('stock-msg').textContent = texte;
        return;
      }
      if (g !== gen) return;
      etat.stock.articles = articles;
      // Une confirmation ouverte entre-temps (« Annuler cette vente ») ne doit pas être effacée par le redessin.
      if (!document.getElementById('confirmation')) afficherStock();
    });
  }

  // ---------- Liste des achats ----------
  // Un achat de consommables n'a jamais d'article : marqué « consommables », jamais « à trier » (US-14.3).
  function texteArticles(n, consommable) {
    if (consommable) return '<span class="consommables">consommables</span>';
    if (n === 0) return '<span class="a-trier">à trier</span>';
    return n === 1 ? '1 article' : `${n} articles`;
  }

  function afficherAchats(alerte) {
    changerVue('achats');
    etat.achatOuvert = null;
    etat.articleOuvert = null;
    const lignes = etat.achats.map((a) => `
      <li><button type="button" class="achat" data-id="${e(a.id)}">
        <span class="haut"><span>${e(C.formatDate(a.date_achat))}</span><span class="prix">${e(C.formatMontant(a.prix_centimes))}</span></span>
        <span class="bas"><span>${e(a.lieu || 'Lieu non indiqué')}</span><span>${texteArticles(a.nb_articles, a.consommable)}</span></span>
      </button></li>`).join('');
    ecran.innerHTML = `
      <button type="button" id="btn-nouvel" class="principal">Nouvel achat</button>
      <h2>Achats</h2>
      <p class="erreur" role="alert" id="msg">${e(alerte || '')}</p>
      ${etat.achats.length ? `<ul class="liste">${lignes}</ul>` : '<p class="discret">Aucun achat pour l\'instant.</p>'}
      ${etat.finDeListe ? '' : '<button type="button" id="btn-plus" class="secondaire">Voir plus</button>'}`;
    document.getElementById('btn-nouvel').addEventListener('click', () => afficherSaisie(null));
    ecran.querySelectorAll('.achat').forEach((b) => b.addEventListener('click', () => ouvrirDetail(b.dataset.id)));
    const plus = document.getElementById('btn-plus');
    if (plus) plus.addEventListener('click', async () => {
      const g = gen;
      etat.nbAffiches += PAGE;
      try { await chargerAchats(); } catch (err) { if (g === gen) afficherMessage(messageErreur(err)); return; }
      if (g === gen) afficherAchats();
    });
  }

  // ---------- Détail d'un achat (DC-42) : coûts et états lus en base (articles_etat) ----------
  async function ouvrirDetail(id, alerte) {
    const g = changerVue('detail');
    const [ra, rart] = await Promise.all([
      db.from('achats_resume').select('id, date_achat, lieu, prix_centimes, paye_par, paye_par_prenom, detail, nb_articles, nb_sorties, cree_par, cree_le, modifie_par, modifie_le, consommable')
        .eq('id', id).maybeSingle(),
      db.from('articles_etat').select('id, rang, cree_le, categorie_nom, sous_categorie_nom, marque_nom, detail, cout_centimes, en_stock')
        .eq('achat_id', id).order('rang').order('cree_le').order('id'),
    ]);
    if (g !== gen) return;
    const err = avecStatut(ra).error || avecStatut(rart).error;
    if (err) return afficherMessage(messageErreur(err));
    if (!ra.data) return retourListe(SUPPRIMEE);
    const a = ra.data;
    etat.achatOuvert = a;
    etat.articleOuvert = null;
    const articles = rart.data.map((x) => `
      <li class="article"><button type="button" data-id="${e(x.id)}">
        <span class="nom">${e(nomArticle(x))}${x.detail ? `<span class="discret">${e(x.detail)}</span>` : ''}${x.en_stock ? '' : '<span class="discret">Sorti du stock</span>'}</span>
        <span class="cout">${e(C.formatMontant(x.cout_centimes))}</span>
      </button></li>`).join('');
    ecran.innerHTML = `
      <button type="button" id="btn-retour" class="secondaire">Retour</button>
      <h2>Achat du ${e(C.formatDate(a.date_achat))}</h2>
      <p>${e(a.lieu || 'Lieu non indiqué')} · ${e(C.formatMontant(a.prix_centimes))} · payé par ${e(a.paye_par_prenom)}</p>
      ${a.detail ? `<p class="discret">${e(a.detail)}</p>` : ''}
      <p class="discret" id="qui">${e(C.texteQui(etat.profils, a))}</p>
      <p class="erreur" role="alert" id="msg">${e(alerte || '')}</p>
      <div class="actions">
        <button type="button" id="btn-modifier" class="secondaire">Modifier l'achat</button>
        <button type="button" id="btn-supprimer" class="danger">Supprimer l'achat</button>
      </div>
      <h3>${a.consommable ? 'Consommables : pas d\'articles' : rart.data.length ? texteArticles(a.nb_articles) : 'Articles : à trier'}</h3>
      ${rart.data.length < a.nb_articles ? `<p class="erreur">Seuls ${rart.data.length} articles sur ${a.nb_articles} sont affichés.</p>` : ''}
      <ul class="liste">${articles}</ul>
      ${a.consommable ? '' : '<button type="button" id="btn-ajouter" class="principal">Ajouter des articles</button>'}`;
    document.getElementById('btn-retour').addEventListener('click', () => { afficherAchats(); recharger(); });
    if (!a.consommable) document.getElementById('btn-ajouter').addEventListener('click', () => afficherSaisie(a));
    document.getElementById('btn-modifier').addEventListener('click', () => afficherModifAchat(a));
    document.getElementById('btn-supprimer').addEventListener('click', () => confirmer(
      C.texteConfirmationAchat(a.date_achat, a.nb_articles, a.nb_sorties), 'Oui, supprimer', async () => {
        // Articles lus juste avant, pour effacer leurs photos (US-15.5) ; lecture ratée : fichiers orphelins (DC-106).
        // RR001 garantit qu'aucun article n'a été ajouté entre cette lecture et la suppression (RD-2).
        const rp = await db.from('articles').select('id').eq('achat_id', a.id).then((r) => r, () => ({ data: null }));
        // Nombres montés dans la confirmation : la base refuse s'ils ont changé (DC-41, RR001).
        const { error } = await rpc('supprimer_achat', { p_id: a.id, p_articles: a.nb_articles, p_sorties: a.nb_sorties });
        if (error && error.code === 'RR001') return void ouvrirDetail(a.id, LOT_CHANGE);
        if (error) return messageErreur(error, true);
        effacerDossiers((rp.data || []).map((x) => x.id));
        retourListe();
      }));
    ecran.querySelectorAll('.article button').forEach((b) => b.addEventListener('click', () => ouvrirArticle(b.dataset.id)));
  }

  // Retour à la liste des achats, rechargée, avec un message éventuel.
  async function retourListe(alerte) {
    etat.achatOuvert = null;
    etat.articleOuvert = null;
    const g = changerVue('achats');
    try { await chargerAchats(); } catch (x) { if (g === gen) afficherMessage(messageErreur(x)); return; }
    if (g === gen) afficherAchats(alerte);
  }

  // ---------- Photos (US-15, DC-106) : bucket privé, fichiers lus avec la session, jamais par une adresse publique ----------
  const PHOTO_RATEE = 'Photo non enregistrée, réessaie';
  const photos = () => db.storage.from('photos');
  const fichiersDe = (chemin) => [`${chemin}.jpg`, `${chemin}-v.jpg`];
  // Effacement au mieux : un échec laisse un fichier orphelin, visible par personne d'autre (DC-106).
  function effacerPhotos(chemins) {
    const l = chemins.filter(Boolean).flatMap(fichiersDe);
    if (l.length) photos().remove(l).then(() => {}, () => {});
  }
  function effacerDossiers(ids) {
    ids.filter(Boolean).forEach((id) => {
      photos().list(id, { limit: 100 }).then(({ data }) => {
        const l = (data || []).map((f) => `${id}/${f.name}`);
        if (l.length) return photos().remove(l);
        return null;
      }).then(() => {}, () => {});
    });
  }
  // Fichier téléchargé une fois par session, montré par une adresse locale ; échec : '' (rien n'est affiché).
  const adressesPhotos = new Map();
  function adressePhoto(fichier) {
    if (!adressesPhotos.has(fichier)) {
      const p = photos().download(fichier).then(({ data, error }) => (error || !data ? '' : URL.createObjectURL(data)), () => '');
      adressesPhotos.set(fichier, p);
      p.then((a) => { if (!a) adressesPhotos.delete(fichier); }); // réessayée la prochaine fois
    }
    return adressesPhotos.get(fichier);
  }
  async function montrerPhoto(img) {
    const a = await adressePhoto(img.dataset.photo);
    if (a) img.src = a; else img.hidden = true;
  }
  // Vignettes du stock : téléchargées en arrivant à l'écran (EG-2).
  let observateurPhotos = null;
  function chargerVignettes(zone) {
    const imgs = zone.querySelectorAll('img[data-photo]');
    if (!imgs.length) return;
    if (!('IntersectionObserver' in window)) { imgs.forEach(montrerPhoto); return; }
    if (!observateurPhotos) {
      observateurPhotos = new IntersectionObserver((entrees) => entrees.forEach((en) => {
        if (!en.isIntersecting) return;
        observateurPhotos.unobserve(en.target);
        montrerPhoto(en.target);
      }), { rootMargin: '300px' });
    }
    imgs.forEach((img) => observateurPhotos.observe(img));
  }
  // Réduction sur le téléphone (US-15.3) : grande 1 200 px, vignette 200 px, JPEG.
  async function reduirePhoto(fichier) {
    const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
    const vers = (max) => {
      const t = C.tailleReduite(image.width, image.height, max);
      const c = document.createElement('canvas');
      c.width = t.largeur;
      c.height = t.hauteur;
      c.getContext('2d').drawImage(image, 0, 0, t.largeur, t.hauteur);
      const jpeg = (q) => new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('Photo illisible'))), 'image/jpeg', q));
      return jpeg(0.8).then((b) => (b.size > 1000000 ? jpeg(0.6) : b));
    };
    try { return [await vers(1200), await vers(200)]; } finally { if (image.close) image.close(); }
  }
  // Ajout ou changement : réduire, envoyer les deux fichiers, poser le chemin, effacer l'ancienne (DC-106).
  // Rend '' si tout va bien, SUPPRIMEE si l'article a disparu, sinon PHOTO_RATEE (l'article reste tel qu'avant).
  async function envoyerPhoto(article, fichier) {
    const chemin = `${article.id}/${C.nouvelId()}`;
    const envoyes = [];
    let pose = false;
    try {
      const blobs = await reduirePhoto(fichier);
      const noms = fichiersDe(chemin);
      for (let i = 0; i < noms.length; i += 1) {
        const { error } = await photos().upload(noms[i], blobs[i], { contentType: 'image/jpeg', upsert: false });
        if (error) throw error;
        envoyes[envoyes.length] = noms[i];
      }
      pose = true;
      const { data, error } = await rpc('poser_photo', { p_article: article.id, p_photo: chemin });
      if (error) throw error;
      effacerPhotos([data && data.ancienne]);
      return '';
    } catch (err) {
      if (estSupprimee(err)) { photos().remove(envoyes).then(() => {}, () => {}); return SUPPRIMEE; }
      // Refus explicite de la base, ou panne avant poser_photo : les fichiers envoyés ne servent à rien.
      // Panne pendant poser_photo (réponse perdue) : la base a peut-être enregistré ; on la relit d'abord (RD-1).
      const refus = err && typeof err.code === 'string' && /^[0-9A-Z]{5}$/.test(err.code);
      if (pose && !refus) {
        const r = await db.from('articles').select('photo').eq('id', article.id).maybeSingle().then((x) => x, () => ({ error: true }));
        if (r.error) return PHOTO_RATEE; // relecture impossible : on garde tout (au pire un orphelin)
        if (r.data && r.data.photo === chemin) {
          if (article.photo && article.photo !== chemin) effacerPhotos([article.photo]);
          return '';
        }
      }
      if (envoyes.length) photos().remove(envoyes).then(() => {}, () => {});
      return PHOTO_RATEE;
    }
  }

  // ---------- Fiche d'un article (DC-42) ----------
  async function ouvrirArticle(id, alerte) {
    const g = changerVue('fiche');
    const [ra, rs] = await Promise.all([
      db.from('articles_etat').select('id, achat_id, date_achat, categorie_nom, sous_categorie_nom, marque_nom, detail, emplacement, cout_centimes, prix_centimes, en_stock, cree_le, cree_par, modifie_par, modifie_le, photo')
        .eq('id', id).maybeSingle(),
      db.from('sorties').select('id, motif, date_sortie, prix_centimes, frais_centimes, encaisse_par, cree_par, cree_le, modifie_par, modifie_le')
        .eq('article_id', id).maybeSingle(),
    ]);
    if (g !== gen) return;
    const err = avecStatut(ra).error || avecStatut(rs).error;
    if (err) return afficherMessage(messageErreur(err));
    if (!ra.data) return retourListe(SUPPRIMEE);
    const a = ra.data;
    const s = rs.data;
    etat.articleOuvert = a.id;
    const vendu = s && s.motif === 'vendu';
    const quiSortie = s ? C.texteQui(etat.profils, s) : '';
    ecran.innerHTML = `
      <button type="button" id="btn-retour" class="secondaire">Retour</button>
      <h2>Article</h2>
      <div class="rappel">
        <p><strong>${e(nomArticle(a))}</strong></p>
        ${a.detail ? `<p>${e(a.detail)}</p>` : ''}
        ${a.emplacement ? `<p>${e(`Emplacement : ${a.emplacement}`)}</p>` : ''}
        <p class="discret">${e(`Acheté le ${C.formatDate(a.date_achat)} · coût ${C.formatMontant(a.cout_centimes)}`)}</p>
      </div>
      ${a.photo ? `<img id="photo-article" class="photo" alt="${e(`Photo : ${nomArticle(a)}`)}" data-photo="${e(`${a.photo}.jpg`)}">` : ''}
      <div class="actions">
        <button type="button" id="btn-photo" class="secondaire">${a.photo ? 'Changer la photo' : 'Ajouter une photo'}</button>
        ${a.photo ? '<button type="button" id="btn-retirer-photo" class="danger">Retirer la photo</button>' : ''}
      </div>
      <input type="file" id="choix-photo" accept="image/*" hidden>
      <p id="etat-article">${e(C.texteSortie(s, etat.profils, a.cout_centimes))}</p>
      <p class="discret" id="qui">${e(C.texteQui(etat.profils, a))}</p>
      ${s ? `<p class="discret" id="qui-sortie">${e(`${vendu ? 'Vente' : 'Sortie'} : ${quiSortie.charAt(0).toLowerCase()}${quiSortie.slice(1)}`)}</p>` : ''}
      <p class="erreur" role="alert" id="msg">${e(alerte || '')}</p>
      <div class="actions">
        <button type="button" id="btn-modifier" class="secondaire">Modifier l'article</button>
        <button type="button" id="btn-supprimer" class="danger">Supprimer l'article</button>
      </div>
      ${s ? `<div class="actions">
        <button type="button" id="btn-modifier-vente" class="secondaire">${vendu ? 'Modifier la vente' : 'Modifier la sortie'}</button>
        <button type="button" id="btn-annuler-vente" class="danger">${vendu ? 'Annuler la vente' : 'Remettre en stock'}</button>
      </div>` : ''}`;
    document.getElementById('btn-retour').addEventListener('click', () => ouvrirDetail(a.achat_id));
    document.getElementById('btn-modifier').addEventListener('click', () => afficherModifArticle(a));
    const grande = document.getElementById('photo-article');
    if (grande) montrerPhoto(grande);
    // Photo (US-15.1) : le téléphone propose appareil photo ou galerie (pas de « capture »).
    const choix = document.getElementById('choix-photo');
    document.getElementById('btn-photo').addEventListener('click', () => choix.click());
    choix.addEventListener('change', async () => {
      const fichier = choix.files && choix.files[0];
      choix.value = '';
      if (!fichier) return;
      const boutons = [...ecran.querySelectorAll('button')];
      boutons.forEach((b) => { b.disabled = true; });
      const msg = document.getElementById('msg');
      msg.textContent = 'Envoi de la photo…';
      const erreur = await envoyerPhoto(a, fichier);
      if (g !== gen) return;
      if (erreur === SUPPRIMEE) return void retourListe(SUPPRIMEE);
      if (erreur) {
        boutons.forEach((b) => { b.disabled = false; });
        msg.textContent = erreur;
        return;
      }
      ouvrirArticle(a.id);
    });
    const retirer = document.getElementById('btn-retirer-photo');
    if (retirer) retirer.addEventListener('click', () => confirmer('Retirer la photo ?', 'Retirer', async () => {
      const { data, error } = await rpc('poser_photo', { p_article: a.id, p_photo: null });
      if (error && estSupprimee(error)) return void retourListe(SUPPRIMEE);
      if (error) return messageErreur(error, true);
      effacerPhotos([data && data.ancienne]);
      ouvrirArticle(a.id);
    }));
    document.getElementById('btn-supprimer').addEventListener('click', () => confirmer(
      C.texteConfirmationArticle(s), 'Oui, supprimer', async () => {
        const { error } = await rpc('supprimer_article', { p_id: a.id, p_sorties: s ? 1 : 0 });
        if (error && error.code === 'RR001') return void ouvrirArticle(a.id, LOT_CHANGE);
        if (error) return messageErreur(error, true);
        effacerDossiers([a.id]); // US-15.5 : tout le dossier de l'article (RD-2)
        ouvrirDetail(a.achat_id);
      }));
    if (!s) return;
    document.getElementById('btn-modifier-vente').addEventListener('click', () => afficherVente(a, s));
    document.getElementById('btn-annuler-vente').addEventListener('click', () => confirmer(
      C.texteConfirmationAnnulation(s), 'Oui, remettre en stock', async () => {
        const { error } = await rpc('annuler_sortie', { p_id: s.id });
        if (error) return messageErreur(error, true);
        ouvrirArticle(a.id);
      }));
  }

  // ---------- Corrections (DC-42) : mêmes champs et contrôles que la saisie, préremplis ----------
  function quitterCorrection(suite) {
    if (!etat.moi) return afficherConnexion('Reconnecte-toi');
    suite();
  }
  function afficherModifAchat(a) {
    changerVue('saisie');
    ecran.innerHTML = `
      <form id="f-saisie" class="formulaire" novalidate>
        ${enteteSaisie('Modifier l\'achat')}
        ${htmlChampsAchat(a)}
        <p class="erreur" role="alert" id="msg"></p>
        <button type="submit" class="principal">Enregistrer</button>
      </form>`;
    const f = document.getElementById('f-saisie');
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });
    document.getElementById('btn-annuler').addEventListener('click', () => quitterCorrection(() => ouvrirDetail(a.id)));
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msg = document.getElementById('msg');
      msg.textContent = '';
      const lu = lireChampsAchat(f);
      if (lu.erreur) { msg.textContent = lu.erreur; return; }
      const bouton = f.querySelector('[type=submit]');
      const annuler = document.getElementById('btn-annuler');
      bouton.disabled = true; annuler.disabled = true;
      const { error } = await rpc('modifier_achat', { p: { id: a.id, ...lu.valeurs } });
      bouton.disabled = false; annuler.disabled = false;
      if (error && estSupprimee(error)) return retourListe(SUPPRIMEE);
      if (error) { msg.textContent = messageErreur(error, true); bouton.textContent = 'Réessayer'; return; } // DC-43
      ouvrirDetail(a.id);
    });
  }
  function afficherModifArticle(a) {
    changerVue('saisie');
    ecran.innerHTML = `
      <form id="f-saisie" class="formulaire" novalidate>
        ${enteteSaisie('Modifier l\'article')}
        <datalist id="dl-cat">${options(etat.listes.categories.map((c) => c.nom))}</datalist>
        <label>Catégorie<input name="categorie" list="dl-cat" autocomplete="off" value="${e(a.categorie_nom || '')}"></label>
        <label>Sous-catégorie<input name="sous_categorie" list="dl-sous-m" autocomplete="off" value="${e(a.sous_categorie_nom || '')}"></label>
        <datalist id="dl-sous-m">${options(sousPour(a.categorie_nom || ''))}</datalist>
        <label>Marque<input name="marque" list="dl-marque-m" autocomplete="off" value="${e(a.marque_nom || '')}"></label>
        <datalist id="dl-marque-m">${options(marquesPour(a.categorie_nom || ''))}</datalist>
        <label>Prix de l'article<input name="prix" inputmode="decimal" autocomplete="off" placeholder="facultatif" value="${e(C.montantSaisie(a.prix_centimes))}"></label>
        <label>Détail de l'article<input name="detail" value="${e(a.detail || '')}"></label>
        <label>Emplacement<input name="emplacement" list="dl-empl-m" autocomplete="off" placeholder="facultatif, ex. carton 3" value="${e(a.emplacement || '')}"></label>
        <datalist id="dl-empl-m">${options(etat.listes.emplacements)}</datalist>
        <p class="erreur" role="alert" id="msg"></p>
        <button type="submit" class="principal">Enregistrer</button>
      </form>`;
    const f = document.getElementById('f-saisie');
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });
    f.categorie.addEventListener('input', (ev) => {
      document.getElementById('dl-sous-m').innerHTML = options(sousPour(ev.target.value));
      document.getElementById('dl-marque-m').innerHTML = options(marquesPour(ev.target.value));
    });
    document.getElementById('btn-annuler').addEventListener('click', () => quitterCorrection(() => ouvrirArticle(a.id)));
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msg = document.getElementById('msg');
      msg.textContent = '';
      const v = (nom) => f.querySelector(`[name=${nom}]`).value.trim();
      if (!v('categorie')) { msg.textContent = 'Indique la catégorie'; return; }
      const long = longueurArticle(v);
      if (long) { msg.textContent = long; return; }
      const lu = C.prixDesLignes([{ prix: v('prix'), quantite: '1' }]);
      if (lu.erreur) { msg.textContent = lu.erreur; return; }
      const bouton = f.querySelector('[type=submit]');
      const annuler = document.getElementById('btn-annuler');
      bouton.disabled = true; annuler.disabled = true;
      const { error } = await rpc('modifier_article', { p: { id: a.id, categorie: v('categorie'),
        sous_categorie: v('sous_categorie') || null, marque: v('marque') || null, prix_centimes: lu.prix[0], detail: v('detail') || null, emplacement: v('emplacement') || null } });
      bouton.disabled = false; annuler.disabled = false;
      if (error && estSupprimee(error)) return retourListe(SUPPRIMEE);
      if (error) { msg.textContent = messageErreur(error, true); bouton.textContent = 'Réessayer'; return; } // DC-43
      ouvrirArticle(a.id);
    });
  }

  // ---------- Saisie (nouvel achat, ou articles ajoutés à un achat) ----------
  function options(valeurs) {
    return valeurs.map((v) => `<option value="${e(v)}"></option>`).join('');
  }
  function categorieParNom(nom) {
    const k = C.cleNom(nom);
    return etat.listes.categories.find((c) => C.cleNom(c.nom) === k);
  }
  // Marques de la catégorie d'abord (ordre de l'annexe), puis les autres par ordre alphabétique.
  function marquesPour(nomCategorie) {
    const cat = categorieParNom(nomCategorie);
    const parId = new Map(etat.listes.marques.map((m) => [m.id, m.nom]));
    const enTete = cat ? etat.listes.liens.filter((l) => l.categorie_id === cat.id && parId.has(l.marque_id)).map((l) => parId.get(l.marque_id)) : [];
    const vus = new Set(enTete);
    return enTete.concat(etat.listes.marques.map((m) => m.nom).filter((n) => !vus.has(n)));
  }
  function sousPour(nomCategorie) {
    const cat = categorieParNom(nomCategorie);
    return cat ? etat.listes.sous.filter((s) => s.categorie_id === cat.id).map((s) => s.nom) : [];
  }

  // Champs d'un achat, vides (saisie) ou préremplis (correction, DC-42).
  function htmlChampsAchat(a) {
    const paye = a ? a.paye_par : etat.moi.id;
    return `
      <label>Date<input type="date" name="date_achat" value="${e(a ? a.date_achat : C.dateDuJour())}" max="${e(C.dateDuJour())}" required></label>
      <label>Lieu<input name="lieu" list="dl-lieux" autocomplete="off" value="${e(a && a.lieu ? a.lieu : '')}"></label>
      <datalist id="dl-lieux">${options(etat.listes.lieux)}</datalist>
      <label>Prix payé<input name="prix" inputmode="decimal" autocomplete="off" placeholder="12,50" value="${e(a ? C.montantSaisie(a.prix_centimes) : '')}"></label>
      <label>Payé par<select name="paye_par">${etat.profils.map((p) =>
        `<option value="${e(p.id)}"${p.id === paye ? ' selected' : ''}>${e(p.prenom)}</option>`).join('')}</select></label>
      <label>Détail<textarea name="detail" rows="2">${e(a && a.detail ? a.detail : '')}</textarea></label>`;
  }
  // Textes d'un article (saisie, ajout, modification) : 200 caractères au plus, sinon un message (ANO-2).
  function longueurArticle(v) {
    return C.messageLongueur('La catégorie', v('categorie'), 200, true) || C.messageLongueur('La sous-catégorie', v('sous_categorie'), 200, true)
      || C.messageLongueur('La marque', v('marque'), 200, true) || C.messageLongueur('Le détail de l\'article', v('detail'), 200)
      || C.messageLongueur('L\'emplacement', v('emplacement'), 200);
  }
  // Contrôles d'un achat (saisie et correction) : { erreur } ou { valeurs } prêtes pour la base.
  function lireChampsAchat(f) {
    const prix = C.lireMontant(f.querySelector(':scope > label > [name=prix]').value); // les lignes ont aussi un « prix »
    if (prix.erreur) return { erreur: prix.erreur };
    if (!f.date_achat.value) return { erreur: 'Indique la date' };
    if (f.date_achat.value > C.dateDuJour()) return { erreur: 'La date d\'achat ne peut pas être dans le futur' };
    const long = C.messageLongueur('Le lieu', f.lieu.value, 200)
      || C.messageLongueur('Le détail de l\'achat', f.querySelector('textarea[name=detail]').value, 1000);
    if (long) return { erreur: long };
    return { valeurs: { date_achat: f.date_achat.value, lieu: f.lieu.value.trim() || null, prix_centimes: prix.centimes,
      paye_par: f.paye_par.value, detail: f.querySelector('textarea[name=detail]').value.trim() || null } };
  }

  let numLigne = 0;
  function htmlLigne() {
    const n = ++numLigne;
    return `
      <fieldset class="ligne" data-n="${n}">
        <legend>Article</legend>
        <label>Catégorie<input name="categorie" list="dl-cat" autocomplete="off"></label>
        <label>Sous-catégorie<input name="sous_categorie" list="dl-sous-${n}" autocomplete="off"></label>
        <datalist id="dl-sous-${n}"></datalist>
        <label>Marque<input name="marque" list="dl-marque-${n}" autocomplete="off"></label>
        <datalist id="dl-marque-${n}">${options(marquesPour(''))}</datalist>
        <label>Quantité<input name="quantite" type="number" inputmode="numeric" min="1" max="100" value="1"></label>
        <label>Prix de l'article<input name="prix" inputmode="decimal" autocomplete="off" placeholder="facultatif"></label>
        <label>Détail de l'article<input name="detail"></label>
        <label>Emplacement<input name="emplacement" list="dl-empl-${n}" autocomplete="off" placeholder="facultatif, ex. carton 3"></label>
        <datalist id="dl-empl-${n}">${options(etat.listes.emplacements)}</datalist>
        <button type="button" class="secondaire retirer">Retirer cette ligne</button>
      </fieldset>`;
  }
  function brancherLigne(fs) {
    const n = fs.dataset.n;
    fs.querySelector('[name=categorie]').addEventListener('input', (ev) => {
      document.getElementById(`dl-sous-${n}`).innerHTML = options(sousPour(ev.target.value));
      document.getElementById(`dl-marque-${n}`).innerHTML = options(marquesPour(ev.target.value));
    });
    fs.querySelector('.retirer').addEventListener('click', () => fs.remove());
  }

  // brouillon : saisie reprise à l'ouverture de l'appli (DC-44), même id.
  function afficherSaisie(achat, brouillon) {
    if (!brouillon) { const ex = brouillonEnAttente(); if (ex) return void proposerReprise(ex, () => afficherSaisie(achat)); } // RD-2, US-16.6
    changerVue('saisie');
    etat.saisieAvecBrouillon = true;
    const idEnvoi = brouillon ? brouillon.id : C.nouvelId(); // tiré à l'ouverture, gardé jusqu'au succès (DC-16)
    const compte = etat.moi.id;
    const entete = achat ? `
      ${enteteSaisie('Ajouter des articles')}
      <p>Achat du ${e(C.formatDate(achat.date_achat))} · ${e(achat.lieu || 'Lieu non indiqué')}</p>` : `
      ${enteteSaisie('Nouvel achat')}
      ${htmlChampsAchat(null)}
      <label class="case"><input type="checkbox" name="consommable">Consommables (scotch, cartons, stylos…)</label>`;
    ecran.innerHTML = `
      <form id="f-saisie" class="formulaire" novalidate>
        ${entete}
        <datalist id="dl-cat">${options(etat.listes.categories.map((c) => c.nom))}</datalist>
        <div id="lignes"></div>
        <button type="button" id="btn-ligne" class="secondaire">Ajouter une ligne</button>
        <p class="erreur" role="alert" id="msg"></p>
        <button type="submit" class="principal">Enregistrer</button>
      </form>`;
    const f = document.getElementById('f-saisie');
    // Entrée dans un champ (ex. valider une suggestion) n'envoie pas l'achat : seul le bouton Enregistrer envoie.
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });
    const lignes = document.getElementById('lignes');
    const msgSaisie = document.getElementById('msg');
    // Champs de l'achat : enfants directs du formulaire (les lignes ont aussi un « detail »).
    const champAchat = (n) => f.querySelector(`:scope > label > [name=${n}]`);
    const noter = () => {
      const champs = {};
      if (!achat) for (const n of CHAMPS_ACHAT) champs[n] = champAchat(n).value;
      if (!achat && champAchat('prix').readOnly) champs.prix = prixTape; // le brouillon garde le prix tapé, pas la somme
      if (!achat) champs.consommable = estConsommable() ? 'oui' : ''; // texte : un brouillon n'a que des textes (RD-9)
      champs.lignes = [...lignes.querySelectorAll('.ligne')].map((fs) =>
        Object.fromEntries(CHAMPS_LIGNE.map((n) => [n, fs.querySelector(`[name=${n}]`).value])));
      C.ecrireBrouillon(stockage, compte, achat ? { type: 'articles', id: idEnvoi, cible: achat.id, champs } : { type: 'achat', id: idEnvoi, champs });
    };
    const valeursLignes = () => [...lignes.querySelectorAll('.ligne')].map((fs) =>
      ({ prix: fs.querySelector('[name=prix]').value, quantite: fs.querySelector('[name=quantite]').value }));
    // Nouvel achat dont toutes les lignes ont un prix : le prix payé est leur somme, pas à taper (US-2.10).
    // Dès qu'une ligne est sans prix, le prix tapé avant le calcul revient, jamais la somme.
    let prixTape = '';
    // Consommables (US-14) : ni lignes ni « Ajouter une ligne », et le prix payé se tape toujours.
    const estConsommable = () => !achat && champAchat('consommable').checked;
    const recalculer = () => {
      if (achat) return;
      const champ = champAchat('prix');
      if (!champ.readOnly) prixTape = champ.value;
      lignes.hidden = estConsommable();
      document.getElementById('btn-ligne').hidden = estConsommable();
      const r = C.prixDesLignes(valeursLignes());
      const auto = !estConsommable() && !r.erreur && r.total !== null;
      if (auto) champ.value = C.montantSaisie(r.total);
      else if (champ.readOnly) champ.value = prixTape;
      champ.readOnly = auto;
    };
    const ajouterLigne = () => {
      lignes.insertAdjacentHTML('beforeend', htmlLigne());
      const fs = lignes.lastElementChild;
      brancherLigne(fs);
      fs.querySelector('.retirer').addEventListener('click', () => { recalculer(); noter(); });
      return fs;
    };
    document.getElementById('btn-ligne').addEventListener('click', () => { ajouterLigne(); noter(); });
    if (brouillon) {
      if (!achat) for (const n of CHAMPS_ACHAT) remplir(champAchat(n), brouillon.champs[n]);
      if (!achat) champAchat('consommable').checked = brouillon.champs.consommable === 'oui';
      for (const l of brouillon.champs.lignes || []) {
        const fs = ajouterLigne();
        for (const n of CHAMPS_LIGNE) remplir(fs.querySelector(`[name=${n}]`), l[n]);
        fs.querySelector('[name=categorie]').dispatchEvent(new Event('input')); // listes de la catégorie
      }
      msgSaisie.textContent = BROUILLON_RETROUVE;
    }
    recalculer();
    f.addEventListener('input', recalculer);
    f.addEventListener('input', noter);
    f.addEventListener('change', noter);
    document.getElementById('btn-annuler').addEventListener('click', () => {
      C.effacerBrouillon(stockage, compte);
      if (!etat.moi) return afficherConnexion('Reconnecte-toi');
      changerVue(achat ? 'detail' : 'achats');
      recharger();
    });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msg = document.getElementById('msg');
      msg.textContent = '';
      const articles = [];
      const lus = estConsommable() ? { prix: [] } : C.prixDesLignes(valeursLignes()); // lignes cachées : ni lues ni envoyées
      if (lus.erreur) { msg.textContent = lus.erreur; return; }
      for (const fs of estConsommable() ? [] : lignes.querySelectorAll('.ligne')) {
        const v = (nom) => fs.querySelector(`[name=${nom}]`).value.trim();
        const q = Number(v('quantite'));
        if (!v('categorie')) { msg.textContent = 'Chaque ligne a besoin d\'une catégorie'; return; }
        if (!Number.isInteger(q) || q < 1 || q > 100) { msg.textContent = 'Quantité : de 1 à 100'; return; }
        const long = longueurArticle(v);
        if (long) { msg.textContent = long; return; }
        articles.push({ categorie: v('categorie'), sous_categorie: v('sous_categorie') || null, marque: v('marque') || null, quantite: q, prix_centimes: lus.prix[articles.length], detail: v('detail') || null, emplacement: v('emplacement') || null });
      }
      let appelBase;
      if (achat) {
        if (!articles.length) { msg.textContent = 'Ajoute au moins une ligne'; return; }
        appelBase = () => rpc('ajouter_articles', { p_achat: achat.id, p_envoi: idEnvoi, p_lignes: articles });
      } else {
        const lu = lireChampsAchat(f);
        if (lu.erreur) { msg.textContent = lu.erreur; return; }
        const p = { id: idEnvoi, ...lu.valeurs, articles, consommable: estConsommable() };
        appelBase = () => rpc('enregistrer_achat', { p });
      }
      const bouton = f.querySelector('[type=submit]');
      const annuler = document.getElementById('btn-annuler');
      bouton.disabled = true;
      annuler.disabled = true; // la réponse change d'écran et efface le brouillon : rien ne doit l'avoir quitté avant
      const { error: err } = await appelBase();
      bouton.disabled = false;
      annuler.disabled = false;
      // Achat supprimé sur l'autre téléphone pendant l'ajout : la base refuse la clé (23503, RD-1).
      // Achat neuf renvoyé alors qu'il a été supprimé ailleurs : la base refuse l'identifiant retenu (P0002, DC-46).
      // Achat déjà supprimé quand l'ajout arrive : « Achat inconnu » (22023, R-2).
      const achatDisparu = achat && err && (err.code === '23503' || (err.code === '22023' && /Achat inconnu/.test(err.message || '')));
      if (err && (achat ? achatDisparu : err.code === 'P0002')) { C.effacerBrouillon(stockage, compte); return retourListe(SUPPRIMEE); }
      // Échec : la saisie reste, « Réessayer » renvoie le même id, donc jamais de doublon (DC-43).
      if (err) { msg.textContent = messageErreur(err, true); bouton.textContent = 'Réessayer'; return; }
      C.effacerBrouillon(stockage, compte);
      changerVue(achat ? 'detail' : 'achats');
      if (achat) etat.achatOuvert = achat;
      const g = gen;
      try {
        await Promise.all([chargerListes(), chargerAchats()]);
      } catch (x) {
        if (g === gen) afficherMessage('Enregistré, mais la liste n\'a pas pu être rechargée : touche Réessayer');
        return;
      }
      if (g !== gen) return;
      if (achat) return ouvrirDetail(achat.id);
      afficherAchats();
    });
  }

  // ---------- Démarrage ----------
  document.getElementById('btn-rafraichir').addEventListener('click', () => {
    if (etat.vue === 'saisie') {
      const msg = document.getElementById('msg');
      if (msg) msg.textContent = 'Enregistre ou annule d\'abord, puis rafraîchis';
      return;
    }
    recharger();
  });
  // Session perdue (jeton révoqué, stockage effacé) : retour à la connexion, sauf pendant une saisie.
  db.auth.onAuthStateChange((evenement) => {
    if (evenement !== 'SIGNED_OUT' || !etat.moi) return;
    etat.moi = null;
    if (etat.vue === 'saisie') {
      const msg = document.getElementById('msg');
      if (msg) msg.textContent = 'Reconnecte-toi';
    } else afficherConnexion('Reconnecte-toi');
  });
  document.getElementById('btn-deconnexion').addEventListener('click', seDeconnecter);
  onglets.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => changerOnglet(b.dataset.onglet)));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') recharger(); });
  demarrerSession().catch((err) => afficherMessage(messageErreur(err)));
})();
