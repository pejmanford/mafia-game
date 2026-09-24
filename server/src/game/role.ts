export type RoleTeam =
  | "MAFIA"
  | "CITIZEN"
  | "NEUTRAL";

export type RoleActionType =
  | "NONE"
  | "NIGHT"
  | "DAY"
  | "VOTE";

export type Role = {
  id: string;
  name: string;
  team: RoleTeam;
  actionType: RoleActionType;
  actions?: string[];
  repeatable?: boolean;
};