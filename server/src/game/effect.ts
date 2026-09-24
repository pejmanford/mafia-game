export type EffectType =
  | "KILL"
  | "HEAL"
  | "PROTECT"
  | "INVESTIGATE"
  | "BLOCK";

export type EffectRequest = {
  type: EffectType;
  sourcePlayerId: string;
  targetPlayerId?: string;
};

export type EffectResult = {
  success: boolean;
  type: EffectType;
  sourcePlayerId: string;
  targetPlayerId?: string;
  reason?: string;
};