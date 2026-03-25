# Gold Price Tracker

Single-page Angular app that visualizes historical gold prices over time.

- Data source: National Bank of Poland public API (`https://api.nbp.pl/api/cenyzlota`)
- Default range: last 1 year
- Reactive date range inputs that update the graph automatically
- Light/dark theme based on browser/system preference

## Run locally

```bash
npm start
```

Open `http://localhost:4200/`.

## Production build

```bash
npm run build
```

Output is generated in `dist/gold-price-tracker`.

## GitHub Pages build

This project includes a script for GitHub Pages with base href set for repo name `gold-price-tracker`:

```bash
npm run build:gh-pages
```

If your repository name is different, update the script in `package.json`:

```json
"build:gh-pages": "ng build --base-href /<YOUR_REPO_NAME>/"
```
