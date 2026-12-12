// Adresse du projet Supabase et clé publique (publiques par nature : la sécurité tient aux règles d'accès, DC-3).
// DC-100 : la page publiée (GitHub Pages) vise la vraie base ; servie ailleurs (127.0.0.1, recette), elle vise le dev.
// Le dev est la valeur par défaut : un hôte inconnu ne touche jamais aux vraies données.
(function () {
  const DEV = {
    supabaseUrl: 'https://lpfahmedmotrgrfxqlnh.supabase.co',
    clePublique: 'sb_publishable_6guq8gea_CKiIkTq1chqFw_uLjUw7-L',
    // Qui réveille la base en pause (US-9.4, DC-45) : texte générique en dev.
    administratrice: 'l\'administratrice',
  };
  const REEL = {
    supabaseUrl: 'https://buifwwpdryabpjxsglkx.supabase.co',
    clePublique: 'sb_publishable_kMDRMh3jd4r52v6nQeMVyA_DprIh-yX',
    administratrice: 'Lys',
  };
  const HOTE_PUBLIE = 'mmorin200397-oss.github.io';
  window.CONFIG = location.hostname === HOTE_PUBLIE ? REEL : DEV;
})();
