# Vérifications par tranche

## Tranche 1

### Revue de conception (avant tout test et tout code)
- Qui : agent `relecteur-conception` ; quand : 2026-12-11 ; commit de départ : `5aed794`.
- 1re lecture : 0 bloquante, 11 majeures (RD-1 à RD-12, sauf RD-8 en partie), 6 mineures (RD-13 à RD-17, RD-8 en partie). Toutes traitées en réécrivant DC-12 à DC-24 ; questions de la relecture devenues choix par défaut 12 à 15 de la spec (« tranche 1, à valider »).
- 2e lecture (une seule, comme prévu) : RD-1 à RD-17 fermées. Deux majeures nouvelles : RD-18 (rejeu de `ajouter_articles` non reconnu) et RD-19 (vue `achats_resume` qui contournerait la RLS ; `revoke … from public`). Corrigées exactement selon la correction proposée par le relecteur (table `envois`, `security_invoker`, `revoke from public, anon`, tests ajoutés à DC-24), non relues une 3e fois ; elles sont contrôlées par `securite.test.js` et par la relecture du code.
- Écartées : aucune.
