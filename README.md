# Sodoku

A sudoku game with pencil marks, shareable links and optional real-time co-op.

Live at: https://pardo.github.io/sodoku/

## Features

- Endless puzzles generated in the browser, each with a unique solution
- Pencil marks: tap the small slots around a cell to note candidates
- Conflicting numbers are highlighted; solving the board shows a victory message
- The whole game (numbers and marks) is kept in the URL, so you can share or bookmark a board
- Optional real-time co-op over Firebase Realtime Database (see below)

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run lint
npm run build
```

## Deployment

Pushing to `master` triggers `.github/workflows/deploy.yml`, which builds the
app and deploys it to GitHub Pages.

## Multiplayer (optional)

The **Connect** button shows only when the build has a Firebase Realtime
Database configured. Set these as repository variables (Settings → Secrets and
variables → Actions → Variables), or in a `.env.local` file for local
development:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_DATABASE_URL=https://<project>.firebaseio.com
```

The database needs read/write access to `matchs/*` and `positions/*`.
