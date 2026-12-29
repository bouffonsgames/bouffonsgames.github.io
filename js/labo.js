// Espace de test privé. Son contenu est chiffré (labo/*.bin) : sans la clé, enregistrée sur l'appareil de son propriétaire, il ne se passe rien.
(() => {
  const NOM = "bg_labo", base = new URL("../labo/", document.currentScript.src).href;
  const lire = () => { try { return localStorage.getItem(NOM); } catch { return null; } };
  async function ouvrir(fichier) {
    const cle = lire(); if (!cle) return null;
    try {
      const brut = Uint8Array.from(atob(cle.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const k = await crypto.subtle.importKey("raw", brut, "AES-GCM", false, ["decrypt"]);
      const d = new Uint8Array(await (await fetch(base + fichier)).arrayBuffer());
      return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d.slice(0, 12) }, k, d.slice(12))));
    } catch { return null; }
  }
  window.BG_LABO = { NOM, ouvrir };
  const jeux = document.querySelector(".accueil-corps .jeux");
  if (jeux && lire()) ouvrir("b.bin").then((c) => {
    if (!c) return;
    const a = document.createElement("a"); a.className = "carte dispo"; a.href = base; a.style.setProperty("--illu", `url("${c.image}")`);
    a.innerHTML = `<div class="infos"><span class="info"></span></div><div><div class="nom"></div><div class="detail"></div></div>`;
    a.querySelector(".info").textContent = c.info; a.querySelector(".nom").textContent = c.nom; a.querySelector(".detail").textContent = c.detail;
    const premiere = jeux.querySelector(".carte"); jeux.insertBefore(a, premiere);
  });
})();
