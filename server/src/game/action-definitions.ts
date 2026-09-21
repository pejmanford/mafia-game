import type { GameAction } from "./action";

export const actionDefinitions: GameAction[] = [
  {
    id: "kill",
    name: "Kill",
    description: "Eliminate a target player",
    targetType: "PLAYER",
    canTargetSelf: false,
    canTargetDead: false,
  },
  {
    id: "heal",
    name: "Heal",
    description: "Restore a target player",
    targetType: "PLAYER",
    canTargetSelf: true,
    canTargetDead: false,
  },
  {
    id: "protect",
    name: "Protect",
    description: "Protect a target player",
    targetType: "PLAYER",
    canTargetSelf: true,
    canTargetDead: false,
  },
  {
    id: "investigate",
    name: "Investigate",
    description: "Investigate a target player",
    targetType: "PLAYER",
    canTargetSelf: false,
    canTargetDead: false,
  },
  {
    id: "block",
    name: "Block",
    description: "Block a target player's action",
    targetType: "PLAYER",
    canTargetSelf: false,
    canTargetDead: false,
  },
];