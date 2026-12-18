# Sodoku

A sudoku game with pencil marks, shareable links and optional real-time co-op.

Live at: https://pardo.github.io/sodoku/

## Features

- 20 variants:
  - **Classic**
  - **Sizes:** Mini 4×4 and 6×6, Giant 16×16, Samurai
  - **Extra regions:** Diagonal, Windoku, Jigsaw
  - **Chess:** Anti-Knight, Anti-King
  - **Neighbours:** Non-consecutive, Even–Odd
  - **Clues:** Killer, Thermo, Arrow, Sandwich, Kropki, XV, Greater-than, Little Killer

  Each shows its rule under the board. See [docs/variants.md](docs/variants.md).
- Endless puzzles generated in the browser, each with a unique solution, in four
  difficulties graded by the techniques needed to solve them:
  - **Easy**: singles and the direct use of each clue, with extra givens
  - **Medium**: the same, with as few givens and clues as possible
  - **Hard**: needs locked candidates, naked/hidden pairs, or killer innies and outies
  - **Expert**: needs triples, X-wing, swordfish or XY-wing
- Touch-friendly input: tap a cell, then a big number pad; the cell's row, column,
  box and matching digits are highlighted, and each digit shows how many are left
- Notes (pencil marks) mode, with notes cleared automatically when you place a
  number that rules them out; undo and erase
- Keyboard: arrows to move, 1-9 (and A-G on 16×16) to enter (Shift+digit for a
  note), Backspace to erase, N to toggle notes, Ctrl/Cmd+Z to undo
- Conflicting numbers and broken clues are highlighted; solving the board sets off
  a victory animation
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
npm test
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
