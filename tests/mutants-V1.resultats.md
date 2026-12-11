# Test des tests — Reines de la récup

Commit testé : ca07f8f · Lancé le 2026-12-11 · Commande : `cp ../../../.env .env 2>/dev/null; node --test tests/auto/` · Délai par mutant : 664 s

Passe partielle : M2, M26 rejoués, les autres résultats viennent des passes précédentes (colonne Commit).

| Mutant | Exigence | Fichier | Changement | Pourquoi | Résultat | Vu par | Commit |
|---|---|---|---|---|---|---|---|
| M1 | US-2.5 | docs/js/calculs.js | `return Array.from({ length: n }, (_, k) => base + (k < reste ? 1 : 0))` → `return Array.from({ length: n }, (_, k) => base);` | centimes du reste perdus : la somme des coûts n'égale plus le prix du  | tué | US-2.5 : le coût du lot est réparti, la somme fait le prix, les centim | 6eeecb2 |
| M2 | US-2.5 | docs/js/calculs.js | `if (n <= 0) return [];` → `if (n <= 1) return [];` | un lot d'un seul article n'a plus de coût | tué | US-2.5 : le coût du lot est réparti, la somme fait le prix, les centim | ca07f8f |
| M3 | US-2.6 | docs/js/calculs.js | `tries.forEach((a, k) => { res[a.id] = couts[k]; });` → `tries.forEach((a, k) => { res[a.id] = couts[0]; });` | tous les articles reçoivent le coût du premier | tué | US-2.5 / US-2.6 : chaque article reçoit le coût de sa place, triée par | 6eeecb2 |
| M4 | US-2.3 | docs/js/calculs.js | `m[2].length > 2) return` → `m[2].length > 3) return` | trois décimales acceptées | tué | US-2.3 : le prix accepte la virgule ou le point, refuse négatif, trop  | 6eeecb2 |
| M5 | US-2.3 | docs/js/calculs.js | `centimes > PLAFOND_CENTIMES) return` → `centimes > PLAFOND_CENTIMES + 1) return` | plafond 100 000 € dépassé d'un centime accepté | tué | US-2.3 : le prix accepte la virgule ou le point, refuse négatif, trop  | 6eeecb2 |
| M6 | US-2.3 | docs/js/calculs.js | `const m = /^(\d*)(?:[.,](\d+))?$/.exec(t);` → `const m = /^(\d*)(?:[.](\d+))?$/.exec(t);` | la virgule n'est plus acceptée | tué | US-2.3 : le prix accepte la virgule ou le point, refuse négatif, trop  | 6eeecb2 |
| M7 | US-3.2 | docs/js/calculs.js | `return lireCentimes(t, MESSAGES_FRAIS);` → `return lireCentimes(t.replace('-', ''), MESSAGES_FRAIS);` | frais négatifs acceptés | tué | US-3.2 : frais : vide = 0, même lecture que le prix, messages propres  | 6eeecb2 |
| M8 | US-3.3 | docs/js/calculs.js | `function benefice(prix, frais, cout) { return prix - frais - cout; }` → `function benefice(prix, frais, cout) { return prix - cout; }` | frais oubliés dans le bénéfice | tué | US-3.3 : bénéfice = prix − frais − coût, peut être négatif ; montants  | 6eeecb2 |
| M9 | US-4.3 | docs/js/calculs.js | `valeurCentimes: articles.reduce((s, a) => s + a.cout_centimes, 0)` → `valeurCentimes: articles.reduce((s, a) => Math.max(s, a.cout_centimes)` | valeur du stock fausse | tué | US-4.3 : nombre et valeur du stock (somme exacte des coûts), stock vid | 6eeecb2 |
| M10 | US-5.2 | docs/js/calculs.js | `if (nbSorties === 0) t += ' (aucune vente)';` → `if (nbSorties <= 1) t += ' (aucune vente)';` | confirmation qui tait une vente | tué | US-5.2 / US-5.3 : la confirmation dit ce qui sera supprimé, avec les n | 6eeecb2 |
| M11 | US-5.2 | docs/js/calculs.js | `if (!sortie) return 'Supprimer cet article ?` → `if (true) return 'Supprimer cet article ?` | confirmation qui ne dit pas que la vente part aussi | tué | US-5.2 / US-5.3 : la confirmation dit ce qui sera supprimé, avec les n | 6eeecb2 |
| M12 | US-9.2 | docs/js/calculs.js | `return b && typeof b === 'object' ? b : null;` → `return null;` | brouillon jamais retrouvé | tué | US-9.2 : brouillon par personne, relu tel quel, effacé ; stockage cass | 6eeecb2 |
| M13 | US-9.2 | docs/js/calculs.js | `try { stockage.setItem(cleBrouillon(idCompte), JSON.stringify(b)); ret` → `try { return true; }` | brouillon jamais écrit | tué | US-9.2 : brouillon par personne, relu tel quel, effacé ; stockage cass | 6eeecb2 |
| M14 | US-8.1 | docs/js/calculs.js | `t.paye_centimes - t.encaisse_centimes + t.verse_centimes - t.recu_cent` → `t.paye_centimes - t.encaisse_centimes + t.verse_centimes + t.recu_cent` | règlement reçu compté dans le mauvais sens | tué | US-8.3 : un règlement remet la dette à 0 ; versé et reçu comptent dans | 6eeecb2 |
| M15 | CD-41 | docs/js/calculs.js | `Math.floor(Math.abs(ecart) / 2)` → `Math.round(Math.abs(ecart) / 2)` | demi-centime arrondi au-dessus | tué | choix 41 : dette arrondie au centime inférieur ; quittes sous 2 centim | 6eeecb2 |
| M16 | US-8.2 | docs/js/calculs.js | `return ecart > 0 ? { de: y.profil` → `return ecart < 0 ? { de: y.profil` | la dette change de sens | tué | US-8.1 / US-8.2 : Lys a payé 100 €, rien d'autre : Léa doit 50 € à Lys | 6eeecb2 |
| M17 | CD-7 | docs/js/calculs.js | `m.encaisse += s.prix_centimes - (s.frais_centimes \|\| 0);` → `m.encaisse += s.prix_centimes;` | frais oubliés dans l'encaissé du mois | tué | US-10.1 : par mois, dépensé, encaissé net, bénéfice = encaissé net − d | 6eeecb2 |
| M18 | CD-28 | docs/js/calculs.js | `else m.sansVente += (couts && couts[s.article_id]) \|\| 0;` → `else { m.sansVente += (couts && couts[s.article_id]) \|\| 0; m.encaiss` | perte retirée une seconde fois du bénéfice | tué | US-10.1 : par mois, dépensé, encaissé net, bénéfice = encaissé net − d | 6eeecb2 |
| M19 | US-10.3 | docs/js/calculs.js | `for (const k of Object.keys(total)) total[k] += m[k];` → `for (const k of Object.keys(total)) total[k] = m[k];` | total de l'année = décembre seul | tué | US-10.3 / choix 28 : total de l'année ; le coût des sorties sans vente | 6eeecb2 |
| M20 | CD-47 | docs/js/calculs.js | `if (anneeDe(s.date_sortie) !== annee) return;` → `if (anneeDe(s.date_sortie) < annee) return;` | ventes de l'année suivante comptées | tué | US-10.1 : par mois, dépensé, encaissé net, bénéfice = encaissé net − d | 6eeecb2 |
| M21 | CD-60 | docs/js/calculs.js | `return '\uFEFF' + [titres` → `return [titres` | CSV sans BOM : accents abîmés dans Excel | tué | US-13.1 / choix 60 : fichier avec BOM, point-virgule, fins de ligne Wi | 6eeecb2 |
| M22 | CD-60 | docs/js/calculs.js | `/^[=+\-@\t\r]/.test(s)` → `/^[=+@\t\r]/.test(s)` | texte commençant par - non protégé | tué | US-13.1 / choix 60 : un texte saisi qui ressemble à une formule est pr | 6eeecb2 |
| M23 | CD-60 | docs/js/calculs.js | `join(';') + '\r\n'` → `join(';') + '\n'` | fins de ligne LF au lieu de CRLF | tué | US-13.1 / choix 60 : fichier avec BOM, point-virgule, fins de ligne Wi | 6eeecb2 |
| M24 | EG-8 | docs/js/calculs.js | `.replace(/</g, '&lt;')` → `` | < non échappé : injection de HTML | tué | Sécurité : echapper() neutralise le HTML, guillemets compris | 6eeecb2 |
| M25 | US-9.3 | docs/js/appli.js | `const idEnvoi = brouillon ? brouillon.id : C.nouvelId(); // tiré` → `const idEnvoi = C.nouvelId(); // tiré` | achat repris d'un brouillon renvoyé avec un nouvel identifiant : doubl | tué | [chromium] US-9.2 / US-9.3 : achat commencé, réponse perdue, appli rec | 6eeecb2 |
| M26 | US-9.3 | docs/js/appli.js | `const idEnvoi = sortie ? sortie.id : brouillon ? brouillon.id : C.nouv` → `const idEnvoi = sortie ? sortie.id : C.nouvelId();` | vente reprise d'un brouillon renvoyée avec un nouvel identifiant | tué | [chromium] US-9.3 (M26) : vente envoyée, réponse perdue, appli recharg | ca07f8f |
| M27 | US-9.1 | docs/js/appli.js | `if (err) { msg.textContent = messageErreur(err, true); bouton.textCont` → `if (err) { return; }` | échec d'enregistrement silencieux, pas de Réessayer | tué | [chromium] US-9.2 / US-9.3 : achat commencé, réponse perdue, appli rec | 6eeecb2 |
| M28 | US-9.2 | docs/js/appli.js | `C.ecrireBrouillon(stockage, compte, achat ? {` → `false && C.ecrireBrouillon(stockage, compte, achat ? {` | achat en cours jamais gardé en brouillon | tué | [chromium] US-9.2 / US-9.3 : achat commencé, réponse perdue, appli rec | 6eeecb2 |
| M29 | US-13.2 | outils/sauvegarde-lib.js | `if (!Array.isArray(s.tables[t.nom])) throw` → `if (false) throw` | sauvegarde sans une table acceptée | tué | US-13.2 / DC-85 : une sauvegarde abîmée est refusée avant tout SQL | 6eeecb2 |
| M30 | US-13.2 | outils/sauvegarde-lib.js | `if (vues.has(k)) throw` → `if (false) throw` | sauvegarde à clé en double acceptée | tué | US-13.2 / relecture m2 : une sauvegarde aux clés en double ou à un lie | 6eeecb2 |
| M31 | US-13.2 | outils/sauvegarde-lib.js | `if (!s \|\| s.instance !== 'dev') throw` → `if (!s) throw` | sauvegarde du réel restaurée sur le dev | tué | US-13.2 / DC-94 / RD-2 : une sauvegarde du réel ne s'applique jamais a | 6eeecb2 |

## Taux
- Mutants tués : 31/31 (équivalents et invalides exclus)
- Exigences dont la panne est détectée : 20/20 (tous leurs mutants tués)
- Survivants à juger : aucun
