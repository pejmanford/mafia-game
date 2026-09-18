import { Player } from "../players/player";

export type GamePhase =
  | "LOBBY"
  | "INTRODUCTION_DAY"
  | "INTRODUCTION_NIGHT"
  | "DAY_1"
  | "NIGHT_1"
  | "DAY_2"
  | "NIGHT_2"
  | "DAY_3"
  | "NIGHT_3"
  | "FINISHED";

export type LobbyMemberType =
  | "PLAYER"
  | "OBSERVER";

export class Room {
  public players: Player[] = [];

  public observers: Player[] = [];

  public managers: string[] = [];

  public ownerId: string | null = null;

  public gamePhase: GamePhase = "LOBBY";

  public maxPlayers: number;

  public maxObservers = 3;

  constructor(
    public id: string,
    maxPlayers: number = 30
  ) {
    this.maxPlayers = maxPlayers;
  }

  setOwner(playerId: string) {
    if (this.ownerId !== null) {
      return false;
    }

    const player = this.getPlayer(playerId);

    if (!player) {
      return false;
    }

    this.ownerId = playerId;

    return true;
  }

  isOwner(playerId: string) {
    return this.ownerId === playerId;
  }

  addManager(playerId: string) {
    if (this.isOwner(playerId)) {
      return false;
    }

    if (this.managers.includes(playerId)) {
      return false;
    }

    const player = this.getPlayer(playerId);

    if (!player) {
      return false;
    }

    this.managers.push(playerId);

    return true;
  }

  removeManager(playerId: string) {
    this.managers = this.managers.filter(
      (id) => id !== playerId
    );
  }

  isManager(playerId: string) {
    return this.managers.includes(playerId);
  }

  isLobbyManager(playerId: string) {
    return (
      this.isOwner(playerId) ||
      this.isManager(playerId)
    );
  }

  addPlayer(player: Player) {
    if (this.players.length >= this.maxPlayers) {
      return false;
    }

    if (
      this.observers.some(
        (observer) => observer.id === player.id
      )
    ) {
      return false;
    }

    if (
      this.players.some(
        (existingPlayer) => existingPlayer.id === player.id
      )
    ) {
      return false;
    }

    this.players.push(player);

    if (this.ownerId === null) {
      this.ownerId = player.id;
    }

    return true;
  }

  removePlayer(playerId: string) {
    this.players = this.players.filter(
      (player) => player.id !== playerId
    );

    this.managers = this.managers.filter(
      (id) => id !== playerId
    );

    if (this.ownerId === playerId) {
      this.ownerId = null;
    }
  }

  kickPlayer(playerId: string) {
    if (this.isOwner(playerId)) {
      return false;
    }

    const player = this.getPlayer(playerId);

    if (!player) {
      return false;
    }

    this.removePlayer(playerId);

    return true;
  }

  getPlayer(playerId: string) {
    return this.players.find(
      (player) => player.id === playerId
    );
  }

  addObserver(player: Player) {
    if (this.observers.length >= this.maxObservers) {
      return false;
    }

    if (
      this.players.some(
        (existingPlayer) => existingPlayer.id === player.id
      )
    ) {
      return false;
    }

    if (
      this.observers.some(
        (observer) => observer.id === player.id
      )
    ) {
      return false;
    }

    this.observers.push(player);

    return true;
  }

  removeObserver(playerId: string) {
    this.observers = this.observers.filter(
      (observer) => observer.id !== playerId
    );
  }

  getObserver(playerId: string) {
    return this.observers.find(
      (observer) => observer.id === playerId
    );
  }

  isObserver(playerId: string) {
    return this.observers.some(
      (observer) => observer.id === playerId
    );
  }

  canManageLobby(playerId: string) {
    return (
      this.isOwner(playerId) ||
      this.isManager(playerId)
    );
  }

  getLobbyPlayers() {
    return this.players.filter(
      (player) => player.status === "LOBBY"
    );
  }

  getGamePlayers() {
    return this.players.filter(
      (player) => player.status === "PLAYING"
    );
  }

  getAbandonedPlayers() {
    return this.players.filter(
      (player) => player.status === "ABANDONED"
    );
  }

  getNotReadyPlayers() {
    return this.getLobbyPlayers().filter(
      (player) => !player.ready
    );
  }

  areAllPlayersReady() {
    const lobbyPlayers =
      this.getLobbyPlayers();

    if (lobbyPlayers.length === 0) {
      return false;
    }

    return lobbyPlayers.every(
      (player) => player.ready
    );
  }

  setPhase(phase: GamePhase) {
    this.gamePhase = phase;
  }

  returnAllPlayersToLobby() {
    for (const player of this.players) {
      player.returnToLobby();
    }

    this.setPhase("LOBBY");
  }
}