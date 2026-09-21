import { Room } from "../rooms/room";
import type {
  EffectRequest,
  EffectResult,
} from "./effect";

export class EffectManager {
  execute(
    room: Room,
    request: EffectRequest
  ): EffectResult {
    if (
      request.type === "KILL"
    ) {
      return this.kill(
        room,
        request
      );
    }

    if (
      request.type === "HEAL"
    ) {
      return this.heal(
        room,
        request
      );
    }

    if (
      request.type === "PROTECT"
    ) {
      return this.protect(
        room,
        request
      );
    }

    if (
      request.type === "INVESTIGATE"
    ) {
      return this.investigate(
        room,
        request
      );
    }

    if (
      request.type === "BLOCK"
    ) {
      return this.block(
        room,
        request
      );
    }

    return {
      success: false,
      type: request.type,
      sourcePlayerId:
        request.sourcePlayerId,
      targetPlayerId:
        request.targetPlayerId,
      reason: "Unknown effect",
    };
  }

  private kill(
    room: Room,
    request: EffectRequest
  ): EffectResult {
    if (!request.targetPlayerId) {
      return {
        success: false,
        type: "KILL",
        sourcePlayerId:
          request.sourcePlayerId,
        reason: "Target is required",
      };
    }

    const target = room.getPlayer(
      request.targetPlayerId
    );

    if (!target) {
      return {
        success: false,
        type: "KILL",
        sourcePlayerId:
          request.sourcePlayerId,
        targetPlayerId:
          request.targetPlayerId,
        reason: "Target player not found",
      };
    }

    target.alive = false;

    return {
      success: true,
      type: "KILL",
      sourcePlayerId:
        request.sourcePlayerId,
      targetPlayerId:
        request.targetPlayerId,
    };
  }

  private heal(
    room: Room,
    request: EffectRequest
  ): EffectResult {
    if (!request.targetPlayerId) {
      return {
        success: false,
        type: "HEAL",
        sourcePlayerId:
          request.sourcePlayerId,
        reason: "Target is required",
      };
    }

    const target = room.getPlayer(
      request.targetPlayerId
    );

    if (!target) {
      return {
        success: false,
        type: "HEAL",
        sourcePlayerId:
          request.sourcePlayerId,
        targetPlayerId:
          request.targetPlayerId,
        reason: "Target player not found",
      };
    }

    target.alive = true;

    return {
      success: true,
      type: "HEAL",
      sourcePlayerId:
        request.sourcePlayerId,
      targetPlayerId:
        request.targetPlayerId,
    };
  }

  private protect(
    room: Room,
    request: EffectRequest
  ): EffectResult {
    const targetPlayerId =
      request.targetPlayerId;

    if (!targetPlayerId) {
      return {
        success: false,
        type: "PROTECT",
        sourcePlayerId:
          request.sourcePlayerId,
        reason: "Target is required",
      };
    }

    const target =
      room.getPlayer(targetPlayerId);

    if (!target) {
      return {
        success: false,
        type: "PROTECT",
        sourcePlayerId:
          request.sourcePlayerId,
        targetPlayerId,
        reason: "Target player not found",
      };
    }

    return {
      success: true,
      type: "PROTECT",
      sourcePlayerId:
        request.sourcePlayerId,
      targetPlayerId,
    };
  }

  private investigate(
    room: Room,
    request: EffectRequest
  ): EffectResult {
    const targetPlayerId =
      request.targetPlayerId;

    if (!targetPlayerId) {
      return {
        success: false,
        type: "INVESTIGATE",
        sourcePlayerId:
          request.sourcePlayerId,
        reason: "Target is required",
      };
    }

    const target =
      room.getPlayer(targetPlayerId);

    if (!target) {
      return {
        success: false,
        type: "INVESTIGATE",
        sourcePlayerId:
          request.sourcePlayerId,
        targetPlayerId,
        reason: "Target player not found",
      };
    }

    return {
      success: true,
      type: "INVESTIGATE",
      sourcePlayerId:
        request.sourcePlayerId,
      targetPlayerId,
    };
  }

  private block(
    room: Room,
    request: EffectRequest
  ): EffectResult {
    const targetPlayerId =
      request.targetPlayerId;

    if (!targetPlayerId) {
      return {
        success: false,
        type: "BLOCK",
        sourcePlayerId:
          request.sourcePlayerId,
        reason: "Target is required",
      };
    }

    const target =
      room.getPlayer(targetPlayerId);

    if (!target) {
      return {
        success: false,
        type: "BLOCK",
        sourcePlayerId:
          request.sourcePlayerId,
        targetPlayerId,
        reason: "Target player not found",
      };
    }

    return {
      success: true,
      type: "BLOCK",
      sourcePlayerId:
        request.sourcePlayerId,
      targetPlayerId,
    };
  }
}