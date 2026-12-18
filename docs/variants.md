# Variants and difficulty

How the 20 variants work, how puzzles are graded, and the research behind it.
The code lives in `src/engine/`.

## The variants

| Group | Variant | Rule on top of classic | Drawn as |
|---|---|---|---|
| Classic | Classic | rows, columns and 3×3 boxes hold 1–9 | – |
| Sizes | Mini 4×4, Mini 6×6 | the same on 2×2 / 2×3 boxes | – |
| Sizes | Giant 16×16 | 4×4 boxes, digits 1–9 and A–G | – |
| Sizes | Samurai | five 9×9 grids sharing corner boxes | holes between grids |
| Extra regions | Diagonal (X) | both long diagonals hold 1–9 | two lines |
| Extra regions | Windoku | four extra boxes hold 1–9 | shaded boxes |
| Extra regions | Jigsaw | irregular regions instead of boxes | thick outlines |
| Chess | Anti-Knight | a knight's move apart: never the same digit | – |
| Chess | Anti-King | diagonal neighbours: never the same digit | – |
| Neighbours | Non-consecutive | side-by-side cells: never consecutive | – |
| Neighbours | Even–Odd | marked cells are even (square) or odd (circle) | marks in cells |
| Clues | Killer | cages add up to their total, no repeats | dashed cages, totals |
| Clues | Thermo | digits rise from the bulb | thermometers |
| Clues | Arrow | an arrow's digits add up to its circle | circles and arrows |
| Clues | Sandwich | the digits between the 1 and the 9 of a line add up to the clue | numbers above and left |
| Clues | Kropki | white dot: consecutive; black dot: one is double the other | dots on edges |
| Clues | XV | X: the pair adds up to 10; V: to 5 | letters on edges |
| Clues | Greater-than | the sign points to the smaller digit | chevrons on edges |
| Clues | Little Killer | the diagonal an arrow points along adds up to the clue (repeats allowed) | numbers round the grid |

## One model for all of them

Every variant compiles (`rules.ts`) to the same few kinds of constraint, so one
solver, one generator and one error checker serve them all:

- **Units**: groups that hold every digit once. These are rows, columns and
  boxes, plus diagonals, Windoku boxes, jigsaw pieces and each Samurai grid.
- **Peers**: cells that can never share a digit. These are the units, plus
  knight and king moves, killer cages and thermometers.
- **Pairs**: a relation between two cells, stored as a lookup of allowed
  digits. This covers Kropki dots, X and V, greater-than signs and the
  non-consecutive rule.
- **Sums**: `Σ wᵢ·xᵢ = target`. Killer cages, Little Killer diagonals and
  arrows all use it; an arrow is `shaft − circle = 0`.
- **Thermometers**, **sandwiches**, and a starting candidate mask for parity
  marks.

`shape.ts` lays cells out row by row on a canvas, which lets a Samurai have
holes. Jigsaw regions come from shuffling cells between neighbouring boxes;
each swap is kept only while both regions stay connected.

## Grading: research

There is no standard scale. The two most cited graders both rank techniques
and look at what a puzzle needs:

- **HoDoKu** gives every technique a level (Easy, Medium, Hard, Unfair,
  Extreme) and a score. A puzzle is at least the level of its hardest step,
  and is moved higher when its total score is high. Its default *Medium* is
  "singles, locked candidates, pairs and triples" and it rates AIC chains as
  *Unfair*. [HoDoKu: creating sudokus][hodoku]
- **SudokuWiki** adds up a score for every step (weighted by how many
  candidates are left), then maps it onto grades through a log scale. The
  scale differs per variant: Sudoku X, Jigsaw, Killer and 6×6 each have their
  own thresholds. It notes that "the hardest strategy will be in the same group
  as the grade, but not always". Among its per-step scores:
  - singles: 1–2
  - pointing pairs and line/box reduction: 20
  - X-wing: 30
  - Y-wing and swordfish: 50
  - killer *innies/outies*: 5
  - killer *easy combinations*: 5
  - cage splitting: 40
  - cage/unit overlap: 60

  [SudokuWiki: grading puzzles][sudokuwiki]
- **Sudoku Explainer** rates a puzzle by its hardest step on a 1.0–11+ scale.
  Below 2.3 a puzzle needs no candidates at all.
  [Sukaku Explainer FAQ][se]
- For killers, the classic guides teach techniques in this order:
  1. cage combinations, including minimum and maximum cages
  2. the "45 rule" (innies and outies)
  3. working with pairs
  4. cage splitting

  The guides give no formal grade. [SudoCue killer guide][sudocue],
  [SudokuWiki: innies and outies][innies]
- Research comparing ratings against real solving times finds that the
  techniques a puzzle needs predict its difficulty better than its number of
  clues. [Pelánek, *Difficulty rating of Sudoku puzzles*][pelanek]

## Grading: what this game does

