export type ScenarioTiming = {
  introSeconds: number;
  nightSeconds: number;
  daySeconds: number;
  voteSeconds: number;
};

export type Scenario = {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  timing: ScenarioTiming;
  /**
   * Builds the role deck for a given number of players.
   * The returned list must have exactly `playerCount` entries.
   */
  buildDeck: (playerCount: number) => string[];
};

export const defaultTiming: ScenarioTiming = {
  introSeconds: 30,
  nightSeconds: 75,
  daySeconds: 180,
  voteSeconds: 60,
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
