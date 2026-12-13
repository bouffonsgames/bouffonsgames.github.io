// Adresse et clé PUBLIQUE du serveur Supabase (sans danger dans le code).
// Ne jamais mettre ici la clé "secret" / service_role.
window.BG_CONFIG = {
  supabaseUrl: "https://khepekzyzomkglswfnky.supabase.co",
  supabaseCle: "sb_publishable_vdtqCv8aHjpiQqEkoD6aAg_mCV4IRnd",
};

// Joueurs test (bouton « + Joueur test » des salons). Chaque fenêtre de test porte le nom « bg-testeur-N » :
// elle garde ses propres données (compte, pseudo…) à part, pour être un joueur différent du tien.
(function () {
  const m = /^bg-testeur-([1-8])$/.exec(window.name || "");
  if (!m || window.parent === window) return;
  window.BG_TESTEUR = Number(m[1]);
  const prefixe = "bg_test" + m[1] + ":";
  const S = Storage.prototype, lire = S.getItem, ecrire = S.setItem, effacer = S.removeItem;
  S.getItem = function (k) { return lire.call(this, prefixe + k); };
  S.setItem = function (k, v) { return ecrire.call(this, prefixe + k, v); };
  S.removeItem = function (k) { return effacer.call(this, prefixe + k); };
  document.documentElement.classList.add("bg-testeur");
  const style = document.createElement("style");
  style.textContent = "html.bg-testeur body > header, html.bg-testeur .bandeau-salon, html.bg-testeur footer { display: none !important; }";
  document.head.appendChild(style);
})();

// iPhone / iPad : pas de zoom automatique quand on touche un champ de texte (on peut toujours zoomer avec deux doigts).
(function () {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const m = document.querySelector('meta[name="viewport"]');
  if (ios && m && !/maximum-scale/.test(m.content)) m.content += ", maximum-scale=1";
})();
