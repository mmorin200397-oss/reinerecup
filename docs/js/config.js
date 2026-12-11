// Adresse du projet Supabase et clé publique (publiques par nature : la sécurité tient aux règles d'accès, DC-3).
// Projet de DEV. L'instance réelle aura sa propre adresse et sa propre clé (tranche 10).
window.CONFIG = {
  supabaseUrl: 'https://lpfahmedmotrgrfxqlnh.supabase.co',
  clePublique: 'sb_publishable_6guq8gea_CKiIkTq1chqFw_uLjUw7-L',
  // Qui réveille la base en pause (US-9.4, DC-45) : texte générique en dev, prénom réglé à la mise en service (REGLAGES.md).
  administratrice: 'l\'administratrice',
};
