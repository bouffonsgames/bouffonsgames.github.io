// Sur les pages de jeu : si la partie fait partie d'une session, petit bandeau « Session ABCD » avec le lien du
// classement commun, et retour automatique à la session quand le jeu est fini (ou quand l'hôte lance le suivant).
// À charger après compte.js.
(function () {
  const RACINE = new URL("..", document.currentScript.src).href;
  const params = new URLSearchParams(location.search);
  const codePartie = () => new URLSearchParams(location.search).get("code");

  let infos = null;
  try { infos = JSON.parse(sessionStorage.getItem("bg_session") || "null"); } catch {}
  if (params.get("session") && params.get("code")) {
    infos = { ...(infos?.code === params.get("session") ? infos : {}), code: params.get("session"), partie: params.get("code") };
    try { sessionStorage.setItem("bg_session", JSON.stringify(infos)); } catch {}
  }
  if (!infos?.code || !infos.partie || codePartie() !== infos.partie) return;

  const lienSession = `${RACINE}session/?code=${encodeURIComponent(infos.code)}`;
  const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const style = document.createElement("style");
  style.textContent = `
    .bandeau-session { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 70; display: flex; align-items: center; gap: 12px;
      padding: 8px 8px 8px 16px; border-radius: 999px; background: #0D0D0F; color: #fff; font-size: 13.5px; box-shadow: 0 18px 40px -16px rgba(0,0,0,.6);
      max-width: calc(100vw - 24px); }
    .bandeau-session b { font-weight: 750; }
    .bandeau-session small { color: rgba(255,255,255,.6); }
    .bandeau-session a, .bandeau-session button { font: inherit; font-size: 13px; font-weight: 700; padding: 7px 14px; border-radius: 999px; border: 0; cursor: pointer;
      background: #fff; color: #0A0A0A; white-space: nowrap; }
    .bandeau-session button.discret { background: rgba(255,255,255,.12); color: #fff; }
    .bandeau-session.fin { padding: 10px 10px 10px 20px; font-size: 15px; background: linear-gradient(100deg, #2A1E05, #0D0D0F 60%); box-shadow: 0 0 0 1px rgba(245,197,66,.45), 0 20px 50px -16px rgba(0,0,0,.7); }
    @media (max-width: 640px) { .bandeau-session { bottom: 10px; font-size: 12.5px; } .bandeau-session small { display: none; } }`;
  document.head.appendChild(style);

  const bandeau = document.createElement("div");
  bandeau.className = "bandeau-session";
  document.body.appendChild(bandeau);

  let session = null, minuteur = null, resteAvant = null;
  const etapeIci = () => session?.programme?.findIndex((e) => e.code === infos.partie) ?? -1;

  function rendu() {
    const i = etapeIci();
    if (!session || i < 0) { bandeau.innerHTML = `<span>🏆 <b>Session ${echapper(infos.code)}</b></span><a href="${lienSession}">Classement</a>`; return; }
    const etape = session.programme[i];
    const total = session.programme.length;
    const mesPoints = Number(session.points?.[BG.joueur?.id] || 0);
    const suivante = session.etape > i && session.programme[session.etape]?.statut === "en_cours" ? session.programme[session.etape] : null;

    if (etape.statut === "finie" || etape.statut === "passee" || suivante) {
      const gain = (etape.resultats || []).find((r) => r.id === BG.joueur?.id)?.points;
      bandeau.classList.add("fin");
      if (resteAvant === null) resteAvant = 15;
      const message = suivante ? "Le jeu suivant a commencé !" : etape.statut === "finie" ? `Jeu fini${gain ? ` : +${gain} pts de session` : ""} !` : "Jeu passé.";
      bandeau.innerHTML = `<span>🏆 <b>${message}</b> <small>Retour à la session dans ${resteAvant} s</small></span>` +
        `<a href="${lienSession}">Voir le classement</a><button type="button" class="discret" data-rester>Rester ici</button>`;
      bandeau.querySelector("[data-rester]").onclick = () => { clearInterval(minuteur); minuteur = "arrete"; bandeau.querySelector("small").textContent = ""; };
      if (!minuteur) {
        minuteur = setInterval(() => {
          resteAvant--;
          if (resteAvant <= 0) { clearInterval(minuteur); location.href = lienSession; return; }
          const s = bandeau.querySelector("small"); if (s) s.textContent = `Retour à la session dans ${resteAvant} s`;
        }, 1000);
      }
      return;
    }
    bandeau.innerHTML = `<span>🏆 <b>Session ${echapper(session.code)}</b> <small>· jeu ${i + 1}/${total} · ${mesPoints} pt${mesPoints > 1 ? "s" : ""}</small></span>` +
      `<a href="${lienSession}">Classement</a>`;
  }

  async function demarrer() {
    await BG.pret;
    const { data } = await BG.sb.from("sessions").select("*").eq("code", infos.code).maybeSingle();
    session = data;
    rendu();
    if (!session) return;
    BG.direct("session:" + session.id, { sessions: (e) => {
        if (e.eventType === "UPDATE" && e.new.version >= (session?.version ?? 0)) { session = e.new; rendu(); }
      } })
      .subscribe();
    setInterval(async () => {
      if (document.hidden) return;
      const { data: s } = await BG.sb.from("sessions").select("*").eq("id", session.id).maybeSingle();
      if (s && s.version >= session.version) { session = s; rendu(); }
    }, 6000);
  }
  rendu();
  demarrer();
})();
