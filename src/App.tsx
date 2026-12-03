import { useEffect, useMemo, useState } from 'react';
import dataJson from './data/misery.json';
import type { MiseryData, PainGame, Season, Team } from './types';

const D = dataJson as unknown as MiseryData;
const C = D.cowboys;

const ROUND_LABEL: Record<string, string> = {
  WC: 'Wild Card',
  DIV: 'Divisional',
  CON: 'NFC Championship',
  SB: 'Super Bowl',
  REG: 'Regular season',
};

function fmt(n: number) {
  return n.toLocaleString('en-US');
}

const VISIT_COUNTED_KEY = 'dcm-visit-counted-v1';
const VISIT_API = 'https://abacus.jasoncameron.dev';

async function readVisits(increment: boolean): Promise<number | null> {
  try {
    const path = increment ? 'hit' : 'get';
    const res = await fetch(`${VISIT_API}/${path}/dallas-cowboys-misery/site`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { value?: unknown };
    return typeof data.value === 'number' ? data.value : null;
  } catch {
    return null;
  }
}

function SiteVisits() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const counted = localStorage.getItem(VISIT_COUNTED_KEY) === '1';

    (async () => {
      let value = await readVisits(!counted);
      if (value === null && counted) value = await readVisits(true);
      if (!cancelled && value !== null) {
        setCount(value);
        if (!counted) localStorage.setItem(VISIT_COUNTED_KEY, '1');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (count === null) return null;
  return (
    <span className="footer-visits" title="Total visits to this site">
      Visits · {fmt(count)}
    </span>
  );
}

function SeasonBars({
  seasons,
  get,
  accent,
  max,
}: {
  seasons: Season[];
  get: (s: Season) => number;
  accent: string;
  max: number;
}) {
  return (
    <div className="season-bars" role="img" aria-label="By season">
      {seasons.map((s) => {
        const v = get(s);
        const h = max > 0 ? Math.max(2, (v / max) * 100) : 0;
        return (
          <div className="season-bar-slot" key={s.season} title={`${s.season}: ${v}`}>
            <div className="season-bar-value">{v > 0 ? v : ''}</div>
            <div className="season-bar-track">
              <div className="season-bar-fill" style={{ height: `${h}%`, background: accent }} />
            </div>
            <div className="season-bar-year">{s.season % 2 === 0 ? String(s.season).slice(2) : ''}</div>
          </div>
        );
      })}
    </div>
  );
}

function LeagueBars({ teams }: { teams: Team[] }) {
  return (
    <div className="league-bars">
      {teams.map((t) => (
        <div className={`league-row ${t.team === 'DAL' ? 'league-row-dal' : ''}`} key={t.team}>
          <span className="league-rank">{t.rank}</span>
          <span className="league-abbr">{t.team}</span>
          <span className="league-track">
            <span className="league-fill" style={{ width: `${t.misery}%` }} />
          </span>
          <span className="league-score">{t.misery.toFixed(1)}</span>
        </div>
      ))}
    </div>
  );
}

function SeasonGrid({ seasons }: { seasons: Season[] }) {
  return (
    <div className="season-grid">
      {seasons.map((s) => {
        const cls = s.superBowl
          ? 'sg-sb'
          : s.playoffAppearance
            ? 'sg-playoff'
            : s.wins > s.losses
              ? 'sg-winning'
              : 'sg-losing';
        return (
          <div
            className={`sg-cell ${cls}`}
            key={s.season}
            title={`${s.season}: ${s.wins}-${s.losses}${s.playoffAppearance ? ' · playoffs' : ''}`}
          >
            {String(s.season).slice(2)}
          </div>
        );
      })}
    </div>
  );
}

function PainRow({ g, i }: { g: PainGame; i: number }) {
  const home = g.isHome ? 'vs' : 'at';
  const w = Math.min(100, (g.pain / 18) * 100);
  return (
    <li className="pain-row">
      <span className={`pain-num ${i === 0 ? 'pain-num-top' : ''}`}>{i + 1}</span>
      <div className="pain-body">
        <div className="pain-line">
          <span className="pain-matchup">
            {home} {g.opponent}
          </span>
          <span className="pain-score">
            {g.teamScore}–{g.oppScore}
            {g.overtime ? ' OT' : ''}
          </span>
          <span className="pain-meta">
            {g.season} · {ROUND_LABEL[g.gameType] ?? g.gameType}
            {g.gameType === 'REG' ? ` wk ${g.week}` : ''}
          </span>
        </div>
        <div className="pain-tags">
          {g.tags.map((t) => (
            <span className={`tag tag-${t}`} key={t}>
              {t}
            </span>
          ))}
        </div>
      </div>
      <div className="pain-meter" title={`Pain score ${g.pain}`}>
        <span style={{ width: `${w}%` }} />
        <b>{g.pain.toFixed(1)}</b>
      </div>
    </li>
  );
}

const components: Array<{ key: keyof Team['components']; label: string }> = [
  { key: 'lossAsFavRate', label: 'Losing as the favourite' },
  { key: 'oneScoreLossRate', label: 'One-score heartbreak' },
  { key: 'decWinPct', label: 'December record' },
  { key: 'playoffWinPct', label: 'Playoff record' },
  { key: 'sbDrought', label: 'Title drought' },
  { key: 'brokenPromise', label: 'Underperformance vs. the line' },
  { key: 'rivalWinPct', label: 'Record vs. NFC East rivals' },
];

const maxLossAsFav = Math.max(...D.seasons.map((s) => s.lossAsFav));
const dalTeam = D.teams.find((t) => t.team === 'DAL')!;
const DEFAULT_WEIGHTS = components.map((c) => Math.round(D.meta.weights[c.key] * 100));

function WeightLab() {
  const [weights, setWeights] = useState<number[]>(DEFAULT_WEIGHTS);

  const ranked = useMemo(() => {
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    return D.teams
      .map((t) => ({
        team: t.team,
        score: components.reduce((sum, c, i) => sum + t.components[c.key] * (weights[i] / total), 0),
      }))
      .sort((a, b) => b.score - a.score);
  }, [weights]);

  const dalIndex = ranked.findIndex((t) => t.team === 'DAL');
  const dal = ranked[dalIndex];

  return (
    <div className="weight-lab">
      <div className="wl-head">
        <div>
          <span className="wl-kicker">Move the weights</span>
          <p className="wl-copy">
            The index is a choice, not a truth. Shift the emphasis and Dallas's rank moves live.
          </p>
        </div>
        <div className="wl-live">
          <span className="wl-rank">#{dalIndex + 1}</span>
          <span className="wl-of">Dallas of 32 · {dal.score.toFixed(1)}</span>
        </div>
      </div>

      <div className="wl-grid">
        {components.map((c, i) => (
          <label className="wl-row" key={c.key}>
            <span className="wl-label">{c.label}</span>
            <input
              className="wl-slider"
              type="range"
              min={0}
              max={50}
              step={1}
              value={weights[i]}
              onChange={(e) =>
                setWeights((prev) => prev.map((v, j) => (j === i ? Number(e.target.value) : v)))
              }
            />
            <b className="wl-val">{weights[i]}%</b>
            <em className="wl-pct" title="Dallas percentile, 100 = worst">
              {C.components[c.key].toFixed(0)}
            </em>
          </label>
        ))}
      </div>

      <div className="wl-board">
        {ranked.slice(0, 6).map((t, i) => (
          <div className={`wl-team ${t.team === 'DAL' ? 'wl-team-dal' : ''}`} key={t.team}>
            <span className="wl-pos">{i + 1}</span>
            <b>{t.team}</b>
            <span className="wl-bar">
              <span style={{ width: `${t.score}%` }} />
            </span>
            <em>{t.score.toFixed(1)}</em>
          </div>
        ))}
      </div>

      <button className="wl-reset" type="button" onClick={() => setWeights(DEFAULT_WEIGHTS)}>
        Reset to published weights
      </button>
    </div>
  );
}

export default function App() {
  return (
    <div className="page">
      <header className="topbar">
        <span className="brand">MISERY / INDEX</span>
        <span className="topbar-meta">Dallas Cowboys · 2000–2025</span>
      </header>

      <main>
        <section className="hero">
          <p className="kicker">A data autopsy of America's Team</p>
          <h1>
            26 seasons of Dallas Cowboys football,
            <br />
            measured in <em>pain</em>.
          </h1>
          <p className="hero-sub">
            {fmt(C.wins)} wins. {fmt(C.losses)} losses. Zero Super Bowls. But the numbers say something
            stranger than "they're bad": the Cowboys are a team that is rarely the worst and
            never quite good enough — and <strong>only two franchises have lost more games
            they were favoured to win</strong>. Add the December problem and the playoff
            wasteland, and you get a very specific kind of suffering.
          </p>
          <div className="scoreboard">
            <div className="score-main">
              <span className="score-label">Cowboys Misery Index</span>
              <span className="score-value">{C.misery.toFixed(1)}</span>
              <span className="score-unit">/ 100</span>
            </div>
            <div className="score-side">
              <span className="score-rank">#{C.miseryRank}</span>
              <span className="score-of">of 32 franchises</span>
            </div>
            <div className="score-side">
              <span className="score-rank">{C.painTotal.toFixed(0)}</span>
              <span className="score-of">total pain points</span>
            </div>
          </div>
          <p className="hero-note">
            Misery is not volume — it's timing. Scroll for the four things that actually hurt.
          </p>
        </section>

        <section className="section">
          <div className="section-head">
            <span className="section-num">01</span>
            <h2>The 91</h2>
          </div>
          <div className="big-stat">
            <span className="big-number">{C.lossAsFav}</span>
            <div className="big-copy">
              <p>
                Games the Cowboys <strong>lost while being the betting favourite</strong>, out of
                {' '}
                {C.favoredGames}. Only two franchises have lost more since 2000 — the Chargers by
                one, and their own hated rival, Philadelphia, by six.
              </p>
              <p className="muted">
                Being told you should win, then losing, is the purest form of fan suffering. It is not
                bad luck. It is expectation debt.
              </p>
            </div>
          </div>
          <SeasonBars
            seasons={D.seasons}
            get={(s) => s.lossAsFav}
            accent="var(--pain)"
            max={maxLossAsFav}
          />
          <p className="chart-caption">Losses as a favourite, by season (hover for totals).</p>
        </section>

        <section className="section">
          <div className="section-head">
            <span className="section-num">02</span>
            <h2>The gut-punch ledger</h2>
          </div>
          <p className="section-lede">
            Every loss scored for pain: playoffs, rivalry, being favoured, one-score finishes, December,
            Thanksgiving and overtime all add weight. These are the twelve that hurt the most.
          </p>
          <ol className="pain-list">
            {D.topPain.map((g, i) => (
              <PainRow g={g} i={i} key={`${g.season}-${g.week}-${g.opponent}`} />
            ))}
          </ol>
          <p className="chart-caption">
            #1 — the 2007 divisional round: a 13–3, top-seeded Cowboys team lost at home to a Giants
            side that went on to win the Super Bowl. It set the template.
          </p>
        </section>

        <section className="section split">
          <div>
            <div className="section-head">
              <span className="section-num">03</span>
              <h2>December is a Dallas problem</h2>
            </div>
            <div className="stat-pair">
              <div>
                <span className="mini-number">
                  {C.decemberW}–{C.decemberL}
                </span>
                <span className="mini-label">record in December & January</span>
              </div>
              <div>
                <span className="mini-number">
                  {C.thanksgivingW}–{C.thanksgivingL}
                </span>
                <span className="mini-label">Thanksgiving record — always on stage</span>
              </div>
            </div>
            <p className="muted">
              When the games matter most and the whole country is watching, Dallas has been a
              .488 team in the clutch months. The spotlight never blinks; the record does not rise.
            </p>
          </div>
          <div>
            <div className="section-head">
              <span className="section-num">04</span>
              <h2>The playoff wasteland</h2>
            </div>
            <div className="stat-pair">
              <div>
                <span className="mini-number">
                  {C.playoffWins}–{C.playoffLosses}
                </span>
                <span className="mini-label">postseason record</span>
              </div>
              <div>
                <span className="mini-number">0</span>
                <span className="mini-label">Super Bowls since 1995</span>
              </div>
            </div>
            <SeasonGrid seasons={D.seasons} />
            <p className="chart-caption">
              Each square is a season. Blue = playoffs, gold = Super Bowl, grey = missed.
            </p>
          </div>
        </section>

        <section className="section">
          <div className="section-head">
            <span className="section-num">05</span>
            <h2>Where the misery really lives</h2>
          </div>
          <p className="section-lede">
            The same formula, applied to all 32 franchises from 2000–2025. Dallas lands at
            {' '}
            <strong>#{C.miseryRank}</strong> — proof that the Cowboys are not the unluckiest team in
            football. They are the most <em>watched</em> one.
          </p>
          <LeagueBars teams={D.teams} />
        </section>

        <section className="section">
          <div className="section-head">
            <span className="section-num">06</span>
            <h2>The formula, in the open</h2>
          </div>
          <div className="method">
            <p>
              The Misery Index is a weighted average of seven percentile-ranked factors. All inputs come
              from {fmt(D.meta.gamesAnalyzed)} real NFL games in the
              {' '}
              <a href={D.meta.sourceUrl} target="_blank" rel="noreferrer">
                nflverse
              </a>{' '}
              dataset. Nothing is hand-entered, and the whole build is one script:
            </p>
            <WeightLab />
            <p className="muted">
              The number next to each factor is Dallas's percentile (100 = worst in the league). The
              composite is a choice, not a truth: change the weights and the ranking moves. What does
              not move are the raw facts — 91, 4–10, and zero rings.
            </p>
          </div>
        </section>

        <section className="closer">
          <p>
            The Cowboys are not the most miserable team in the NFL. They are the most
            <em> narratively</em> miserable: good enough to sell hope every August, flawed enough to
            break it every January, and famous enough that the whole country watches the break.
          </p>
          <p className="sign">
            Built from {fmt(D.meta.gamesAnalyzed)} games · {D.meta.seasons} ·{' '}
            <a href={D.meta.sourceUrl} target="_blank" rel="noreferrer">
              nflverse
            </a>
          </p>
        </section>
      </main>

      <footer className="footer">
        <span>Misery Index · Dallas Cowboys 2000–2025</span>
        <span>
          Dallas rank #{dalTeam.rank} · {dalTeam.misery.toFixed(1)}
        </span>
        <SiteVisits />
      </footer>
    </div>
  );
}
