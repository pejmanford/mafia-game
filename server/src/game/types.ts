export type NightAction = {
  actorId: string;
  targetId: string | null;
};

export type NightSummary = {
  /** Players who died during resolution. */
  killed: { playerId: string; name: string; roleName: string; cause: string }[];
  /** Whether the doctor successfully saved someone. */
  saved: boolean;
};

export type VoteRecord = {
  voterId: string;
  voterName: string;
  /** Every target this voter picked; most scenarios allow multiple votes. */
  targetIds: string[];
  targetNames: string[];
};

export type VoteResult = {
  votes: VoteRecord[];
  /** Vote count per player, highest first. */
  tally: { playerId: string; name: string; count: number }[];
  eliminatedId: string | null;
  eliminatedName: string | null;
  tie: boolean;
};

export type GamePhase =
  | "ROLE_REVEAL"
  | "MEETING_DAY"
  | "MEETING_NIGHT"
  | "NIGHT"
  | "DAY"
  | "VOTE"
  | "FINISHED";

export type Winner = "MAFIA" | "CITIZEN" | "NEUTRAL" | null;

/** Turn order mode for the talking and voting rounds. */
export type TurnOrder = {
  /** Player ids in speaking/voting order. */
  order: string[];
  /** Who is allowed to speak right now; null means everyone free-for-all. */
  currentPlayerId: string | null;
  /** When the current turn ends. */
  turnEndsAt: number | null;
};
