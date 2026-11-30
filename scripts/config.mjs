// Configuration partagée entre le collecteur réel et le générateur de démo.

// Aéroports / villes de départ (codes IATA "ville" acceptés par l'API Aviasales)
export const ORIGINS = {
  PAR: "Paris",
  LYS: "Lyon",
  MRS: "Marseille",
  NCE: "Nice",
  TLS: "Toulouse",
  BOD: "Bordeaux",
  NTE: "Nantes",
  LIL: "Lille",
  MPL: "Montpellier",
};

// Destinations au Cameroun
export const DESTINATIONS = {
  DLA: "Douala",
  NSI: "Yaoundé",
};

// Combien de mois à l'avance (≈ 1 an et demi)
export const MONTHS_AHEAD = 18;

export const AIRLINES = {
  AF: "Air France",
  SS: "Corsair",
  KL: "KLM",
  SN: "Brussels Airlines",
  TP: "TAP Air Portugal",
  AT: "Royal Air Maroc",
  ET: "Ethiopian",
  TK: "Turkish Airlines",
  QR: "Qatar Airways",
  EK: "Emirates",
  LH: "Lufthansa",
  IB: "Iberia",
  KQ: "Kenya Airways",
  MS: "EgyptAir",
  TU: "Tunisair",
  SV: "Saudia",
  UX: "Air Europa",
  BA: "British Airways",
  HV: "Transavia",
  VY: "Vueling",
  PC: "Pegasus",
  AH: "Air Algérie",
  KP: "ASKY",
  WB: "RwandAir",
  TC: "Air Tanzania",
  LX: "Swiss",
  OS: "Austrian",
  AZ: "ITA Airways",
  "5O": "ASL Airlines",
  TO: "Transavia France",
  W4: "Wizz Air",
  FR: "Ryanair",
  U2: "easyJet",
  AC: "Air Canada",
  RJ: "Royal Jordanian",
  ME: "Middle East Airlines",
  GF: "Gulf Air",
  WY: "Oman Air",
  AW: "Africa World Airlines",
};

// Dates utilitaires (UTC pour éviter les surprises de fuseau)
export function addMonths(date, n) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + n, 1));
}
export function ym(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
