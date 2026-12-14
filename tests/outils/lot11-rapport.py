import json, re, io, datetime
RAC = r"C:\Users\adm_mmo\IA\Reines de la récup\.claude\worktrees\keen-euler-2c13ea"
PR = RAC + r"\tests\preuves-V1\campagne-1\\"

# 1) Calcul à la main (preuve), à partir des dates et montants de JR-F (cahier §4.2), sans lire l'appli
d = datetime.date
ventes = {  # vente: (catégorie, date d'achat du lot, date de vente)
 'V1': ('Livres', d(2025,11,10), d(2026,1,20)), 'V2': ('Livres', d(2025,11,10), d(2026,3,10)), 'V3': ('Puzzles', d(2025,11,10), d(2026,3,25)),
 'V4': ('Puzzles', d(2026,1,12), d(2026,3,28)), 'V5': ('Livres', d(2026,3,20), d(2026,4,5)), 'V6': ('Puzzles', d(2026,3,20), d(2026,4,10)), 'V7': ('Livres', d(2026,1,12), d(2026,5,5))}
jours = {k: (v[2]-v[1]).days for k, v in ventes.items()}
def moy(cat, mois=None, extra=()):
    l = [jours[k] for k, v in ventes.items() if v[0] == cat and (mois is None or v[2].month == mois)] + list(extra)
    return sum(l)/len(l), len(l), sum(l)
