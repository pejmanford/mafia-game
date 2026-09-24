export type ActionTargetType =
  | "NONE"
  | "PLAYER"
  | "SELF"
  | "TEAM";

export type ActionResultStatus =
  | "SUCCESS"
  | "REJECTED"
  | "INVALID";

export type GameAction = {
  id: string;
  name: string;
  description?: string;
  targetType: ActionTargetType;
  allowedPhases?: string[];
  allowedRoles?: string[];
  canTargetSelf?: boolean;
  canTargetDead?: boolean;
};

export type ActionRequest = {
  actionId: string;
  playerId: string;
  targetPlayerId?: string;
};

export type ActionResult = {
  status: ActionResultStatus;
  actionId: string;
  playerId: string;
  targetPlayerId?: string;
  reason?: string;
};