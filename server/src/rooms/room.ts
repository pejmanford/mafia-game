import { Player } from "../players/player";

export class Room {
  constructor(
    public id: string,
    public maxPlayers: number = 30
  ) {}

  players: Player[] = [];

  addPlayer(player: Player) {
    if (this.players.length >= this.maxPlayers) {
      return false;
    }

    this.players.push(player);

    return true;
  }

  removePlayer(playerId: string) {
    this.players = this.players.filter(
      (player) => player.id !== playerId
    );
  }

  getPlayer(playerId: string) {
    return this.players.find(
      (player) => player.id === playerId
    );
  }
}