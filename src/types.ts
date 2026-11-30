export interface Components {
  brokenPromise: number;
  oneScoreLossRate: number;
  lossAsFavRate: number;
  decWinPct: number;
  rivalWinPct: number;
  playoffWinPct: number;
  sbDrought: number;
}

export interface Meta {
  source: string;
  sourceUrl: string;
  seasons: string;
  gamesAnalyzed: number;
  generatedAt: string;
  weights: Record<keyof Components, number>;
}

export interface Cowboys {
  team: string;
  name: string;
  games: number;
  wins: number;
  losses: number;
  ties: number;
  pf: number;
  pa: number;
  oneScoreLosses: number;
  lossAsFav: number;
  lossAsBigFav: number;
  favoredGames: number;
  expectedWins: number;
  thanksgivingW: number;
  thanksgivingL: number;
  decemberW: number;
  decemberL: number;
  divisionW: number;
  divisionL: number;
  rivalW: number;
  rivalL: number;
  playoffGames: number;
  playoffWins: number;
  playoffLosses: number;
  superBowls: number;
  lastSuperBowl: number | null;
  lastPlayoff: number | null;
  winPct: number;
  pointDiff: number;
  oneScoreLossRate: number;
  lossAsFavRate: number;
  decWinPct: number;
  rivalWinPct: number;
  playoffWinPct: number;
  brokenPromise: number;
  sbDrought: number;
  components: Components;
  misery: number;
  miseryRank: number;
  painTotal: number;
}

export interface Season {
  season: number;
  wins: number;
  losses: number;
  ties: number;
  pf: number;
  pa: number;
  oneScoreLosses: number;
  lossAsFav: number;
  favoredGames: number;
  expectedWins: number;
  thanksgivingW: number;
  thanksgivingL: number;
  decemberW: number;
  decemberL: number;
  divisionW: number;
  divisionL: number;
  rivalW: number;
  rivalL: number;
  playoffWins: number;
  playoffLosses: number;
  playoffAppearance: boolean;
  superBowl: boolean;
  pain: number;
}

export interface Team {
  team: string;
  name: string;
  misery: number;
  rank: number;
  wins: number;
  losses: number;
  ties: number;
  winPct: number;
  oneScoreLosses: number;
  lossAsFav: number;
  favoredGames: number;
  brokenPromise: number;
  decW: number;
  decL: number;
  rivalW: number;
  rivalL: number;
  playoffWins: number;
  playoffLosses: number;
  superBowls: number;
  lastSuperBowl: number | null;
  components: Components;
}

export interface PainGame {
  season: number;
  week: number;
  gameType: string;
  gameday: string;
  opponent: string;
  isHome: boolean;
  teamScore: number;
  oppScore: number;
  margin: number;
  spread: number | null;
  favored: boolean;
  overtime: boolean;
  pain: number;
  tags: string[];
}

export interface MiseryData {
  meta: Meta;
  cowboys: Cowboys;
  topPain: PainGame[];
  seasons: Season[];
  teams: Team[];
  games: Array<Record<string, unknown>>;
}
