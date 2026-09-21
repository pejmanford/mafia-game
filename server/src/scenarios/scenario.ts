import type { Role } from "../game/role";

export type ScenarioPhaseType =
  | "INTRODUCTION"
  | "DAY"
  | "NIGHT"
  | "VOTE"
  | "ACTION"
  | "SPECIAL"
  | "FINISHED";

export type ScenarioPhase = {
  id: string;
  type: ScenarioPhaseType;
  name: string;
  durationSeconds: number;
  nextPhaseId?: string;
  allowedActions?: string[];
};

export type Scenario = {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  roles: Role[];
  phases: ScenarioPhase[];
};