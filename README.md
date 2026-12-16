# Sodoku

A sudoku game with pencil marks, shareable links and optional real-time co-op.

Live at: https://pardo.github.io/sodoku/

## Features

- Endless puzzles generated in the browser, each with a unique solution, in four
  difficulties graded by the techniques needed to solve them:
  - **Easy**: singles only, 36+ clues
  - **Medium**: singles only, as few clues as possible
  - **Hard**: needs locked candidates or naked/hidden pairs
  - **Expert**: needs triples, X-wing, swordfish or XY-wing
- Pencil marks: tap the small slots around a cell to note candidates
- Conflicting numbers are highlighted; solving the board shows a victory message
- The whole game (numbers and marks) is kept in the URL, so you can share or bookmark a board
- Play together in real time: peer to peer, no account or server needed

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

## Playing together

**Play together** creates a room and adds `?room=CODE` to the address; share
that link and everyone who opens it joins the same board, seeing each other's
moves and cursors. Connections are peer to peer over WebRTC using
[Trystero](https://github.com/dmotz/trystero), which finds peers through public
Nostr relays, so there is no backend to run. It needs https (or localhost).
