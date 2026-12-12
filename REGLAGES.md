# Réglages à faire à la mise en service

Valeurs de `docs/js/config.js` qui diffèrent entre le dev et l'instance réelle.

| Réglage | Dev | Réel | Pourquoi |
|---|---|---|---|
| `supabaseUrl`, `clePublique` | projet de dev | projet réel (tranche 10) | adresse et clé publique du projet Supabase |
| `administratrice` | « l'administratrice » | prénom de l'administratrice | message « La base est en sommeil : demande à … de la réveiller » (US-9.4, DC-45, RD-4) ; texte générique en dev ; « Lys » sur la vraie base (DC-100) |
