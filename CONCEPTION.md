# Les Reines de la Récup : conception

Registre de conception : une décision par ligne, numérotée `DC-n`, jamais renumérotée (ce qui est décidé, pourquoi, la solution écartée). Chaque tranche ajoute les siennes sous `## Tranche k`. Une décision abandonnée est barrée (« remplacée par DC-m »), jamais effacée.

## Socle
- **DC-1 Appli web installable (PWA)** : HTML, CSS et JavaScript simples dans `docs/`, sans outil de compilation, avec un manifeste (nom, icône, plein écran). Pourquoi : un seul code pour Android et iPhone, sans store ni compte Apple ni Mac. Écartée : appli native (deux codes, store, Mac obligatoire pour iPhone).
- **DC-2 Pages sur GitHub Pages** : le dossier `docs/` est publié tel quel (GitHub Pages ne sait publier que la racine ou `docs/` sans outil en plus). Pourquoi : gratuit, HTTPS, rien à installer en plus. Conséquence : le code est public, donc aucun secret ni donnée dedans. Écartés : Cloudflare Pages, Netlify (un compte de plus).
- **DC-3 Données et comptes sur Supabase** (offre gratuite, région Europe). La clé publique est dans le code (normal) ; toute la sécurité repose sur les règles d'accès par ligne (RLS). La clé d'administration reste dans `.env`, exclu de Git. Écarté : serveur sur le PC (pas joignable de l'extérieur).
- **DC-4 Bibliothèque Supabase** : un seul fichier copié dans `docs/vendor/`, version figée, notée ici à la tranche 1. Pas de `npm install` à l'exécution. Écartés : appels écrits à la main (plus de code à tester pour les sessions).
- **DC-5 Pas de service worker en V1** : rien en cache, donc jamais de vieille version coincée sur un téléphone. Le brouillon (US-9) utilise le stockage local du navigateur.
- **DC-6 Tests** : logique de calcul (coûts, bénéfices, dette, statistiques) en fonctions pures testées par `node --test tests/auto/`. Parcours dans le navigateur testés avec Playwright sur Chromium et WebKit, contre l'instance de dev.
- **DC-7 Instances** : dev = projet Supabase + site GitHub Pages sur les comptes de l'utilisateur, données inventées ; réel = comptes de l'administratrice (Lys ou Léa). Serveur local de pages pour les tests : `127.0.0.1:3222` (dev), `3223` (tests auto).
- **DC-8 Montants en centimes entiers**, dates au format `AAAA-MM-JJ` sans heure. Pourquoi : pas d'erreur d'arrondi, pas de décalage de fuseau.

## Tranche 0
- **DC-9 (tranche 0) Icônes dessinées par un script** (`outils/icones.js`, Node seul) : couronne dorée sur fond framboise, en 180 (iPhone), 192 et 512 px (Android). Pourquoi : pas d'outil de dessin à installer, icône régénérable. Écartée : image faite à la main (non reproductible).
- **DC-10 (tranche 0) Serveur local de pages** (`tests/serveur.js`) : sert `docs/` sur `127.0.0.1` seulement, sans cache, refuse tout chemin hors de `docs/`. Il ne sert qu'au dev et aux tests ; les téléphones passent par GitHub Pages.
- **DC-11 (tranche 0) Adresses de dev** : site `https://mmorin200397-oss.github.io/reinerecup/` (dépôt `mmorin200397-oss/reinerecup`, publié depuis la branche `site`, dossier `docs/`, car le garde-fou du poste interdit d'envoyer `main`) ; projet Supabase de dev `reines-recup-dev` (`https://lpfahmedmotrgrfxqlnh.supabase.co`, région West EU Irlande, RLS automatique sur les nouvelles tables). Mise en ligne : la branche `site` est recalée sur `main` puis envoyée, avec l'accord de l'utilisateur.
