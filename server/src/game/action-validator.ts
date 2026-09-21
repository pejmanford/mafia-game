import { Room } from "../rooms/room";
import type {
  ActionRequest,
  GameAction,
} from "./action";
import { RoleManager } from "./role-manager";

export class ActionValidator {
  private roleManager = new RoleManager();

  validate(
    room: Room,
    action: GameAction,
    request: ActionRequest,
    currentPhaseId: string | null,
    allowedActions: string[] = []
  ) {
    const player = room.getPlayer(
      request.playerId
    );

    if (!player) {
      return {
        valid: false,
        reason: "Player not found",
      };
    }

    if (player.status !== "PLAYING") {
      return {
        valid: false,
        reason: "Player is not playing",
      };
    }

    if (!player.alive) {
      return {
        valid: false,
        reason: "Player is dead",
      };
    }

    if (!currentPhaseId) {
      return {
        valid: false,
        reason: "No active phase",
      };
    }

    if (
      allowedActions.length > 0 &&
      !allowedActions.includes(action.id)
    ) {
      return {
        valid: false,
        reason:
          "Action is not allowed in this phase",
      };
    }

    if (
      action.allowedPhases &&
      !action.allowedPhases.includes(
        currentPhaseId
      )
    ) {
      return {
        valid: false,
        reason:
          "Action is not allowed in this phase",
      };
    }

    if (!player.role) {
      return {
        valid: false,
        reason: "Player has no role",
      };
    }

    if (
      !this.roleManager.canRolePerformAction(
        player.role,
        action.id
      )
    ) {
      return {
        valid: false,
        reason:
          "Role cannot perform this action",
      };
    }

    if (
      action.allowedRoles &&
      !action.allowedRoles.includes(
        player.role
      )
    ) {
      return {
        valid: false,
        reason:
          "Role cannot perform this action",
      };
    }

    if (
      action.targetType === "NONE"
    ) {
      return {
        valid: true,
      };
    }

    if (
      action.targetType === "SELF"
    ) {
      if (
        request.targetPlayerId &&
        request.targetPlayerId !== player.id
      ) {
        return {
          valid: false,
          reason: "Invalid target",
        };
      }

      return {
        valid: true,
      };
    }

    if (!request.targetPlayerId) {
      return {
        valid: false,
        reason: "Target is required",
      };
    }

    const target = room.getPlayer(
      request.targetPlayerId
    );

    if (!target) {
      return {
        valid: false,
        reason: "Target player not found",
      };
    }

    if (
      !action.canTargetSelf &&
      target.id === player.id
    ) {
      return {
        valid: false,
        reason:
          "Cannot target yourself",
      };
    }

    if (
      !action.canTargetDead &&
      !target.alive
    ) {
      return {
        valid: false,
        reason:
          "Cannot target dead player",
      };
    }

    return {
      valid: true,
    };
  }
}