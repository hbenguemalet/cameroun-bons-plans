// Génère des données FICTIVES pour développer l'interface sans token.
// Le fichier produit contient meta.demo = true : le site affiche un bandeau d'avertissement.
import { writeFile, mkdir } from "node:fs/promises";
import { ORIGINS, DESTINATIONS, MONTHS_AHEAD, AIRLINES, addMonths, ym } from "./config.mjs";

let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const now = new Date();
const airlines = ["AF", "SS", "SN", "ET", "TK", "AT", "KL", "QR", "TP"];
const deals = [];
const pad = (n) => String(n).padStart(2, "0");

for (const o of Object.keys(ORIGINS)) {
  for (const d of Object.keys(DESTINATIONS)) {
    for (let m = 0; m <= MONTHS_AHEAD; m++) {
      const first = addMonths(now, m);
      const month = first.getUTCMonth() + 1;
      // saisonnalité : juillet-août / décembre chers, janvier-mars et sept-nov moins chers
      const season = [1.1, 0.8, 0.82, 0.9, 0.95, 1.0, 1.5, 1.55, 0.85, 0.82, 0.88, 1.35][month - 1];
      for (let k = 0; k < 14; k++) {
        const day = 1 + Math.floor(rnd() * 27);
        const dep = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day));
        if (dep < now) continue;
        const oneWay = rnd() < 0.3;
        const nights = oneWay ? null : pick([7, 10, 14, 15, 21, 28, 30, 45]);
        const ret = oneWay ? null : new Date(dep.getTime() + nights * 86400000);
        const stops = rnd() < 0.25 ? 0 : rnd() < 0.7 ? 1 : 2;
        const base = (oneWay ? 230 : 430) * season * (0.8 + rnd() * 0.6) * (stops === 0 ? 1.15 : 1) * (o === "PAR" ? 0.92 : 1.08);
        const dd = (x) => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
        const depT = `${dd(dep)}T${pad(6 + Math.floor(rnd() * 16))}:${pick(["00", "15", "30", "45"])}`;
        const retT = ret ? `${dd(ret)}T${pad(6 + Math.floor(rnd() * 16))}:${pick(["00", "15", "30", "45"])}` : null;
        deals.push({
          o, d, dep: depT, ret: retT, nights,
          price: Math.round(base * 100) / 100,
          air: pick(airlines), stops, stopsBack: oneWay ? null : stops,
          dur: 400 + stops * 240 + Math.floor(rnd() * 200), durBack: oneWay ? null : 420 + stops * 240,
          type: oneWay ? "AS" : "AR",
          gf: `https://www.google.com/travel/flights?hl=fr&curr=EUR&q=${encodeURIComponent(`Vols de ${o} à ${d} le ${dd(dep)}`)}`,
          av: null,
        });
      }
    }
  }
}
deals.sort((a, b) => a.price - b.price);

await mkdir("site/data", { recursive: true });
await writeFile(
  "site/data/deals.json",
  JSON.stringify({
    meta: { generatedAt: new Date().toISOString(), demo: true, source: "DONNÉES FICTIVES", horizonMonths: MONTHS_AHEAD, origins: ORIGINS, destinations: DESTINATIONS, airlines: AIRLINES },
    deals,
  })
);
console.log(`Démo : ${deals.length} offres fictives.`);
