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
  const o = r.origin_airport || r.origin;
  const d = r.destination_airport || r.destination;
  const gf =
    `https://www.google.com/travel/flights?hl=fr&curr=EUR&q=` +
    encodeURIComponent(`Vols de ${o} à ${d} le ${dep}${ret ? ` retour le ${ret}` : ""}`);
  let link = r.link ? `https://www.aviasales.com${r.link}` : null;
  if (link && MARKER) link += (link.includes("?") ? "&" : "?") + `marker=${encodeURIComponent(MARKER)}`;
  return {
    o,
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

if (failed > jobs.length / 2) {
  console.error(`Trop d'échecs (${failed}/${jobs.length}) — on n'écrase pas les données.`);
  process.exit(1);
}

// Dédoublonnage
const seen = new Set();
const unique = deals
  .filter((d) => {
    const k = [d.o, d.d, d.dep, d.ret, d.price, d.air, d.type].join("|");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  })
  .sort((a, b) => a.price - b.price);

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
