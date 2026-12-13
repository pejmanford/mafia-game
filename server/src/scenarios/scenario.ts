export type ScenarioTiming = {
  /** Seconds the role card is on screen before anything else happens. */
  revealSeconds: number;
  /** Day meeting: everyone introduces themselves in turn order. */
  meetingDaySeconds: number;
  /** Night meeting: mafia (and linked neutrals) open eyes. */
  meetingNightSeconds: number;
  nightSeconds: number;
  daySeconds: number;
  voteSeconds: number;
  /** Seconds per speaker inside the daily turn order. */
  turnSeconds: number;
};

export type Scenario = {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  timing: ScenarioTiming;
  /** Whether one voter may vote for more than one player. */
  multiVote: boolean;
  /**
   * Builds the role deck for a given number of players.
   * The returned list must have exactly `playerCount` entries.
   */
  buildDeck: (playerCount: number) => string[];
};

export const defaultTiming: ScenarioTiming = {
  revealSeconds: 8,
  meetingDaySeconds: 60,
  meetingNightSeconds: 20,
  nightSeconds: 75,
  daySeconds: 180,
  voteSeconds: 60,
  turnSeconds: 12,
};

export function fillWithCitizens(roles: string[], playerCount: number): string[] {
  const deck = [...roles];

  while (deck.length < playerCount) {
    deck.push("citizen");
  }

  return deck.slice(0, playerCount);
}

export function mafiaCountFor(playerCount: number): number {
  // Roughly one mafia per four players; this keeps small tables winnable
  // for the town instead of handing mafia a structural majority.
  return Math.max(1, Math.floor(playerCount / 4));
}
