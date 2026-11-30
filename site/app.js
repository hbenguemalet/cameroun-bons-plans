const $ = (id) => document.getElementById(id);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

// Bouton « Installer » (Chrome Android)
let installEvent = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
  $("install").hidden = false;
});
window.addEventListener("appinstalled", () => { $("install").hidden = true; });
$("install-btn").addEventListener("click", async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  $("install").hidden = true;
});

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignoré */ } },
};

(async function () {
  const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
  const eur0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const longDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
  const PAGE = 20;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  let data;
  try {
    const res = await fetch("data/deals.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch {
    $("count").textContent = "Les prix ne sont pas disponibles pour le moment. Réessayez plus tard.";
    return;
  }
  const { meta, deals } = data;
  if (meta.demo) $("demo").hidden = false;

  const fmtDate = (s) => cap(longDate.format(new Date(s.slice(0, 10) + "T00:00:00Z")));
  const fmtHour = (s) => (s && s.length > 10 ? s.slice(11, 16).replace(":", " h ") : "");
  const fmtDur = (m) => (m == null ? "" : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);
  const monthLabel = (ym) => cap(monthName.format(new Date(ym + "-01T00:00:00Z")));

  deals.forEach((d) => {
    d.month = d.dep.slice(0, 7);
    d.maxStops = d.stops == null ? 9 : Math.max(d.stops, d.stopsBack ?? 0);
  });

  const origins = [...new Set(deals.map((d) => d.o))];
  const dests = [...new Set(deals.map((d) => d.d))];
  const months = [...new Set(deals.map((d) => d.month))].sort();

  const opts = (items, all) => (all ? `<option value="">${all}</option>` : "") + items.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
  $("f-origin").innerHTML = opts(origins.map((o) => [o, meta.origins[o] || o]), "Toute la France (afficher tout)");
  $("f-dest").innerHTML = opts(dests.map((d) => [d, `${meta.destinations[d] || d}`]), "Douala ou Yaoundé");

  // Préférences mémorisées
  const DEFAULTS = { origin: "", month: "", type: "AR", dest: "", stay: "", stops: "", price: "", sort: "price" };
  let prefs = { ...DEFAULTS };
  try { Object.assign(prefs, JSON.parse(store.get("prefs") || "{}")); } catch { /* ignoré */ }
  if (prefs.origin && !origins.includes(prefs.origin)) prefs.origin = "";
  if (prefs.month && !months.includes(prefs.month)) prefs.month = "";
  const fields = { origin: "f-origin", dest: "f-dest", type: "f-type", stay: "f-stay", stops: "f-stops", price: "f-price", sort: "f-sort" };
  const syncInputs = () => Object.entries(fields).forEach(([k, id]) => ($(id).value = prefs[k]));
  syncInputs();

  let shown = PAGE;

  function filter(skipMonth) {
    const [smin, smax] = prefs.stay ? prefs.stay.split("-").map(Number) : [0, 1e9];
    const pmax = prefs.price ? +prefs.price : Infinity;
    return deals.filter(
      (d) =>
        (!prefs.origin || d.o === prefs.origin) &&
        (!prefs.dest || d.d === prefs.dest) &&
        (!prefs.type || d.type === prefs.type) &&
        (skipMonth || !prefs.month || d.month === prefs.month) &&
        (!prefs.stay || (d.nights != null && d.nights >= smin && d.nights <= smax)) &&
        (prefs.stops === "" || d.maxStops <= +prefs.stops) &&
        d.price <= pmax
    );
  }

  function renderMonths() {
    const best = {};
    filter(true).forEach((d) => { if (!(d.month in best) || d.price < best[d.month]) best[d.month] = d.price; });
    const min = Math.min(...Object.values(best));
    const chip = (val, title, sub, cls, disabled, extra) =>
      `<button type="button" class="chip ${cls}" data-m="${val}" ${disabled ? "disabled" : ""} aria-pressed="${prefs.month === val}">
        <b>${title}</b><span>${sub}</span>${extra ? `<small>${extra}</small>` : ""}</button>`;
    $("months").innerHTML =
      chip("", "Tous les mois", "", prefs.month === "" ? "on" : "", false, "") +
      months.map((m) => {
        const p = best[m];
        const y = m.slice(2, 4);
        if (p == null) return chip(m, `${monthLabel(m)} ${y}`, "—", "", true, "");
        const isBest = p === min;
        return chip(m, `${monthLabel(m)} ${y}`, `dès ${eur0.format(p)}`, (prefs.month === m ? "on" : "") + (isBest ? " best" : ""), false, isBest ? "★ le moins cher" : "");
      }).join("");
  }

  function renderList() {
    const list = filter(false);
    if (prefs.sort === "date") list.sort((a, b) => (a.dep < b.dep ? -1 : a.dep > b.dep ? 1 : a.price - b.price));
    else list.sort((a, b) => a.price - b.price);

    $("count").textContent = list.length
      ? `${list.length.toLocaleString("fr-FR")} vol${list.length > 1 ? "s" : ""} trouvé${list.length > 1 ? "s" : ""}`
      : "";
    $("empty").hidden = list.length > 0;

    $("list").innerHTML = list.slice(0, shown).map((d, i) => {
      const stops = d.stops == null ? "" : d.maxStops === 0 ? "Vol direct" : `${d.maxStops} escale${d.maxStops > 1 ? "s" : ""}`;
      const cls = d.maxStops === 0 ? "" : d.maxStops === 1 ? "s1" : "s2";
      const air = (meta.airlines && meta.airlines[d.air]) || d.air || "";
      const isBest = i === 0 && prefs.sort === "price";
      const dep = fmtHour(d.dep);
      const ret = fmtHour(d.ret);
      const facts = [
        `<li><span class="k">Aller :</span> ${fmtDate(d.dep)}${dep ? ` à ${dep}` : ""}</li>`,
        d.type === "AR" && d.ret ? `<li><span class="k">Retour :</span> ${fmtDate(d.ret)}${ret ? ` à ${ret}` : ""}</li>` : "",
        d.nights != null ? `<li><span class="k">Séjour :</span> ${d.nights} jour${d.nights > 1 ? "s" : ""} sur place</li>` : "",
        air || d.dur ? `<li><span class="k">${air ? "Compagnie :" : "Durée :"}</span> ${air}${air && d.dur ? " · " : ""}${d.dur ? `${fmtDur(d.dur)} de trajet` : ""}</li>` : "",
      ].join("");
      return `<article class="card${isBest ? " best" : ""}">
        ${isBest ? '<div class="ribbon">★ Le moins cher</div>' : ""}
        <div class="top">
          <div><div class="dest">${meta.destinations[d.d] || d.d}</div><div class="from">depuis ${meta.origins[d.o] || d.o}${d.oa && d.oa !== d.o ? ` (${d.oa})` : ""}</div></div>
          <div class="price"><b>${eur.format(d.price)}</b><small>${d.type === "AS" ? "aller simple" : "aller-retour"}</small></div>
        </div>
        <ul class="facts">${facts}</ul>
        ${stops ? `<span class="tag ${cls}">${stops}</span>` : ""}
        <a class="go" href="${d.gf}" target="_blank" rel="noopener">Voir ce vol →</a>
        ${d.av ? `<a class="alt" href="${d.av}" target="_blank" rel="noopener">ou voir sur Aviasales</a>` : ""}
      </article>`;
    }).join("");
    $("more-btn").hidden = list.length <= shown;
  }

  const save = () => store.set("prefs", JSON.stringify(prefs));
  const refresh = () => { shown = PAGE; save(); renderMonths(); renderList(); };

  Object.entries(fields).forEach(([k, id]) =>
    $(id).addEventListener("input", () => { prefs[k] = $(id).value; refresh(); })
  );
  $("months").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b || b.disabled) return;
    prefs.month = b.dataset.m;
    refresh();
    $("count").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const reset = () => { prefs = { ...DEFAULTS }; syncInputs(); refresh(); };
  $("reset").onclick = reset;
  $("reset2").onclick = reset;
  $("more-btn").onclick = () => { shown += PAGE; renderList(); };

  // Fraîcheur des données, en mots simples
  const hours = Math.max(0, Math.round((Date.now() - new Date(meta.generatedAt).getTime()) / 3600000));
  const ago = hours < 1 ? "il y a moins d'une heure" : hours < 24 ? `il y a ${hours} heure${hours > 1 ? "s" : ""}` : `il y a ${Math.round(hours / 24)} jour(s)`;
  $("foot").textContent =
    `Prix mis à jour ${ago} (le site se met à jour tout seul toutes les 4 heures). ` +
    `Les prix peuvent avoir changé : vérifiez-les en touchant « Voir ce vol » avant de réserver.`;

  refresh();
})();
