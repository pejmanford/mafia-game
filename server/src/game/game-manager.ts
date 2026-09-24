import { GameEngine } from "./game-engine";
import type {
  GameEngineEvents,
} from "./game-engine";
import type { Room } from "../rooms/room";
import type { Scenario } from "../scenarios/scenario";

export class GameManager {
  private engines =
    new Map<string, GameEngine>();

  createGame(
    room: Room,
    scenario: Scenario,
    events: GameEngineEvents = {}
  ) {
    if (this.engines.has(room.id)) {
      return null;
    }

    const engine = new GameEngine(
      room,
      scenario,
      events
    );

    this.engines.set(
      room.id,
      engine
    );

    return engine;
  }

  getGame(roomId: string) {
    return this.engines.get(roomId);
  }

  deleteGame(roomId: string) {
    const engine =
      this.engines.get(roomId);

    if (!engine) {
      return false;
    }

    engine.stopTimer();

    return this.engines.delete(
      roomId
    );
  }

  hasGame(roomId: string) {
    return this.engines.has(roomId);
  }

  getGames() {
    return Array.from(
      this.engines.values()
    );
  }

  getGameCount() {
    return this.engines.size;
  }

  finishGame(roomId: string) {
    const engine =
      this.engines.get(roomId);

    if (!engine) {
      return false;
    }

    engine.finish();

    return true;
  }
}