// Collecte les prix des vols France → Cameroun via l'API de données Travelpayouts/Aviasales
// (gratuite, nécessite un token : https://www.travelpayouts.com/).
// Usage : TRAVELPAYOUTS_TOKEN=xxx node scripts/fetch-deals.mjs
import { writeFile, mkdir } from "node:fs/promises";
import { ORIGINS, DESTINATIONS, MONTHS_AHEAD, AIRLINES, addMonths, ym } from "./config.mjs";

const TOKEN = process.env.TRAVELPAYOUTS_TOKEN;
const MARKER = process.env.TRAVELPAYOUTS_MARKER || ""; // optionnel : ton ID affilié
if (!TOKEN) {
  console.error("TRAVELPAYOUTS_TOKEN manquant. Voir README.md.");
  process.exit(1);
}

const API = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates";
const PER_QUERY_KEEP = 40; // meilleures offres gardées par (départ, destination, mois, type)
const CONCURRENCY = 4;

const now = new Date();
const today = now.toISOString().slice(0, 10);
const maxDate = new Date(now.getTime() + MONTHS_AHEAD * 30.5 * 86400000).toISOString().slice(0, 10);
const months = [];
for (let i = 0; i <= MONTHS_AHEAD; i++) months.push(ym(addMonths(now, i)));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function query({ origin, destination, month, oneWay }) {
  const params = new URLSearchParams({
    origin,
    destination,
    departure_at: month,
    one_way: String(oneWay),
    unique: "false",
    sorting: "price",
    direct: "false",
    currency: "eur",
    market: "fr",
    limit: "1000",
    page: "1",
    token: TOKEN,
  });
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(`${API}?${params}`, { headers: { "Accept-Encoding": "gzip" } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      const json = await res.json();
      if (json.success === false) throw new Error(json.error || "API error");
      return json.data || [];
    } catch (e) {
      if (attempt === 4) {
        console.warn(`  ! échec ${origin}-${destination} ${month} ${oneWay ? "AS" : "AR"} : ${e.message}`);
        return null;
      }
      await sleep(1000 * attempt);
    }
  }
}

function toDeal(r, oneWay) {
  if (!r.departure_at || typeof r.price !== "number") return null;
  const dep = r.departure_at.slice(0, 10);
  if (dep < today || dep > maxDate) return null;
  const ret = r.return_at ? r.return_at.slice(0, 10) : null;
  if (!oneWay && !ret) return null;
  const nights = ret ? Math.round((Date.parse(ret) - Date.parse(dep)) / 86400000) : null;
  // codes "ville" (PAR, DLA…) pour regrouper les aéroports d'une même ville
  const o = r.origin;
  const d = r.destination === "YAO" ? "NSI" : r.destination; // YAO = code ville de Yaoundé
  const oa = r.origin_airport || null;
  const gf =
    `https://www.google.com/travel/flights?hl=fr&curr=EUR&q=` +
    encodeURIComponent(`Vols de ${o} à ${d} le ${dep}${ret ? ` retour le ${ret}` : ""}`);
  let link = r.link ? `https://www.aviasales.com${r.link}` : null;
  if (link && MARKER) link += (link.includes("?") ? "&" : "?") + `marker=${encodeURIComponent(MARKER)}`;
  return {
    o,
    oa,
    d,
    dep: r.departure_at.slice(0, 16),
    ret: r.return_at ? r.return_at.slice(0, 16) : null,
    nights,
    price: Math.round(r.price * 100) / 100,
    air: r.airline || null,
    stops: r.transfers ?? null,
    stopsBack: oneWay ? null : r.return_transfers ?? null,
    dur: r.duration_to ?? r.duration ?? null,
    durBack: r.duration_back ?? null,
    type: oneWay ? "AS" : "AR",
    gf,
    av: link,
  };
}

const jobs = [];
for (const origin of Object.keys(ORIGINS))
  for (const destination of Object.keys(DESTINATIONS))
    for (const month of months)
      for (const oneWay of [false, true]) jobs.push({ origin, destination, month, oneWay });

