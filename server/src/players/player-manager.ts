import { Player } from "./player.ts";

export class PlayerManager {
  private players = new Map<string, Player>();

  createPlayer(
    playerId: string,
    name: string,
    socketId: string
  ): Player {
    const player = new Player(playerId, name, socketId);
    this.players.set(playerId, player);

    return player;
  }

  createBot(botId: string, name: string): Player {
    const bot = new Player(botId, name, null, true);
    this.players.set(botId, bot);

    return bot;
  }

  getPlayer(playerId: string): Player | undefined {
    return this.players.get(playerId);
  }

  deletePlayer(playerId: string): void {
    this.players.delete(playerId);
  }
}
