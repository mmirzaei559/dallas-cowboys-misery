import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CSV = path.join(ROOT, 'data', 'games.csv');
const OUT = path.join(ROOT, 'src', 'data', 'misery.json');

const START = 2000;
const END = 2025;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c === '\r') {
      continue;
    } else {
      field += c;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const raw = fs.readFileSync(CSV, 'utf8');
const rows = parseCsv(raw);
const header = rows.shift();
const idx = Object.fromEntries(header.map((h, i) => [h, i]));
const col = (r, name) => r[idx[name]];
const num = (v) => (v === '' || v == null ? NaN : Number(v));

const TEAM_NAMES = {
  ARI: 'Arizona Cardinals', ATL: 'Atlanta Falcons', BAL: 'Baltimore Ravens',
  BUF: 'Buffalo Bills', CAR: 'Carolina Panthers', CHI: 'Chicago Bears',
  CIN: 'Cincinnati Bengals', CLE: 'Cleveland Browns', DAL: 'Dallas Cowboys',
  DEN: 'Denver Broncos', DET: 'Detroit Lions', GB: 'Green Bay Packers',
  HOU: 'Houston Texans', IND: 'Indianapolis Colts', JAX: 'Jacksonville Jaguars',
  KC: 'Kansas City Chiefs', LA: 'Los Angeles Rams', LAC: 'Los Angeles Chargers',
  LV: 'Las Vegas Raiders', MIA: 'Miami Dolphins', MIN: 'Minnesota Vikings',
  NE: 'New England Patriots', NO: 'New Orleans Saints', NYG: 'New York Giants',
  NYJ: 'New York Jets', PHI: 'Philadelphia Eagles', PIT: 'Pittsburgh Steelers',
  SEA: 'Seattle Seahawks', SF: 'San Francisco 49ers', TB: 'Tampa Bay Buccaneers',
  TEN: 'Tennessee Titans', WAS: 'Washington Commanders',
};

const ALIAS = { STL: 'LA', SD: 'LAC', OAK: 'LV', LAR: 'LA', WSH: 'WAS', JAC: 'JAX' };
const canon = (t) => ALIAS[t] || t;

const RIVALS = new Set(['PHI', 'WAS', 'NYG']);
const PLAYOFF_TYPES = new Set(['WC', 'DIV', 'CON', 'SB']);

function isThanksgiving(gameday) {
  if (!gameday) return false;
  const [y, m, d] = gameday.split('-').map(Number);
  if (m !== 11) return false;
  const first = new Date(Date.UTC(y, 10, 1));
  const offset = (4 - first.getUTCDay() + 7) % 7;
  const fourth = 1 + offset + 21;
  return d === fourth;
}

function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? 1 - p : p;
}

function emptyTeam() {
  return {
    team: '', name: '', games: 0, wins: 0, losses: 0, ties: 0,
    pf: 0, pa: 0, oneScoreLosses: 0, lossAsFav: 0, lossAsBigFav: 0,
    favoredGames: 0, expectedWins: 0, thanksgivingW: 0, thanksgivingL: 0,
    decemberW: 0, decemberL: 0, divisionW: 0, divisionL: 0,
    rivalW: 0, rivalL: 0, playoffGames: 0, playoffWins: 0,
    playoffLosses: 0, superBowls: 0, lastSuperBowl: null,
    lastPlayoff: null, seasons: 0,
  };
}

const teams = new Map();
const cowboysSeasons = new Map();
const gamesOut = [];

