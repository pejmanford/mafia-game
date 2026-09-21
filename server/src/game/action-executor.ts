import { Room } from "../rooms/room";
import type {
  ActionRequest,
  ActionResult,
  GameAction,
} from "./action";
import { EffectManager } from "./effect-manager";

export class ActionExecutor {
  private effectManager =
    new EffectManager();

  execute(
    room: Room,
    action: GameAction,
    request: ActionRequest
  ): ActionResult {
    const effectType =
      this.getEffectType(action.id);

    if (!effectType) {
      return {
        status: "INVALID",
        actionId: action.id,
        playerId: request.playerId,
        targetPlayerId:
          request.targetPlayerId,
        reason: "Action has no effect",
      };
    }

    const effectResult =
      this.effectManager.execute(
        room,
        {
          type: effectType,
          sourcePlayerId:
            request.playerId,
          targetPlayerId:
            request.targetPlayerId,
        }
      );

    return {
      status: effectResult.success
        ? "SUCCESS"
        : "REJECTED",
      actionId: action.id,
      playerId: request.playerId,
      targetPlayerId:
        request.targetPlayerId,
      reason:
        effectResult.reason,
    };
  }

  private getEffectType(
    actionId: string
  ) {
    if (actionId === "kill") {
      return "KILL" as const;
    }

    if (actionId === "heal") {
      return "HEAL" as const;
    }

    if (actionId === "protect") {
      return "PROTECT" as const;
    }

    if (actionId === "investigate") {
      return "INVESTIGATE" as const;
    }

    if (actionId === "block") {
      return "BLOCK" as const;
    }

    return null;
  }
}