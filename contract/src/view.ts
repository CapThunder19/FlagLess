import type { Ledger } from './managed/flagless/contract/index.js';
import { toHex } from './flags.js';

export type ChallengeView = {
  id: bigint;
  title: string;
  prompt: string;
  fingerprint: string;
  points: bigint;
  hard: boolean;
  open: boolean;
};

export type ScoreRow = { pseudonym: string; points: bigint };

export type FlaglessView = {
  organizer: string;
  challenges: ChallengeView[];
  scoreboard: ScoreRow[];
  totalSolves: bigint;
  /** request id (hex) -> number of distinct players who proved >= 3 hard solves */
  attestations: Map<string, bigint>;
};

/** Everything here is public: it is exactly what anyone reading the chain sees. */
export const deriveView = (l: Ledger): FlaglessView => {
  const challenges: ChallengeView[] = [];
  for (const [id, c] of l.challenges) {
    challenges.push({
      id,
      title: c.title,
      prompt: c.prompt,
      fingerprint: toHex(c.fingerprint),
      points: c.points,
      hard: c.hard,
      open: c.open,
    });
  }
  challenges.sort((a, b) => Number(a.id - b.id));

  const scoreboard: ScoreRow[] = [];
  for (const [p, points] of l.scores) scoreboard.push({ pseudonym: toHex(p), points });
  scoreboard.sort((a, b) => (b.points > a.points ? 1 : b.points < a.points ? -1 : 0));

  const attestations = new Map<string, bigint>();
  for (const [req, n] of l.skillAttestations) attestations.set(toHex(req), n);

  return { organizer: toHex(l.organizer), challenges, scoreboard, totalSolves: l.totalSolves, attestations };
};