for (const r of rows) {
  const season = num(col(r, 'season'));
  if (!Number.isFinite(season) || season < START || season > END) continue;
  const gameType = col(r, 'game_type');
  const week = num(col(r, 'week'));
  const gameday = col(r, 'gameday');
  const weekday = col(r, 'weekday');
  const home = canon(col(r, 'home_team'));
  const away = canon(col(r, 'away_team'));
  const hs = num(col(r, 'home_score'));
  const as = num(col(r, 'away_score'));
  if (!Number.isFinite(hs) || !Number.isFinite(as)) continue;
  const spread = num(col(r, 'spread_line'));
  const divGame = num(col(r, 'div_game')) === 1;
  const overtime = num(col(r, 'overtime')) === 1;
  const month = gameday ? Number(gameday.slice(5, 7)) : null;
  const day = gameday ? Number(gameday.slice(8, 10)) : null;

  const sides = [
    { team: home, opp: away, score: hs, oppScore: as, isHome: true, margin: hs - as },
    { team: away, opp: home, score: as, oppScore: hs, isHome: false, margin: as - hs },
  ];

  for (const s of sides) {
    if (!teams.has(s.team)) teams.set(s.team, { ...emptyTeam(), team: s.team });
    const t = teams.get(s.team);
    t.games++;
    t.pf += s.score;
    t.pa += s.oppScore;
    const win = s.margin > 0;
    const loss = s.margin < 0;
    const tie = s.margin === 0;
    if (win) t.wins++;
    else if (loss) t.losses++;
    else if (tie) t.ties++;

    if (loss && Math.abs(s.margin) <= 8) t.oneScoreLosses++;

    let favored = false;
    let teamSpread = NaN;
    if (Number.isFinite(spread)) {
      if (s.isHome) {
        teamSpread = spread;
        favored = spread > 0;
      } else {
        teamSpread = -spread;
        favored = spread < 0;
      }
      if (favored) {
        t.favoredGames++;
        if (loss) t.lossAsFav++;
        if (loss && Math.abs(spread) >= 6.5) t.lossAsBigFav++;
      }
      t.expectedWins += normCdf(teamSpread / 13.86);
    }

    const thanksgiving = isThanksgiving(gameday);
    if (thanksgiving) {
      if (win) t.thanksgivingW++;
      else if (loss) t.thanksgivingL++;
    }
    if (gameType === 'REG' && (month === 12 || month === 1)) {
      if (win) t.decemberW++;
      else if (loss) t.decemberL++;
    }
    if (gameType === 'REG' && divGame) {
      if (win) t.divisionW++;
      else if (loss) t.divisionL++;
    }
    if (gameType === 'REG' && RIVALS.has(s.opp)) {
      if (win) t.rivalW++;
      else if (loss) t.rivalL++;
    }
    if (PLAYOFF_TYPES.has(gameType)) {
      t.playoffGames++;
      if (win) t.playoffWins++;
      else if (loss) t.playoffLosses++;
    }
    if (gameType === 'SB') {
      t.lastSuperBowl = season;
      if (win) t.superBowls++;
    }
    if (PLAYOFF_TYPES.has(gameType)) t.lastPlayoff = season;

    if (s.team === 'DAL') {
      if (!cowboysSeasons.has(season)) {
        cowboysSeasons.set(season, {
          season, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0,
          oneScoreLosses: 0, lossAsFav: 0, favoredGames: 0, expectedWins: 0,
          thanksgivingW: 0, thanksgivingL: 0, decemberW: 0, decemberL: 0,
          divisionW: 0, divisionL: 0, rivalW: 0, rivalL: 0,
          playoffWins: 0, playoffLosses: 0, playoffAppearance: false,
          superBowl: false,
        });
      }
      const cs = cowboysSeasons.get(season);
      cs.pf += s.score;
      cs.pa += s.oppScore;
      if (win) cs.wins++;
      else if (loss) cs.losses++;
      else cs.ties++;
      if (loss && Math.abs(s.margin) <= 8) cs.oneScoreLosses++;
      if (favored) {
        cs.favoredGames++;
        if (loss) cs.lossAsFav++;
      }
      if (Number.isFinite(teamSpread)) cs.expectedWins += normCdf(teamSpread / 13.86);
      if (thanksgiving) { if (win) cs.thanksgivingW++; else if (loss) cs.thanksgivingL++; }
      if (gameType === 'REG' && (month === 12 || month === 1)) { if (win) cs.decemberW++; else if (loss) cs.decemberL++; }
      if (gameType === 'REG' && divGame) { if (win) cs.divisionW++; else if (loss) cs.divisionL++; }
      if (gameType === 'REG' && RIVALS.has(s.opp)) { if (win) cs.rivalW++; else if (loss) cs.rivalL++; }
      if (PLAYOFF_TYPES.has(gameType)) {
        cs.playoffAppearance = true;
        if (win) cs.playoffWins++;
        else if (loss) cs.playoffLosses++;
        if (gameType === 'SB') cs.superBowl = true;
      }

      gamesOut.push({
        season, week, gameType, gameday,
        opponent: s.opp, isHome: s.isHome,
        teamScore: s.score, oppScore: s.oppScore, margin: s.margin,
        spread: Number.isFinite(spread) ? (s.isHome ? spread : -spread) : null,
        favored, result: win ? 'W' : loss ? 'L' : 'T',
        overtime, divGame,
        month, thanksgiving,
      });
    }
  }
}

