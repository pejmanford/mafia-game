import { Player } from "./player";

export class PlayerManager {
  private players = new Map<string, Player>();

  createPlayer(
    playerId: string,
    name: string,
    socketId: string
  ) {
    const player = new Player(
      playerId,
      name,
      socketId
    );

    this.players.set(playerId, player);

    return player;
  }

  getPlayer(playerId: string) {
    return this.players.get(playerId);
  }

  deletePlayer(playerId: string) {
    this.players.delete(playerId);
  }
}