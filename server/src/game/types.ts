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
  targetId: string | null;
  targetName: string | null;
};

export type VoteResult = {
  votes: VoteRecord[];
  eliminatedId: string | null;
  eliminatedName: string | null;
  tie: boolean;
};

export type GamePhase =
  | "INTRODUCTION"
  | "NIGHT"
  | "DAY"
  | "VOTE"
  | "FINISHED";

export type Winner = "MAFIA" | "CITIZEN" | "NEUTRAL" | null;
