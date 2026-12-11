// Écrans de la tranche 1 (DC-19) : connexion, liste des achats, détail, saisie d'un achat ou d'articles.
// Tout texte venu de la base ou de la saisie passe par echapper() avant d'être affiché.
(function () {
  'use strict';
  const C = window.Calculs;
  const e = C.echapper;
  const db = window.supabase.createClient(window.CONFIG.supabaseUrl, window.CONFIG.clePublique, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  const ecran = document.getElementById('ecran');
  const barre = document.getElementById('barre');
  const PAGE = 50;

  const etat = {
    moi: null, // { id, prenom }
    profils: [],
    listes: { categories: [], sous: [], marques: [], liens: [], lieux: [] },
    achats: [], nbAffiches: PAGE, finDeListe: false,
    vue: 'aucune', // connexion | interdit | achats | detail | saisie
    achatOuvert: null,
  };
  // Chaque changement d'écran incrémente gen : un chargement qui revient après ne réaffiche rien (DC-19).
  let gen = 0;
  function changerVue(v) { etat.vue = v; return ++gen; }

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
  function messageConnexion(err) {
    if (estReseau(err)) return 'Pas de réseau, réessaie';
    if (err && (err.status === 429 || err.code === 'over_request_rate_limit')) return 'Trop d\'essais, attends quelques minutes';
    if (err && err.status >= 500) return 'Service indisponible, réessaie';
    return 'Mail ou mot de passe incorrect';
  }
  // ecriture : vrai pour un enregistrement, faux pour une lecture.
  function messageErreur(err, ecriture) {
    if (estReseau(err)) return 'Pas de réseau, réessaie';
    if (estSessionExpiree(err)) return 'Reconnecte-toi';
    const detail = err && err.message ? err.message : 'erreur inconnue';
    return ecriture ? `Enregistrement refusé : ${detail}` : `Chargement impossible : ${detail}`;
  }

  // ---------- Connexion ----------
  function afficherConnexion(message) {
    changerVue('connexion');
    barre.hidden = true;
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
    etat.moi = null; // avant signOut : la déconnexion voulue n'affiche pas « Reconnecte-toi »
    await db.auth.signOut({ scope: 'local' }).catch(() => {});
    afficherConnexion();
  }

  async function demarrerSession() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return afficherConnexion();
    const { data: profils, error } = await db.from('profils').select('id, prenom').order('prenom');
    if (error) return afficherMessage(messageErreur(error));
    const moi = (profils || []).find((p) => p.id === session.user.id);
    if (!moi) return afficherInterdit();
    etat.moi = moi;
    etat.profils = profils;
    barre.hidden = false;
    document.getElementById('prenom').textContent = moi.prenom;
    await recharger();
  }

  function afficherInterdit() {
    changerVue('interdit');
    barre.hidden = true;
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
    document.getElementById('btn-reessayer').addEventListener('click', demarrerSession);
  }

  // ---------- Chargement ----------
  async function chargerListes() {
    const [cat, sous, mar, liens, lieux] = await Promise.all([
      db.from('categories').select('id, nom, ordre').eq('masque', false).order('ordre').order('nom'),
      db.from('sous_categories').select('id, categorie_id, nom, ordre').eq('masque', false).order('ordre').order('nom'),
      db.from('marques').select('id, nom').eq('masque', false).order('nom'),
      db.from('marques_categories').select('marque_id, categorie_id, ordre').order('ordre'),
      db.from('lieux').select('lieu'),
    ]);
    const err = [cat, sous, mar, liens, lieux].find((r) => r.error);
    if (err) throw err.error;
    etat.listes = { categories: cat.data, sous: sous.data, marques: mar.data, liens: liens.data, lieux: lieux.data.map((l) => l.lieu) };
  }

  async function chargerAchats() {
    const { data, error } = await db.from('achats_resume')
      .select('id, date_achat, lieu, prix_centimes, paye_par_prenom, detail, nb_articles')
      .order('date_achat', { ascending: false }).order('cree_le', { ascending: false })
      .range(0, etat.nbAffiches); // un de plus pour savoir s'il en reste
    if (error) throw error;
    etat.finDeListe = data.length <= etat.nbAffiches;
    etat.achats = data.slice(0, etat.nbAffiches);
  }

  // Recharge listes et achats, puis réaffiche l'écran courant. Jamais pendant une saisie (DC-19).
  async function recharger() {
    if (!etat.moi || etat.vue === 'saisie') return;
    const g = gen;
    try {
      await Promise.all([chargerListes(), chargerAchats()]);
    } catch (err) {
      if (g === gen) afficherMessage(messageErreur(err));
      return;
    }
    if (g !== gen) return; // l'écran a changé pendant le chargement (une saisie a pu commencer)
    if (etat.vue === 'detail' && etat.achatOuvert) return ouvrirDetail(etat.achatOuvert.id);
    afficherAchats();
  }

  // ---------- Liste des achats ----------
  function texteArticles(n) {
    if (n === 0) return '<span class="a-trier">à trier</span>';
    return n === 1 ? '1 article' : `${n} articles`;
  }

  function afficherAchats() {
    changerVue('achats');
    etat.achatOuvert = null;
    const lignes = etat.achats.map((a) => `
      <li><button type="button" class="achat" data-id="${e(a.id)}">
        <span class="haut"><span>${e(C.formatDate(a.date_achat))}</span><span class="prix">${e(C.formatMontant(a.prix_centimes))}</span></span>
        <span class="bas"><span>${e(a.lieu || 'Lieu non indiqué')}</span><span>${texteArticles(a.nb_articles)}</span></span>
      </button></li>`).join('');
    ecran.innerHTML = `
      <button type="button" id="btn-nouvel" class="principal">Nouvel achat</button>
      <h2>Achats</h2>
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

  // ---------- Détail d'un achat ----------
  async function ouvrirDetail(id) {
    const g = changerVue('detail');
    const [ra, rart] = await Promise.all([
      db.from('achats_resume').select('id, date_achat, lieu, prix_centimes, paye_par_prenom, detail, nb_articles').eq('id', id).maybeSingle(),
      db.from('articles').select('id, rang, cree_le, detail, categories(nom), sous_categories(nom), marques(nom)')
        .eq('achat_id', id).order('rang').order('cree_le').order('id'),
    ]);
    if (g !== gen) return;
    const err = ra.error || rart.error;
    if (err) return afficherMessage(messageErreur(err));
    if (!ra.data) return afficherAchats();
    const a = ra.data;
    etat.achatOuvert = a;
    const couts = C.coutsDesArticles(a.prix_centimes, rart.data);
    const articles = rart.data.map((x) => {
      const nom = [x.categories && x.categories.nom, x.sous_categories && x.sous_categories.nom, x.marques && x.marques.nom].filter(Boolean).join(' · ');
      return `<li class="article"><span>${e(nom)}${x.detail ? `<br><span class="discret">${e(x.detail)}</span>` : ''}</span>
        <span class="cout">${e(C.formatMontant(couts[x.id]))}</span></li>`;
    }).join('');
    ecran.innerHTML = `
      <button type="button" id="btn-retour" class="secondaire">Retour</button>
      <h2>Achat du ${e(C.formatDate(a.date_achat))}</h2>
      <p>${e(a.lieu || 'Lieu non indiqué')} · ${e(C.formatMontant(a.prix_centimes))} · payé par ${e(a.paye_par_prenom)}</p>
      ${a.detail ? `<p class="discret">${e(a.detail)}</p>` : ''}
      <h3>${rart.data.length ? texteArticles(a.nb_articles) : 'Articles : à trier'}</h3>
      ${rart.data.length < a.nb_articles ? `<p class="erreur">Seuls ${rart.data.length} articles sur ${a.nb_articles} sont affichés : les coûts ci-dessous sont faux.</p>` : ''}
      <ul class="liste">${articles}</ul>
      <button type="button" id="btn-ajouter" class="principal">Ajouter des articles</button>`;
    document.getElementById('btn-retour').addEventListener('click', afficherAchats);
    document.getElementById('btn-ajouter').addEventListener('click', () => afficherSaisie(a));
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

  let numLigne = 0;
  function htmlLigne() {
    const n = ++numLigne;
    return `
      <fieldset class="ligne" data-n="${n}">
        <legend>Article</legend>
        <label>Catégorie<input name="categorie" list="dl-cat" maxlength="200" autocomplete="off"></label>
        <label>Sous-catégorie<input name="sous_categorie" list="dl-sous-${n}" maxlength="200" autocomplete="off"></label>
        <datalist id="dl-sous-${n}"></datalist>
        <label>Marque<input name="marque" list="dl-marque-${n}" maxlength="200" autocomplete="off"></label>
        <datalist id="dl-marque-${n}">${options(marquesPour(''))}</datalist>
        <label>Quantité<input name="quantite" type="number" inputmode="numeric" min="1" max="100" value="1"></label>
        <label>Détail de l'article<input name="detail" maxlength="200"></label>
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

  function afficherSaisie(achat) {
    changerVue('saisie');
    const idEnvoi = C.nouvelId(); // tiré à l'ouverture, gardé jusqu'au succès (DC-16)
    const entete = achat ? `
      <h2>Ajouter des articles</h2>
      <p>Achat du ${e(C.formatDate(achat.date_achat))} · ${e(achat.lieu || 'Lieu non indiqué')}</p>` : `
      <h2>Nouvel achat</h2>
      <label>Date<input type="date" name="date_achat" value="${e(C.dateDuJour())}" required></label>
      <label>Lieu<input name="lieu" list="dl-lieux" maxlength="200" autocomplete="off"></label>
      <datalist id="dl-lieux">${options(etat.listes.lieux)}</datalist>
      <label>Prix payé<input name="prix" inputmode="decimal" autocomplete="off" placeholder="12,50"></label>
      <label>Payé par<select name="paye_par">${etat.profils.map((p) =>
        `<option value="${e(p.id)}"${p.id === etat.moi.id ? ' selected' : ''}>${e(p.prenom)}</option>`).join('')}</select></label>
      <label>Détail<textarea name="detail" maxlength="1000" rows="2"></textarea></label>`;
    ecran.innerHTML = `
      <form id="f-saisie" class="formulaire" novalidate>
        ${entete}
        <datalist id="dl-cat">${options(etat.listes.categories.map((c) => c.nom))}</datalist>
        <div id="lignes"></div>
        <button type="button" id="btn-ligne" class="secondaire">Ajouter une ligne</button>
        <p class="erreur" role="alert" id="msg"></p>
        <button type="submit" class="principal">Enregistrer</button>
        <button type="button" id="btn-annuler" class="secondaire">Annuler</button>
      </form>`;
    const f = document.getElementById('f-saisie');
    // Entrée dans un champ (ex. valider une suggestion) n'envoie pas l'achat : seul le bouton Enregistrer envoie.
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.preventDefault(); });
    const lignes = document.getElementById('lignes');
    document.getElementById('btn-ligne').addEventListener('click', () => {
      lignes.insertAdjacentHTML('beforeend', htmlLigne());
      brancherLigne(lignes.lastElementChild);
    });
    document.getElementById('btn-annuler').addEventListener('click', () => {
      if (!etat.moi) return afficherConnexion('Reconnecte-toi');
      changerVue(achat ? 'detail' : 'achats');
      recharger();
    });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msg = document.getElementById('msg');
      msg.textContent = '';
      const articles = [];
      for (const fs of lignes.querySelectorAll('.ligne')) {
        const v = (nom) => fs.querySelector(`[name=${nom}]`).value.trim();
        const q = Number(v('quantite'));
        if (!v('categorie')) { msg.textContent = 'Chaque ligne a besoin d\'une catégorie'; return; }
        if (!Number.isInteger(q) || q < 1 || q > 100) { msg.textContent = 'Quantité : de 1 à 100'; return; }
        articles.push({ categorie: v('categorie'), sous_categorie: v('sous_categorie') || null, marque: v('marque') || null, quantite: q, detail: v('detail') || null });
      }
      let appelBase;
      if (achat) {
        if (!articles.length) { msg.textContent = 'Ajoute au moins une ligne'; return; }
        appelBase = () => db.rpc('ajouter_articles', { p_achat: achat.id, p_envoi: idEnvoi, p_lignes: articles });
      } else {
        const prix = C.lireMontant(f.prix.value);
        if (prix.erreur) { msg.textContent = prix.erreur; return; }
        if (!f.date_achat.value) { msg.textContent = 'Indique la date'; return; }
        const p = { id: idEnvoi, date_achat: f.date_achat.value, lieu: f.lieu.value.trim() || null, prix_centimes: prix.centimes,
          paye_par: f.paye_par.value, detail: f.querySelector('textarea[name=detail]').value.trim() || null, articles };
        appelBase = () => db.rpc('enregistrer_achat', { p });
      }
      const bouton = f.querySelector('[type=submit]');
      bouton.disabled = true;
      let err;
      try { ({ error: err } = await appelBase()); } catch (x) { err = x; }
      bouton.disabled = false;
      if (err) { msg.textContent = messageErreur(err, true); return; }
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
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') recharger(); });
  demarrerSession().catch((err) => afficherMessage(messageErreur(err)));
})();
