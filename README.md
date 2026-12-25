# SoloSphere

A trip planner for people travelling alone. Pick a place, plan each day, track the budget and keep emergency numbers handy.

**Live site:** https://yashwanthgowdanm.github.io/solosphere-demo-webapp/

## What it does

- **Explore:** 28 destinations with filters and a map, plus search for any other place in the world
- **Place pages:** 7-day forecast, nearby sights and emergency numbers
- **Planner:** several trips, day-by-day plans, calendar export, printing, and sharing by link
- **Budget:** plan against actual spending, with currency conversion
- **Safety:** a pre-departure checklist per trip and emergency numbers by country
- Works on phones, installs as an app, and opens offline

## How it runs without a server

| Need | How |
|---|---|
| Saving trips | The visitor's own browser (`localStorage`) |
| Exchange rates | `.github/workflows/rates.yml` saves European Central Bank rates to `data/rates.json` every weekday |
| Sharing | The plan is packed into the link itself. The budget is left out |
| Weather and place search | [Open-Meteo](https://open-meteo.com/), no key |
| Sights | Wikipedia API, no key |
| Maps | OpenStreetMap tiles with a bundled copy of Leaflet |

Daily costs and notes in `js/data.js` are handwritten estimates.

## Run and test

```bash
python3 -m http.server 8000      # open http://localhost:8000
node --test tests/*.test.cjs     # also runs on every push
```

After changing files, bump `VERSION` in `sw.js`.
