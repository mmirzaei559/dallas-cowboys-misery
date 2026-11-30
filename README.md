# The Dallas Cowboys Misery Index

A data-driven autopsy of Dallas Cowboys suffering since 2000: the losses they were
supposed to win, the December problem, the playoff wasteland, and a ranked ledger of
the twelve most painful games — all computed from real NFL data, not vibes.

Built for the poidh bounty **“Quantify the misery of being a Dallas Cowboys fan.”**

**Live app:** https://mmirzaei559.github.io/dallas-cowboys-misery/

## What it measures

The Misery Index is a weighted average of seven percentile-ranked factors, computed for
every NFL franchise from 2000–2025:

| Factor | Weight |
| --- | --- |
| Under-performance vs. the betting line | 24% |
| One-score losses | 16% |
| Losses as a betting favourite (rate) | 16% |
| December / January record | 14% |
| Record vs. NFC East rivals | 12% |
| Playoff record | 10% |
| Super Bowl drought | 8% |

Dallas finishes **#14 of 32** — good enough to sell hope every August, flawed enough to
break it every January. The raw facts are not a choice: **91 losses as a favourite**
(only two franchises have lost more), a **4–10** playoff record, and **0** Super Bowls
since 1995.

The **Gut-Punch Ledger** scores every loss for pain (playoffs, rivalry, being favoured,
one-score finishes, December, Thanksgiving, overtime). The 2007 divisional loss to the
Giants tops the list.

## Data

All inputs come from the [nflverse](https://github.com/nflverse/nfldata) `games.csv`
dataset (`data/games.csv`): 7,017 real games from 2000–2025. No hand-entered numbers.

`spread_line` is used to reconstruct who was favoured and to compute expected wins;
its sign convention (positive = home team favoured) was verified against the data.

## Reproduce

```bash
npm install
npm run data    # rebuilds src/data/misery.json from data/games.csv
npm run dev
npm run build
```

`scripts/build-data.mjs` is the entire pipeline: it parses the CSV, computes every
metric, builds the percentile composite, and writes the JSON the app imports. Change
the weights in that script and the ranking moves — that is the point.

## License

MIT. See [LICENSE](./LICENSE).