benef_mois = {1: 10.00-20.01, 2: 0.0, 3: 25+16.5+14-15-40, 4: 9+17, 5: 11.0, 6: -9.98}
cumul, c = [], 0.0
for m in range(1, 7): c += benef_mois[m]; cumul.append(round(c, 2))
calcul = {
 'delais_jours_par_vente': jours,
 'delai_Tout': {'Puzzles': moy('Puzzles'), 'Livres': moy('Livres')},
 'delai_mars': {'Puzzles': moy('Puzzles', 3), 'Livres': moy('Livres', 3)},
 'delai_avec_vente_P5b_23_06_(8 j)': {'Livres': moy('Livres', None, (8,))},
 'remarque_CC-3': "75 jours est le seul délai de V4 (12/01 -> 28/03) ; la moyenne des trois ventes de Puzzles est (135+75+21)/3 = 77, comme CT-74",
 'cumul_benefice_2026_janvier_a_juin': cumul,
 'benefice_mensuel_2026': benef_mois,
 'barres_2026': {'Livres': sum(1 for v in ventes.values() if v[0]=='Livres'), 'Puzzles': sum(1 for v in ventes.values() if v[0]=='Puzzles')},
}
json.dump(calcul, io.open(PR + 'CT-69-80-calcul.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print(json.dumps(calcul, ensure_ascii=False)[:900])

# 2) Verdicts et preuves
L = 'campagne-1/CT-69-80-lecture-resultats.json'; B = 'campagne-1/CT-70-76-reprise-resultats.json'; E = 'campagne-1/CT-lot11-ecritures-resultats.json'; K = 'campagne-1/CT-lot11-bords-resultats.json'; C = 'campagne-1/CT-69-80-calcul.json'
cas = {
 'CT-69': ('OK c1 (L7 non joué : pas de « masquer » dans Listes, « Supprimer » refusé tant que la catégorie a des articles)', f'{L} (ct69), campagne-1/CT-69-L1.txt, CT-69-L1.png, CT-69-L8.txt, CT-69-L8.png, {K} (ct69 : L7), campagne-1/CT-69-L7-listes.txt, {C}'),
 'CT-70': ('OK c1', f'{B} (ct70), campagne-1/CT-70-L1.txt, CT-70-L1.png, CT-70-L4.txt, CT-70-L4.png, {C}'),
 'CT-71': ('OK c1', f'{B} (ct71 : L1 à L3), {E} (ct71 : L4), campagne-1/CT-71-L4.txt, CT-71-L4.png, {C}'),
 'CT-72': ('OK c1 (liste Période : voir OBS Lot 11)', f'{L} (ct72)'),
 'CT-73': ('OK c1', f'{L} (stat.L1, stat.livres), campagne-1/CT-73-L1-statistiques.txt, CT-73-L1-statistiques.png, {E} (ct73 : L3), campagne-1/CT-73-L3.txt, CT-73-L3.png'),
 'CT-74': ('OK c1', f'{L} (stat.L1, stat.mars, stat.puzzles), campagne-1/CT-74-L2-mars.txt, {E} (ct74 : L4), campagne-1/CT-74-L4.txt, {C}'),
 'CT-75': ('OK c1', f'{L} (stat.L1, stat.mars_dort, stat.eveil90), {B} (ct75 : L3)'),
 'CT-76': ('OK c1 (N appliqué à Entrée ou à la sortie du champ : voir OBS Lot 11)', f'{B} (ct76 : L1 à L10, L12), campagne-1/CT-76-L7.txt, CT-76-L7.png, CT-76-L10.txt, {E} (ct76 : L11), campagne-1/CT-76-L11.txt, CT-76-L11.png'),
 'CT-77': ('OK c1', f'{B} (tout.lieux : L1), {L} (stat.annee2026, stat.mars, stat.puzzles), campagne-1/CT-73-L1-statistiques.txt, CT-74-L2-mars.txt'),
 'CT-78': ('OK c1', f'{B} (tout.prix), {L} (stat.annee2026, stat.livres, stat.mars), campagne-1/CT-73-L1-statistiques.txt'),
 'CT-79': ('OK c1', f'{B} (tout.saisonTexte), {L} (stat.mars, stat.livres), {E} (ct79 : L4), campagne-1/CT-79-L4.txt'),
 'CT-80': ('OK c1 (L5 et L6 : saisonnalité affichée, H-37 non tenue, voir OBS Lot 11)', f'{L} (stat.avril, stat.eveil, stat.jeux, stat.mars, stat.mai, stat.livresMars, stat.puzzlesAnnee)'),
}
f = RAC + r'\tests\PLAN-DE-TESTS-V1-C-bilan-export-generales.md'
t = io.open(f, encoding='utf-8').read().split('\n'); n = 0
for i, l in enumerate(t):
    m = re.match(r'\| (CT-\d+) \|', l)
    if m and m.group(1) in cas and l.rstrip().endswith('| | |'):
        v, p = cas[m.group(1)]; t[i] = l.rstrip()[:-len('| | |')] + f'| {v} | {p} |'; n += 1
io.open(f, 'w', encoding='utf-8', newline='').write('\n'.join(t)); print('cahier C : lignes remplies', n)
f = RAC + r'\tests\CAS-COMPLEMENTAIRES-V1.md'
t = io.open(f, encoding='utf-8').read().split('\n'); n = 0
for i, l in enumerate(t):
    if l.startswith('| CC-3 |') and l.rstrip().endswith('| | |'):
        t[i] = l.rstrip()[:-len('| | |')] + f'| KO c1 | {L} (stat.L1, stat.puzzles), {E} (ct74 : L4), {C} ; L1 et L3 : attendu Puzzles 75 j, obtenu 77 j (recalcul à la main 77 j, attendu du cahier faux, ANO-10) ; L2 et L4 conformes |'; n += 1
io.open(f, 'w', encoding='utf-8', newline='').write('\n'.join(t)); print('CC-3 lignes remplies', n)

# 3) Rapport
f = RAC + r'\tests\RAPPORT-DE-TESTS-V1.md'
t = io.open(f, encoding='utf-8').read().split('\n')
def ins_after(prefix, lines, start=0):
    for i in range(start, len(t)):
        if t[i].startswith(prefix): t[i+1:i+1] = lines; return i
    raise SystemExit('introuvable : ' + prefix)
for i, l in enumerate(t):
    if l.startswith('- **Commit testé** : `f4d5561` au lot 10'):
        t[i] = l.replace('`f4d5561` au lot 10', '`da39524` au lot 11 (US-11, US-12, 14/12/2026) ; `f4d5561` au lot 10', 1); break
lot11 = ['### Lot 11 (US-11 et US-12 : CT-69 à CT-80, et CC-3)',
 "Chromium 160.0.8195.19 (Playwright, mobile 390 x 844, Lys, D_sim 30/06/2026) ; WebKit 27.2 en lecture seule (barres, courbe, statistiques, saisie de N). Départ **JR-F** (39 sur 39, `JRF-avant-lot11.json`) ; chaque cas qui écrit repart de JR-F restauré (`JRF-lot11-ct71.json`, `-ct73`, `-ct74`, `-ct79`, `-ct76`, `-ct69b`, `-bords2`, `-bords3`, `-bords4`) ; fin de lot : JR-F restauré, **39 sur 39** (`JRF-fin-lot11.json`). Après le lot : `node tests/outils/cahier.js` donne **Verdicts : @@VERDICTS@@**.",
 "- **OK** : CT-69 à CT-80 (12 cas ; CT-69 L7 non joué, voir §5). **KO** : CC-3 (L1 et L3 : attendu 75 j pour les Puzzles, obtenu 77 j, recalcul à la main 77 j : attendu du cahier faux, ANO-10). Aucun cas entièrement non joué.",
 "- Bords joués : période sans vente (février, année 2025, B0 sans aucune saisie), une seule vente (mai), vente à 0,00 € et frais plus grands que le prix (bénéfice négatif, « Encaissé −3,00 € »), catégories et lieux à `<script>`, guillemets, accents, émoji et 200 caractères (rien d'exécuté, aucun débordement), changement de période en rafale et double appui (le dernier choix gagne), rechargement sur Statistiques (retour à « Mois », choix remis à « Tout » et « Toutes »).",
 "- Console : aucune erreur propre à l'appli ; le 400 de `supprimer_categorie` (CT-69 L7, refus attendu) ; le refus de feuille de style (CSP) sous WebKit est l'artefact de l'outil déjà noté."]
i = [k for k, l in enumerate(t) if l.startswith('## 3. Anomalies')][0]
t[i-1:i-1] = lot11
ins_after('- **ANO-9 (mineure)', ["- **ANO-10 (mineure) : CC-3 attend 75 j pour les Puzzles, le calcul donne 77 j (attendu du cahier faux ; l'appli est cohérente avec CT-74)** (CC-3 L1 et L3 ; US-12.2, CD-53). Étapes : JR-F, D_sim 30/06/2026 ; Bilan > Statistiques ; Période « Tout », Catégorie « Toutes » (L1) puis « Puzzles » (L3). Attendu (CC-3) : Puzzles 75 j (3 ventes). Obtenu : Puzzles 77 j (3 ventes), Livres 80 j. Recalcul à la main : V3 135 j (10/11/2025 au 25/03/2026), V4 75 j, V6 21 j, soit 231 / 3 = 77 ; 75 est le seul délai de V4 ; CT-74, même scénario, attend 77 j et l'obtient. Défaut probable du cahier (comme ANO-5). Preuve : `CT-69-80-lecture-resultats.json` (stat.L1, stat.puzzles), `CT-69-80-calcul.json`. État : ouverte."])
ins_after('- (Lot 10, une ligne chacune', ["- (Lot 11, une ligne chacune, sans numéro.) 1) Le seuil N du stock qui dort ne s'applique qu'à Entrée ou à la sortie du champ : taper les chiffres ne met pas la liste à jour tant que le champ n'est pas quitté (à confirmer avec le clavier d'un vrai téléphone) ; une valeur refusée reste écrite dans le champ avec le message « Indique un nombre de jours entre 1 et 3 650 » et la liste garde l'ancien N. 2) CT-69 L7 : Listes n'offre pas de « masquer » ; « Supprimer » une catégorie utilisée est refusé (« 4 articles utilisent cette catégorie : change d'abord leur catégorie »), donc une catégorie qui a des ventes ne peut pas disparaître des barres. 3) CT-80 L5 et L6 : la saisonnalité reste affichée (elle compte toutes les périodes, 7 puis 4 ventes) alors que H-37 supposait la période choisie ; l'appli suit CD-57 (période ignorée), à trancher avec Q-37. 4) CT-72 : la liste « Période » offre « Tout », l'année choisie et ses mois (2026, ou 2025 selon le sélecteur « Année »), pas « Année 2025 » et « Année 2026 » en même temps ; l'année choisie dans « Mois » reste choisie dans « Statistiques ». 5) La base accepte une vente dont les frais dépassent le prix (5,00 € de prix, 8,00 € de frais : bénéfice négatif) ; la saisie par la page de ce cas n'est pas jouée. 6) Un nom de catégorie ou de lieu de 200 caractères s'affiche en entier, sans débordement horizontal ; lisibilité de la ligne longue non jugée."])
ins_after('- Lot 10 :', ["- Lot 11 : CT-69 L7 non joué (aucune fonction « masquer » dans Listes ; « Supprimer » est refusé tant que des articles utilisent la catégorie, voir OBS). D_sim 30/06/2026 par `page.clock.setFixedTime` ; achats et ventes ajoutés par les fonctions de la base (jetons de Lys et Léa), base remise à JR-F après chaque cas. WebKit : lecture seule, pas les cas qui écrivent. CC-3 L4 identique à CT-74 L4 (joué une fois, 66 j). Une première version du script CT-76 (`fill` sans Entrée) n'appliquait pas N : écartée, refaite au clavier avec Entrée (`lot11-b.js`) ; les parties ct70, ct71 et ct76 de `CT-69-80-lecture-resultats.json` sont de cette première version et ne servent pas de preuve."])
io.open(f, 'w', encoding='utf-8', newline='').write('\n'.join(t)); print('rapport ok')
