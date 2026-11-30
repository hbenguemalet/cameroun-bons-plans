(async function () {
  const $ = (id) => document.getElementById(id);
  const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
  const eur0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const DAYS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
  const PAGE = 100;

  let data;
  try {
    data = await (await fetch("data/deals.json", { cache: "no-cache" })).json();
  } catch (e) {
    $("empty").hidden = false;
    $("empty").textContent = "Données indisponibles pour le moment.";
    return;
  }
  const { meta, deals } = data;
  if (meta.demo) $("demo").hidden = false;

  const fmtDate = (s) => {
    if (!s) return "—";
    const d = new Date(s.slice(0, 10) + "T00:00:00Z");
    return `${DAYS[d.getUTCDay()]} ${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(2, 4)}`;
  };
  const fmtDur = (m) => (m == null ? "—" : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);
  const monthLabel = (ym) => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(2, 4)}`;

  // Pré-calculs
  deals.forEach((d) => {
    d.month = d.dep.slice(0, 7);
    d.maxStops = d.stops == null ? 9 : Math.max(d.stops, d.stopsBack ?? 0);
  });

  // Filtres
  const origins = [...new Set(deals.map((d) => d.o))];
  const dests = [...new Set(deals.map((d) => d.d))];
  const months = [...new Set(deals.map((d) => d.month))].sort();
  const fill = (sel, items, all) => {
    sel.innerHTML = `<option value="">${all}</option>` + items.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
  };
  fill($("f-origin"), origins.map((o) => [o, meta.origins[o] || o]), "Toutes les villes");
  fill($("f-dest"), dests.map((d) => [d, `${meta.destinations[d] || d} (${d})`]), "Toutes");
  fill($("f-month"), months.map((m) => [m, monthLabel(m)]), "Tous les mois");

  const state = { sort: "price", dir: 1, shown: PAGE };
  const ids = ["origin", "dest", "type", "month", "stay", "stops", "price"];

  const sorters = {
    price: (d) => d.price,
    dep: (d) => d.dep,
    ret: (d) => d.ret || "9",
    nights: (d) => d.nights ?? 9999,
    dest: (d) => d.d,
    orig: (d) => d.o,
    stops: (d) => d.maxStops,
    dur: (d) => d.dur ?? 99999,
    air: (d) => d.air || "~",
  };

  function filtered(skipMonth) {
    const f = Object.fromEntries(ids.map((i) => [i, $("f-" + i).value]));
    const [smin, smax] = f.stay ? f.stay.split("-").map(Number) : [0, 1e9];
    const pmax = f.price ? +f.price : Infinity;
    return deals.filter(
      (d) =>
        (!f.origin || d.o === f.origin) &&
        (!f.dest || d.d === f.dest) &&
        (!f.type || d.type === f.type) &&
        (skipMonth || !f.month || d.month === f.month) &&
        (!f.stay || (d.nights != null && d.nights >= smin && d.nights <= smax)) &&
        (f.stops === "" || d.maxStops <= +f.stops) &&
        d.price <= pmax
    );
  }

  function renderBars() {
    const list = filtered(true);
    const best = {};
    list.forEach((d) => { if (!(d.month in best) || d.price < best[d.month]) best[d.month] = d.price; });
    const vals = Object.values(best);
    const min = Math.min(...vals), max = Math.max(...vals);
    const cur = $("f-month").value;
    $("bars").innerHTML = months
      .map((m) => {
        const p = best[m];
        if (p == null) return `<div class="bar none"><div class="fill" style="height:3px"></div><div class="m">${monthLabel(m)}</div></div>`;
        const h = 18 + ((p - min) / (max - min || 1)) * 62;
        return `<button class="bar${p === min ? " best" : ""}${cur === m ? " active" : ""}" data-m="${m}" title="${monthLabel(m)} : dès ${eur.format(p)}">
          <span class="p">${eur0.format(p)}</span><div class="fill" style="height:${h}%"></div><span class="m">${monthLabel(m)}</span></button>`;
      })
      .join("");
  }

  function renderRows() {
    const list = filtered(false);
    const get = sorters[state.sort];
    list.sort((a, b) => {
      const x = get(a), y = get(b);
      return (x < y ? -1 : x > y ? 1 : a.price - b.price) * state.dir;
    });
    $("count").textContent = `${list.length.toLocaleString("fr-FR")} offre${list.length > 1 ? "s" : ""}`;
    $("empty").hidden = list.length > 0;
    const slice = list.slice(0, state.shown);
    $("rows").innerHTML = slice
      .map((d) => {
        const stops = d.stops == null ? "—" : d.maxStops === 0 ? "Direct" : `${d.maxStops} escale${d.maxStops > 1 ? "s" : ""}`;
        const cls = d.maxStops === 0 ? "" : d.maxStops === 1 ? " s1" : " s2";
        const links =
          `<a href="${d.gf}" target="_blank" rel="noopener">Google Flights</a>` +
          (d.av ? `<a href="${d.av}" target="_blank" rel="noopener">Aviasales</a>` : "");
        return `<tr>
          <td>${fmtDate(d.dep)}<small>${d.dep.slice(11) || ""}</small></td>
          <td>${d.type === "AS" ? "<small>Aller simple</small>" : fmtDate(d.ret) + `<small>${(d.ret || "").slice(11)}</small>`}</td>
          <td>${d.nights != null ? d.nights + " j" : "—"}</td>
          <td>${meta.destinations[d.d] || d.d} <small>${d.d}</small></td>
          <td class="price">${eur.format(d.price)}</td>
          <td>${meta.origins[d.o] || d.o} <small>${d.o}</small></td>
          <td><span class="tag${cls}">${stops}</span></td>
          <td>${fmtDur(d.dur)}</td>
          <td>${(meta.airlines && meta.airlines[d.air]) || d.air || "—"}</td>
          <td>${links}</td></tr>`;
      })
      .join("");
    $("more").hidden = list.length <= state.shown;
    document.querySelectorAll("th[data-sort]").forEach((th) => {
      th.classList.toggle("sorted", th.dataset.sort === state.sort);
      th.classList.toggle("asc", state.dir === 1);
      th.classList.toggle("desc", state.dir === -1);
    });
  }

  const refresh = () => { state.shown = PAGE; renderBars(); renderRows(); };
  ids.forEach((i) => $("f-" + i).addEventListener("input", refresh));
  $("reset").onclick = () => { ids.forEach((i) => ($("f-" + i).value = i === "type" ? "AR" : "")); refresh(); };
  $("more").onclick = () => { state.shown += PAGE; renderRows(); };
  $("bars").addEventListener("click", (e) => {
    const b = e.target.closest(".bar[data-m]");
    if (!b) return;
    $("f-month").value = $("f-month").value === b.dataset.m ? "" : b.dataset.m;
    refresh();
  });
  document.querySelectorAll("th[data-sort]").forEach((th) =>
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      state.dir = state.sort === k ? -state.dir : 1;
      state.sort = k;
      renderRows();
    })
  );

  const when = new Date(meta.generatedAt).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
  $("foot").textContent =
    `Mis à jour le ${when} (actualisation automatique toutes les 4 h). Source : ${meta.source}. ` +
    `Prix TTC indicatifs, issus d'un cache de recherches récentes : ils peuvent avoir changé, à revérifier avant de réserver.`;

  refresh();
})();
