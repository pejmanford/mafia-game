export type Team = "MAFIA" | "CITIZEN" | "NEUTRAL";

export type NightActionType =
  | "KILL"
  | "SAVE"
  | "INVESTIGATE"
  | "SHOOT";

export type Role = {
  id: string;
  name: string;
  team: Team;
  description: string;
  nightAction?: NightActionType;
  /** Higher priority acts earlier in the night resolution chain. */
  nightPriority?: number;
  /** Role id that investigators see instead of the real one. */
  appearsAs?: string;
  /** Total number of times the role may use its night action. */
  maxUses?: number;
  /** Whether the role may act on the very first night. */
  canActFirstNight?: boolean;
};