The solver (`solver.ts`) works like a person. It repeats the easiest step that
makes progress, and the grade is the hardest level it needed, as in
HoDoKu's rule. Every step is sound, so a puzzle it finishes has exactly one
solution.

| Level | Grade | Classic techniques | Variant techniques |
|---|---|---|---|
| 1 | Easy / Medium | naked and hidden singles | cage combinations (≤ 3 cells), thermometer bounds, dots / X / V / signs, non-consecutive, short arrows and diagonals (≤ 2 or 3 cells), where a sandwich's 1 and 9 can go, parity |
| 2 | Hard | locked candidates across *any* two overlapping units (pointing, claiming, and their jigsaw and diagonal forms), naked and hidden pairs | killer innies and outies (the 45 rule over rows, columns, boxes and bands of 2–3 lines), cages of 4–5 cells, long arrows and diagonals |
| 3 | Expert | naked and hidden triples, X-wing, swordfish, XY-wing | – |
| 4 | Diabolical | needs trial and error (only reached by shared puzzles) | – |

Easy and Medium are both level 1. Easy keeps more givens: 36 of 81 on plain
grids, or half its clues and 12 % of its cells as givens on clue variants.

A clue's own logic counts as level 1, so the variant's rule is the first thing
a player uses. Combining clues with each other, as with innies, outies or long
sums, is harder. This follows SudokuWiki's scores, where easy combinations and
innies are cheap while cage splitting and overlap are not.

The "sum" step finds, for each cell, the digits that appear in *some* way of
meeting the total; cells that see each other must differ. It searches with
bounds and a budget, and a search that runs over budget removes nothing, so it
stays sound. Sandwiches try every place the 1 and the 9 could go.

Small grids can't reach the top levels, so the menu only offers what each can
reach:

| Variant | Hardest level offered |
|---|---|
| Mini 4×4 | Medium |
| Mini 6×6, Giant, Samurai | Hard |
| all others | Expert |

## Generation

For each new puzzle, `generate.ts`:

1. **Builds a random solution** that keeps the variant's rules. It uses a
   randomised search with constraint propagation; a jigsaw layout with no
   solution is dropped after a small budget. Non-consecutive solutions take
   seconds to find, so the game ships 48 found ahead of time (`seeds.ts`), each
   rotated, mirrored and with its digits maybe reversed: 768 starting grids.
2. **Reads every clue off the solution**:
   - killer: cages grown at random, 2–5 cells by difficulty, no repeated
     digit
   - thermometers: rising paths
   - arrows: paths that add up to their circle
   - Kropki dots, X and V, and greater-than signs on every qualifying edge
   - all 18 sandwiches, and every diagonal for Little Killer
   - a parity mark on every cell
3. **Carves**: it removes givens in mirrored pairs, then clues, one at a time.
   A removal is kept only if the solver can still finish with the target
   level's techniques. Killer keeps every cage.
4. **Keeps the puzzle** if it needs exactly the target level; otherwise it
   retries within a time budget and keeps the hardest it found.

Measured in Node on this machine, puzzles take 5–400 ms. The slow ones are:

- Sandwich at Expert: up to about 4 s, and it often settles at Hard.
- Giant, Samurai and Non-consecutive at their hardest: about 1 s.

## Errors and sharing

`violations()` checks the board against the same compiled rules and flags:

- repeats among peers
- broken pairs, thermometers and parity marks
- any sum that can no longer be met, given the digits filled in so far
- finished sandwich lines with the wrong total

A link (`format.ts`) has the form `variant~grade~clues~cells`. Cells are written
as two base-36 characters, so links stay a few hundred characters long. Old
classic links, which were numbered column by column, still load.

## Tests

`npm test` runs these suites with Vitest:

- **shape**: units, Samurai overlaps, and that jigsaw regions are connected
- **rules**: every kind of violation, and killer innies and outies
- **solver**:
  - grading known puzzles: a singles-only puzzle is level 1, Arto Inkala's
    2012 puzzle is level 4
  - cage combinations, repeats between cells that don't see each other,
    thermometers and sandwiches
- **generate**: for every variant,
  - the solution keeps the rules
  - the givens agree with it
  - it has exactly one solution
  - the solver finishes it at its grade

  Plus checks that each classic difficulty needs exactly its level.
- **format**: every variant survives a round trip, A–G digits work, old links
  load in the right orientation, and bad links are rejected

[hodoku]: https://hodoku.sourceforge.net/en/docs_cre.php
[sudokuwiki]: https://www.sudokuwiki.org/Grading_Puzzles
[se]: https://github-wiki-see.page/m/SudokuMonster/SukakuExplainer/wiki/SE121---FAQ
[sudocue]: https://sudocue.net/killerguide.php
[innies]: https://www.sudokuwiki.org/Innies_and_Outies
[pelanek]: https://www.fi.muni.cz/~xpelanek/publications/flairs-sudoku.pdf
