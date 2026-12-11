# Revue du prompt de lancement (conseiller Fable, 2026-12-11)

Nom de l'appli : **Les Reines de la Récup**. Téléphones : un Xiaomi Redmi Note 13 Pro (Android, Chrome) et un iPhone (Safari).

Verdict : bon prompt, 3 trous bloquants. La PWA (appli web installable) reste le bon choix : un seul code pour Android et iPhone, pas de store, pas de compte Apple payant, pas de Mac.

## Bloquant
- **B1. Appareils** : plus de Huawei. « Un Xiaomi Redmi Note 13 Pro (Chrome) et un iPhone (Safari), tous deux cibles de recette obligatoires. »
- **B2. Contraintes iPhone** : installation par Safari (Partager, puis « Sur l'écran d'accueil ») avec un mode d'emploi d'une page. V1 sans cache hors ligne (pas de vieille version coincée). Le serveur est la seule source de vérité.
- **B3. Hébergement et sécurité** : Supabase n'héberge pas les pages ; il faut un hébergeur HTTPS (GitHub Pages, Cloudflare Pages ou Netlify). La clé publique est visible par tous : règles d'accès par ligne (RLS) sur toutes les tables, inscriptions fermées. Critère : un visiteur sans compte et un 3e compte lisent zéro ligne. La clé d'administration reste dans `.env`.

## Majeur
- **M1.** Deux projets Supabase (dev et réel), deux adresses de site ; les tests ne connaissent que le dev.
- **M2.** Réseau faible en vide-greniers : une saisie n'est jamais perdue (brouillon sur le téléphone, bouton Réessayer).
- **M3.** « Une minute environ » n'est pas testable : rechargement à l'ouverture, au retour dans l'appli et par un bouton Rafraîchir ; en cas de conflit, la dernière sauvegarde gagne, auteur et date gardés.
- **M4.** La vue mobile de Chrome sur PC n'est pas un iPhone : tests auto Chromium + WebKit, plus une courte liste de contrôle sur les deux vrais téléphones.
- **M5.** Un export CSV n'est pas une sauvegarde : sauvegarde datée automatique (script sur ton PC) et restauration prouvée sur le dev.
- **M6.** Modifier et supprimer un achat ou une vente (avec confirmation).
- **M7.** Ce que tu ne sais pas répondre part dans un questionnaire court pour Lys et Léa.
- **M8.** Sobriété : client Supabase en un fichier copié à version fixe (ou appels directs), graphiques en SVG sans bibliothèque, tests avec l'outil intégré à Node.

## Mineur
- Montants : virgule ou point, clavier numérique, stockage en centimes, dates sans heure.
- Statistiques : 3 au plus en V1, formule écrite dans la spec.
- Pas de mise en ligne ni de `git push` sans ton accord.
- Nom technique sans espace ni accent : `reines-recup`.
- Préciser à qui appartiennent les comptes Supabase et hébergeur.

## Risques techniques
- GitHub Pages gratuit : dépôt public (acceptable si zéro secret, zéro donnée). Cloudflare/Netlify : dépôt privé possible, un compte de plus.
- Supabase gratuit se met en pause après ~7 jours sans activité : message clair dans l'appli, quelqu'un doit le réveiller. À revérifier.
- iPhone : l'appli installée a un stockage séparé de Safari ; le lien magique par mail s'ouvre dans Safari. Préférer mail + mot de passe, comptes créés par l'administrateur.
- Pas d'inspecteur Safari sans Mac : le vrai iPhone reste indispensable. Les essais sur téléphone passent par le site de dev hébergé.
- Xiaomi : imposer Chrome (pas « Mi Browser ») pour installer.
- Région Supabase en Europe.
- Photos : hors V1 conseillé (1 Go gratuit, compression obligatoire).

## Questions à ajouter au grill
1. Saisie sur place au vide-greniers, ou le soir à la maison ?
2. Version d'iOS, navigateur du Xiaomi, accord pour installer sur l'écran d'accueil ?
3. Connexion mail + mot de passe ? Téléphone perdu ?
4. Existant à reprendre (carnet, tableur) ? Volume par mois ?
5. Article non vendu : don, perte, baisse de prix ? Chacune corrige-t-elle les saisies de l'autre ?
6. Statut : particulières ou micro-entreprise ? Total annuel pour le fisc ?

## Première tranche : la couper en deux
- **Tranche 0** : comptes créés (avec ton accord), dev et réel séparés, page vide en ligne, installée sur le vrai iPhone et le vrai Xiaomi. Prouve la chaîne sans métier.
- **Tranche 1** : connexion de deux comptes de test, vente (date, prix, catégorie), visible sur l'autre téléphone après Rafraîchir. Preuves : test auto à deux sessions (Chromium et WebKit), test RLS, contrôle sur les deux téléphones.
