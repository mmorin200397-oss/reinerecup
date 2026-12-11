# Prompt de lancement — « Reines de la récup »

> À coller tel quel dans une nouvelle session ouverte dans `C:\Users\adm_mmo\IA\Reines de la récup`.

---

Lance le skill `nouveau-projet` pour l'application décrite ci-dessous. Commence par un grill (skill `grilling`) sur les points ouverts, puis écris `SPEC.md` et `PLAN.md`. Ne code rien avant que j'aie validé la spec et le plan.

## Contexte

Deux amies, Lys et Léa, font de l'achat-revente d'occasion : jouets, livres, puzzles, jeux. Elles achètent (vide-greniers, brocantes, lots…) et revendent article par article. Aujourd'hui, pas d'outil : elles veulent suivre leurs comptes et savoir ce qui se vend le mieux pour vendre plus.

## Utilisatrices et appareils

- Deux utilisatrices, chacune sur son téléphone, qui partagent les **mêmes données**.
- **Mobile seulement.** Appareils inconnus : au moins un Huawei récent, donc **peut-être sans les services Google** (pas de Play Store). Il faut aussi que ça marche sur iPhone au cas où.
- Synchronisation : quand l'une saisit un achat ou une vente, l'autre le voit en ouvrant ou en rafraîchissant l'appli. Pas besoin d'instantané : un délai d'une minute environ suffit.

## Besoins exprimés (leurs mots, reformulés)

1. **Achats** : date, lieu (où), prix payé, nombre d'articles **si connu** (pas toujours : achat en lot), détail facultatif.
2. **Ventes**, article par article : date, prix de vente, catégorie, marque, détail facultatif (ce que c'est).
3. **Inventaire** : ce qui a été acheté et pas encore vendu.
4. **Page mensuelle** : dépensé par mois, gagné par mois, bénéfice.
5. **Graphique « ce qu'on vend le plus »** par catégorie (camembert ou barres).
6. **Courbe du bénéfice sur l'année.**
7. **Statistiques pour vendre plus** (à proposer et trier au grill) : catégories et marques les plus rentables, marge moyenne, prix de vente moyen, délai moyen entre achat et vente, stock qui dort depuis longtemps, meilleurs lieux d'achat, tendance par mois (saisonnalité).

## Catégories et marques de départ

Listes modifiables dans l'appli (ajout, renommage), pas figées dans le code.

| Catégorie | Sous-catégories ou marques citées |
|---|---|
| Livres | éveil, documentaires, BD, École des loisirs, Disney, histoires |
| Puzzles | Djeco, Janod, Nathan, Ravensburger |
| Jeux éducatifs | Djeco, Nathan, Piccolia, Oxybul |
| Jeux de cartes (bataille, familles…) | Djeco, Nathan, Oxybul, Piccolia |
| Jeux de construction | — |
| Gros jouets (poussette, trotteur…) | — |
| Jeux d'éveil bébé (peluches, livres en tissu…) | — |

Attention : pour les livres, la liste mélange genres (BD, documentaires) et éditeurs (École des loisirs, Disney). À clarifier au grill.

## Choix par défaut proposés (à contester au grill)

- **Appli web installable (PWA)** plutôt qu'appli Android/iOS : s'installe depuis le navigateur sur l'écran d'accueil, sans store, donc marche sur un Huawei sans services Google et sur iPhone. Pas de compilation, pas de publication sur un store.
- **Données partagées dans un service hébergé** (proposition : Supabase, offre gratuite : base de données + comptes + synchro), car leurs téléphones doivent joindre les données depuis n'importe où ; mon PC n'est pas joignable de l'extérieur. Me demander avant de créer un compte ou d'ajouter une dépendance.
- **Une connexion par personne** (deux comptes) et chaque saisie garde **qui** l'a faite.
- **Connexion internet requise** pour saisir (pas de mode hors ligne en V1).
- **Montants en euros**, saisie rapide au pouce (gros boutons, peu de champs obligatoires, catégorie et marque en listes).
- **Export CSV** de toutes les données, pour qu'elles ne soient jamais prisonnières de l'appli.
- Données de test séparées des vraies données (instance de dev distincte).

## Points ouverts à trancher au grill

1. **Achat en lot et bénéfice** : comment calculer le bénéfice d'une vente quand l'article vient d'un lot sans nombre d'articles ? (bénéfice global par mois seulement ? coût réparti à parts égales ? lien facultatif vente → lot ?)
2. **Frais** : faut-il saisir les frais de plateforme (Vinted, Leboncoin…), d'envoi, de déplacement ? Sur quelle plateforme vendent-elles ?
3. **Partage entre elles** : comptes communs à 50/50, ou suivi de qui a payé quoi et qui doit combien à l'autre ?
4. **Inventaire** : saisit-on chaque article à l'achat, ou seulement à la vente ? (impact direct sur le délai de vente et le stock qui dort)
5. **Photos** des articles : utile ou non en V1 ?
6. **Qui administre** l'appli (création des comptes, sauvegardes) ?

## Méthode

Suis mon `CLAUDE.md` global : spec avant code, tranches verticales testées et commitées une par une, TDD, preuve dans l'appli réelle (navigateur en vue mobile), sobriété (pas de dépendance sans me demander), secrets dans `.env`.

Première tranche suggérée : saisir une vente sur un téléphone et la voir apparaître sur l'autre. C'est le cœur du besoin et le choix technique le plus risqué : autant le prouver en premier.
