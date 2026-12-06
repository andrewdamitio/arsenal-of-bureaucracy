# Test tools

Scripts that drive the game in a real browser. They need Node, Google Chrome and `playwright-core`:

    cd tools
    npm install --no-save playwright-core

Set `CHROME` to the browser's path if it is not in the default Windows location.

| Script | What it does |
|---|---|
| `node smoke.js` | Opens every view, item page and dialog in each scenario, plays a year, and fails on any page error. It also checks that the starting levels stored for the new-game screen (`SC_START`) still match the model. Run it after every change. |
| `node bots.js <none\|builder\|reformer> <seed> [scenario] [years]` | The standing test. An automated player runs the game on a seeded random stream and reports the share of the requirement met at the deadline and at the end, plants finished, build times and targets met. `none` takes no action, `builder` plays competently under today's rules: it picks plants by their net effect on every line, skips any that would push a line below 75% of January 2027, and resets which lines get scarce parts first each quarter. `reformer` also passes the reform agenda. The final mark lists the lines below 75% (`guard`), the priority order and how often it changed. Results land in `out/`. Optional settings: `AOB_START` (code run once at the start, e.g. to pass a reform), `AOB_DUMP` (an expression saved in the result at the end), `AOB_QUIET` (don't print the dump) and `AOB_TAG` (added to the file name, so runs in parallel don't overwrite each other). |
| `node reforms.js delays [scenario]` / `node reforms.js bots [seeds] [parallel] [ids]` | What each reform is worth. `delays`, with no randomness: an average plant’s planned weeks and expected weeks lost to problems, by class of problem, with each reform passed alone and all together. `bots`: the builder plays every scenario to 2035 with each reform passed free in January 2027 (an upper bound) and without it, on the same seeds, and reports the paired difference in target progress, the campaign test, the production share and plants finished, with its error (`*` beyond twice the error). Games are kept in `out/reforms/`; delete it after changing the model. It reports what the model says; reform sizes follow their sources, not these results. |
| `node regress.js <html or -> [seed] [weeks] [scenario] [v] [tag]` | Plays a fixed script on a seeded random stream and prints a digest of the end state. Two builds with the same digest behave identically. |
| `node cmp.js <tagA> <tagB> [tolerance]` | Compares two `regress.js` outputs number by number. |
| `node visual.js [--update] [--only a,b]` | The visual check. Screenshots 50 key screens (desktop and phone) in a fixed test game, including every scenario, not only the Taiwan Window: each one’s brief, Command, Stocks & Needs, and its January 2030 and 2035 judgments, with animations off and background work finished first, and compares them pixel by pixel with the last approved set. It lists each screen that changed, how much and where, and writes a diff image (changes in red) to `out/visual/diff/`. A change is not necessarily a bug: look at the diff, and approve intended changes with `--update`, on a full run: some screens remember the side-panel tab of the screen before, so `--only` can approve a different panel. Unchanged screens match exactly. Run it after any styling change. |

The model is tuned toward sources, not toward a win rate. `bots.js` checks that doing nothing never comes out ahead of a competent player, and `reforms.js` measures what each reform is worth; if no strategy meets a real public target, that is reported as a finding, not fixed.
