# Station-to-station

Wandelen van station naar station in België, in het Nederlands, Frans en Engels. Je kiest een vertrekstation, een eindstation en je uren. De site toont welke wandelingen in je dag passen, met de treinen, een kaart, een hoogteprofiel en een GPX-bestand.

De site is een gewone map met bestanden (`site/`). Er is geen server en geen bouwstap: de reisplanner doorzoekt de dienstregeling in de browser.

## Starten

```bash
npm start
```

Open daarna http://localhost:8000. Controleren doe je met:

```bash
npm test
```

## Wat zit waar

| Pad | Inhoud |
| --- | --- |
| `site/index.html`, `style.css`, `app.js` | de pagina |
| `site/engine.js` | reisplanner, GPX, feestdagen en zonsondergang |
| `site/i18n.js` | alle teksten in drie talen |
| `site/data/timetable.json` | NMBS-dienstregeling voor een week-, zater- en zondag |
| `site/data/walks.json` | 126 wandelingen op 74 stationsparen |
| `site/maps/` | getekende kaarten |
| `scripts/` | maakt de gegevens opnieuw |

## Gegevens vernieuwen

De dienstregeling loopt tot 30 september 2027 en gebruikt drie gewone dagen in januari 2027. Voor een nieuwe periode: pas de datums bovenaan `scripts/1_timetable.py` aan, en `FIRST` en `LAST` in `site/app.js`. Draai in een lege werkmap:

```bash
python3 ../scripts/1_timetable.py gtfs/ stations.csv
python3 ../scripts/2_network.py
python3 ../scripts/7_sitedata.py
```

`7_sitedata.py` heeft ook `walks.json`, `boxes.json` en `places.json` uit stap 3 tot 6 nodig. Die stappen halen kaartgegevens op en stippelen de routes opnieuw uit. Ze vragen Python met pyarrow, shapely, scipy, numpy, pillow, tifffile en imagecodecs.

## Goed om te weten

- De routes zijn automatisch samengesteld uit kaartgegevens, met voorkeur voor paden en groen. Ze zijn niet ter plaatse nagewandeld.
- Het zijn geen GR-routes. Per wandeling staat er een link naar Grote Routepaden of Les Sentiers de Grande Randonnée.
- Werken en stakingen zitten niet in de treintijden.

## Bronnen

- Dienstregeling: NMBS-SNCB – Open Data (CC BY 4.0)
- Paden en landgebruik: OpenStreetMap contributors, via Overture Maps Foundation (ODbL). De routes in `site/data/walks.json` vallen daardoor ook onder de ODbL.
- Stations: iRail
- Hoogte: Copernicus DEM GLO-30
- Letters: Fredoka en Figtree (OFL)
