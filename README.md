# Vols pas chers France → Cameroun

Site statique (inspiré de louishanquiez.fr/weekends) qui liste les meilleurs prix de vols depuis la France vers **Douala (DLA)** et **Yaoundé (NSI)**, jusqu'à **18 mois à l'avance**, classés par prix, avec :

- un graphique « meilleur prix par mois » (clic = filtre sur le mois) pour comparer toute la période d'un coup d'œil ;
- filtres : ville de départ, destination, mois, dates de départ et de retour, prix min/max, durée du séjour, escales, compagnie ;
- chaque vol a des boutons de réservation (Google Flights, Aviasales, Skyscanner, Kayak) pré-remplis avec le trajet et les dates exacts ;
- tri par n'importe quelle colonne (prix croissant par défaut) ;
- données rafraîchies **toutes les 4 heures** par GitHub Actions, puis déployées sur GitHub Pages.

## Mise en route

1. Crée un compte gratuit sur [Travelpayouts](https://www.travelpayouts.com/) et récupère ton **API token** (et éventuellement ton *marker* d'affilié).
2. Pousse ce repo sur GitHub.
3. `Settings → Secrets and variables → Actions` : ajoute `TRAVELPAYOUTS_TOKEN` (et `TRAVELPAYOUTS_MARKER`, optionnel).
4. `Settings → Pages → Source : GitHub Actions`.
5. Lance le workflow une première fois (`Actions → Mise à jour… → Run workflow`). Ensuite il tourne tout seul toutes les 4 h.

## Développement local

```powershell
node scripts/make-demo.mjs      # données FICTIVES (bandeau d'avertissement affiché)
node scripts/serve.mjs          # http://localhost:8080
# ou, avec un vrai token :
$env:TRAVELPAYOUTS_TOKEN="xxx"; node scripts/fetch-deals.mjs
```

## Personnaliser

`scripts/config.mjs` : villes de départ, destinations, horizon (`MONTHS_AHEAD`), noms de compagnies.

## À savoir

- Les prix viennent de l'API de données d'Aviasales : ce sont des **prix en cache** issus des recherches récentes d'utilisateurs, pas des tarifs temps réel. Certaines dates lointaines ou certains trajets peuvent donc avoir peu ou pas d'offres. Toujours revérifier avant de réserver (liens Google Flights / Aviasales fournis).
- Le workflow refuse d'écraser les données si plus de la moitié des requêtes échouent.
- Le cron GitHub s'exprime en UTC et peut avoir quelques minutes de retard.

## Pourquoi ces fonctionnalités
Trouver le billet France → Cameroun le moins cher sans comparer cinq sites à la main.
- **Données Travelpayouts rafraîchies toutes les 4 h (GitHub Actions + Pages)** : un site statique gratuit, toujours à jour, sans serveur.
- **Aéroports regroupés par ville (Douala ; Yaoundé = YAO + NSI fusionnés)** : on pense en villes, pas en codes IATA.
- **Graphique « meilleur prix par mois » + filtres dates/prix/compagnie/escales** : voir d'un coup d'œil le bon mois sur 18 mois.
- **Boutons de réservation par vol (Google Flights, Aviasales, Skyscanner, Kayak)** : vérifier le prix réel sur le site de son choix avec trajet et dates pré-remplis ; le bouton principal pointe sur le vol exact trouvé.
- **Prix « indicatifs » + bouton « prix actuel »** : les prix viennent du cache Aviasales, pas du temps réel ; on le dit et on renvoie vers le prix du jour.
- **PWA (sans bouton « Installer ») et interface mobile simplifiée** : usage principal sur téléphone Android.
- **Caches du service worker isolés** : plusieurs sites sur le même domaine GitHub Pages ne s'écrasent plus mutuellement.