const RIVAL_WEIGHT = { PHI: 5, WAS: 3, NYG: 3 };

for (const g of gamesOut) {
  if (g.result !== 'L') {
    g.pain = 0;
    g.tags = [];
    continue;
  }
  let pain = 1;
  const tags = [];
  if (g.gameType !== 'REG') { pain += 8; tags.push('playoff'); }
  if (g.favored) { pain += 1 + Math.max(0, g.spread || 0) / 4; tags.push('favorite'); }
  if (Math.abs(g.margin) <= 8) { pain += 3; tags.push('one-score'); }
  if (RIVAL_WEIGHT[g.opponent]) { pain += RIVAL_WEIGHT[g.opponent]; tags.push('rival'); }
  if (g.gameType === 'REG' && (g.month === 12 || g.month === 1)) { pain += 2; tags.push('december'); }
  if (Math.abs(g.margin) >= 17) { pain += 2; tags.push('blowout'); }
  if (g.thanksgiving) { pain += 4; tags.push('thanksgiving'); }
  if (g.overtime) { pain += 3; tags.push('overtime'); }
  g.pain = +pain.toFixed(2);
  g.tags = tags;
}

for (const cs of cowboysSeasons.values()) {
  cs.pain = +gamesOut
    .filter((g) => g.season === cs.season)
    .reduce((sum, g) => sum + (g.pain || 0), 0)
    .toFixed(2);
}

const topPain = gamesOut
  .filter((g) => g.result === 'L')
  .sort((a, b) => b.pain - a.pain || Math.abs(a.margin) - Math.abs(b.margin) || b.season - a.season)
  .slice(0, 12)
  .map((g) => ({
    season: g.season, week: g.week, gameType: g.gameType, gameday: g.gameday,
    opponent: g.opponent, isHome: g.isHome, teamScore: g.teamScore, oppScore: g.oppScore,
    margin: g.margin, spread: g.spread, favored: g.favored, overtime: g.overtime,
    pain: g.pain, tags: g.tags,
  }));

for (const t of teams.values()) {
  t.name = TEAM_NAMES[t.team] || t.team;
  t.winPct = t.wins + t.losses > 0 ? t.wins / (t.wins + t.losses) : 0;
  t.pointDiff = t.pf - t.pa;
  t.oneScoreLossRate = t.games ? t.oneScoreLosses / t.games : 0;
  t.lossAsFavRate = t.favoredGames ? t.lossAsFav / t.favoredGames : 0;
  t.decWinPct = t.decemberW + t.decemberL > 0 ? t.decemberW / (t.decemberW + t.decemberL) : 0;
  t.rivalWinPct = t.rivalW + t.rivalL > 0 ? t.rivalW / (t.rivalW + t.rivalL) : 0;
  t.playoffWinPct = t.playoffGames ? t.playoffWins / t.playoffGames : 0;
  t.brokenPromise = t.expectedWins - (t.wins + 0.5 * t.ties);
  t.sbDrought = END - (t.lastSuperBowl || 1995);
}

const teamArr = [...teams.values()];

