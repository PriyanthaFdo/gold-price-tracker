# Gold Price Tracker

Single-page Angular app that visualizes historical gold prices over time.

- Data source: [Metals.dev](https://metals.dev/) (`/v1/timeseries`; API key required)
- Default range: last 30 days
- Reactive date range inputs that update the graph automatically
- Light/dark theme toggle with persistence (`class="dark"` on `<html>`, Tailwind `dark:` variants)
- Styling: [Tailwind CSS](https://tailwindcss.com/) v3 (`tailwind.config.js`, `postcss.config.js`, directives in `src/styles.scss`)

## API key (never commit secrets)

1. Run `npm start` or `npm run build` once — this copies `src/environments/environment.secrets.example.ts` to `environment.secrets.ts` if it does not exist (the `.ts` file is gitignored).
2. Put your [Metals.dev](https://metals.dev/) key in `src/environments/environment.secrets.ts` as `metalsApiKey`.
3. If Metals.dev `/timeseries` fails for a chunk, the app falls back to NBP gold price data (`api.nbp.pl`) and converts using Metals.dev `/latest` FX rates.
4. Do not commit `environment.secrets.ts`. If a key was ever committed or pushed, **revoke it** and create a new key; rewriting git history does not guarantee the old key is gone from forks or backups.

For CI (e.g. GitHub Actions), inject the key via a **secret** variable and write `environment.secrets.ts` in a workflow step before `npm run build`, or use your platform’s recommended pattern for build-time env vars.

## Source layout (Angular)

This repo follows a small **layered + feature** layout common in Angular apps:

| Area | Role |
| --- | --- |
| `app/core` | App-wide singletons (e.g. `ThemeService`). |
| `app/shared` | Cross-cutting utilities with **no feature imports** (e.g. date range helpers). |
| `app/features/<name>` | Vertical slice: **models**, **data** (repository / HTTP + DTOs), **state** (store / facade, signals & form wiring), **ui** (routed or embedded components). |

The gold feature maps roughly to **Repository → Store (view-model) → View (component template)**.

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