console.log(`${jobs.length} requêtes (${months[0]} → ${months.at(-1)})`);

const deals = [];
let failed = 0;
let cursor = 0;
async function worker() {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    const rows = await query(job);
    if (rows === null) {
      failed++;
      continue;
    }
    rows
      .map((r) => toDeal(r, job.oneWay))
      .filter(Boolean)
      .sort((a, b) => a.price - b.price)
      .slice(0, PER_QUERY_KEEP)
      .forEach((d) => deals.push(d));
    await sleep(120);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// --- Source complémentaire : derniers prix trouvés (v2/prices/latest), plus de couverture ---
async function latest(origin, destination, oneWay) {
  const params = new URLSearchParams({
    origin, destination, currency: "eur", period_type: "year", one_way: String(oneWay),
    page: "1", limit: "1000", sorting: "price", show_to_affiliates: "true", token: TOKEN,
  });
  try {
    const res = await fetch(`https://api.travelpayouts.com/v2/prices/latest?${params}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return Array.isArray(json.data) ? json.data : [];
  } catch (e) {
    console.warn(`  ! latest ${origin}-${destination} ${oneWay ? "AS" : "AR"} : ${e.message}`);
    return [];
  }
}
let extra = 0;
for (const origin of Object.keys(ORIGINS))
  for (const destination of Object.keys(DESTINATIONS))
    for (const oneWay of [false, true]) {
      const rows = await latest(origin, destination, oneWay);
      for (const r of rows) {
        const dep = r.depart_date;
        const ret = r.return_date || null;
        if (!dep || typeof r.value !== "number" || dep < today || dep > maxDate) continue;
        if (!oneWay && !ret) continue;
        const gf =
          `https://www.google.com/travel/flights?hl=fr&curr=EUR&q=` +
          encodeURIComponent(`Vols de ${origin} à ${destination} le ${dep}${ret ? ` retour le ${ret}` : ""}`);
        deals.push({
          o: origin, oa: null, d: destination, dep, ret,
          nights: ret ? Math.round((Date.parse(ret) - Date.parse(dep)) / 86400000) : null,
          price: Math.round(r.value * 100) / 100, air: null,
          stops: typeof r.number_of_changes === "number" ? r.number_of_changes : null,
          stopsBack: oneWay || typeof r.number_of_changes !== "number" ? null : r.number_of_changes,
          dur: null, durBack: null, type: oneWay ? "AS" : "AR", gf, av: null,
        });
        extra++;
      }
      await sleep(120);
    }
console.log(`Source complémentaire : ${extra} offres.`);

if (failed > jobs.length / 2) {
  console.error(`Trop d'échecs (${failed}/${jobs.length}) — on n'écrase pas les données.`);
  process.exit(1);
}

// Dédoublonnage : une seule offre (la moins chère, la plus détaillée) par départ/retour/trajet
const best = new Map();
for (const d of deals.sort((a, b) => a.price - b.price || (b.air ? 1 : 0) - (a.air ? 1 : 0))) {
  const k = [d.o, d.d, d.dep.slice(0, 10), (d.ret || "").slice(0, 10), d.type].join("|");
  if (!best.has(k)) best.set(k, d);
}
const unique = [...best.values()].sort((a, b) => a.price - b.price);

const out = {
  meta: {
    generatedAt: new Date().toISOString(),
    demo: false,
    source: "Travelpayouts / Aviasales (prix en cache, collectés auprès des recherches récentes)",
    horizonMonths: MONTHS_AHEAD,
    origins: ORIGINS,
    destinations: DESTINATIONS,
    airlines: AIRLINES,
    requests: jobs.length,
    failed,
  },
  deals: unique,
};

await mkdir("site/data", { recursive: true });
await writeFile("site/data/deals.json", JSON.stringify(out));
console.log(`OK : ${unique.length} offres, ${failed} requêtes en échec.`);