function percentile(values, higherIsWorse) {
  const sorted = [...values].sort((a, b) => a - b);
  return (v) => {
    const lo = sorted.findIndex((x) => x >= v);
    const hi = sorted.length - 1 - [...sorted].reverse().findIndex((x) => x <= v);
    const r = (lo + hi) / 2 / (sorted.length - 1);
    return higherIsWorse ? r : 1 - r;
  };
}

const pBroken = percentile(teamArr.map((t) => t.brokenPromise), true);
const pOneScore = percentile(teamArr.map((t) => t.oneScoreLossRate), true);
const pFav = percentile(teamArr.map((t) => t.lossAsFavRate), true);
const pDec = percentile(teamArr.map((t) => t.decWinPct), false);
const pRival = percentile(teamArr.map((t) => t.rivalWinPct), false);
const pPlayoff = percentile(teamArr.map((t) => t.playoffWinPct), false);
const pDrought = percentile(teamArr.map((t) => t.sbDrought), true);

const WEIGHTS = {
  brokenPromise: 0.24,
  oneScoreLossRate: 0.16,
  lossAsFavRate: 0.16,
  decWinPct: 0.14,
  rivalWinPct: 0.12,
  playoffWinPct: 0.1,
  sbDrought: 0.08,
};

for (const t of teamArr) {
  t.components = {
    brokenPromise: pBroken(t.brokenPromise) * 100,
    oneScoreLossRate: pOneScore(t.oneScoreLossRate) * 100,
    lossAsFavRate: pFav(t.lossAsFavRate) * 100,
    decWinPct: pDec(t.decWinPct) * 100,
    rivalWinPct: pRival(t.rivalWinPct) * 100,
    playoffWinPct: pPlayoff(t.playoffWinPct) * 100,
    sbDrought: pDrought(t.sbDrought) * 100,
  };
  t.misery = Object.entries(WEIGHTS).reduce((sum, [k, w]) => sum + t.components[k] * w, 0);
}

const ranked = [...teamArr].sort((a, b) => b.misery - a.misery);
ranked.forEach((t, i) => { t.miseryRank = i + 1; });

const cowboys = teamArr.find((t) => t.team === 'DAL');
const seasonList = [...cowboysSeasons.values()].sort((a, b) => a.season - b.season);

const out = {
  meta: {
    source: 'nflverse nfldata games.csv',
    sourceUrl: 'https://github.com/nflverse/nfldata',
    seasons: `${START}-${END}`,
    gamesAnalyzed: teamArr.reduce((s, t) => s + t.games, 0) / 2,
    generatedAt: new Date().toISOString(),
    weights: WEIGHTS,
  },
  cowboys: { ...cowboys, painTotal: +gamesOut.reduce((s, g) => s + (g.pain || 0), 0).toFixed(1) },
  topPain,
  seasons: seasonList,
  teams: ranked.map((t) => ({
    team: t.team, name: t.name, misery: +t.misery.toFixed(2), rank: t.miseryRank,
    wins: t.wins, losses: t.losses, ties: t.ties, winPct: +t.winPct.toFixed(3),
    oneScoreLosses: t.oneScoreLosses, lossAsFav: t.lossAsFav,
    favoredGames: t.favoredGames, brokenPromise: +t.brokenPromise.toFixed(2),
    decW: t.decemberW, decL: t.decemberL, rivalW: t.rivalW, rivalL: t.rivalL,
    playoffWins: t.playoffWins, playoffLosses: t.playoffLosses,
    superBowls: t.superBowls, lastSuperBowl: t.lastSuperBowl,
    components: Object.fromEntries(Object.entries(t.components).map(([k, v]) => [k, +v.toFixed(1)])),
  })),
  games: gamesOut,
};

fs.writeFileSync(OUT, JSON.stringify(out));
console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + 'KB');
console.log('teams', teamArr.length, 'cowboys season rows', seasonList.length, 'dal games', gamesOut.length);
console.log('Cowboys', JSON.stringify({ ...cowboys, components: undefined }, null, 0).slice(0, 900));
