import { Player } from "../players/player.ts";

export type GamePhase =
  | "LOBBY"
  | "ROLE_REVEAL"
  | "MEETING_DAY"
  | "MEETING_NIGHT"
  | "NIGHT"
  | "DAY"
  | "VOTE"
  | "FINISHED";

export class Room {
  players: Player[] = [];
  observers: Player[] = [];
  managers: string[] = [];
  ownerId: string | null = null;

  phase: GamePhase = "LOBBY";
  scenarioId: string | null = null;
  readonly code: string;
  maxPlayers: number;
  maxObservers = 10;

  constructor(code: string, maxPlayers = 30) {
    this.code = code;
    this.maxPlayers = maxPlayers;
  }

  // ---------- lobby membership ----------

  addPlayer(player: Player): boolean {
    if (this.players.length >= this.maxPlayers) return false;
    if (this.getObserver(player.id)) return false;
    if (this.getPlayer(player.id)) return false;

    this.players.push(player);

    if (this.ownerId === null) {
      this.ownerId = player.id;
    }

    return true;
  }

  addObserver(player: Player): boolean {
    if (this.observers.length >= this.maxObservers) return false;
    if (this.getPlayer(player.id)) return false;
    if (this.getObserver(player.id)) return false;

    this.observers.push(player);

    return true;
  }

  removePlayer(playerId: string): boolean {
    const before = this.players.length;

    this.players = this.players.filter((player) => player.id !== playerId);
    this.removeManager(playerId);

    if (this.ownerId === playerId) {
      this.ownerId = this.players[0]?.id ?? null;
    }

    return this.players.length !== before;
  }

  removeObserver(playerId: string): boolean {
    const before = this.observers.length;

    this.observers = this.observers.filter((player) => player.id !== playerId);

    return this.observers.length !== before;
  }

  getPlayer(playerId: string): Player | undefined {
    return this.players.find((player) => player.id === playerId);
  }

  getObserver(playerId: string): Player | undefined {
    return this.observers.find((observer) => observer.id === playerId);
  }

  getMember(playerId: string): Player | undefined {
    return this.getPlayer(playerId) ?? this.getObserver(playerId);
  }

  isOwner(playerId: string): boolean {
    return this.ownerId === playerId;
  }

  addManager(playerId: string): boolean {
    if (this.isOwner(playerId)) return false;
    if (this.managers.includes(playerId)) return false;
    if (!this.getPlayer(playerId)) return false;

    this.managers.push(playerId);

    return true;
  }

  removeManager(playerId: string): boolean {
    const before = this.managers.length;

    this.managers = this.managers.filter((id) => id !== playerId);

    return this.managers.length !== before;
  }

  isManager(playerId: string): boolean {
    return this.managers.includes(playerId);
  }

  isLobbyManager(playerId: string): boolean {
    return this.isOwner(playerId) || this.isManager(playerId);
  }

  // ---------- ready state ----------

  getNotReadyPlayers(): Player[] {
    return this.players.filter((player) => !player.ready);
  }

  areAllPlayersReady(): boolean {
    return (
      this.players.length > 0 &&
      this.players.every((player) => player.ready)
    );
  }

  // ---------- game state ----------

  getAlivePlayers(): Player[] {
    return this.players.filter((player) => player.alive && player.status === "PLAYING");
  }

  getAliveMafia(): Player[] {
    return this.getAlivePlayers().filter((player) => player.team === "MAFIA");
  }

  getAliveCitizens(): Player[] {
    return this.getAlivePlayers().filter((player) => player.team === "CITIZEN");
  }

  getAlivePlayersByTeam(team: string): Player[] {
    return this.getAlivePlayers().filter((player) => player.team === team);
  }

  resetForNewGame(): void {
    for (const player of this.players) {
      player.returnToLobby();
    }

    this.managers = [];
    this.phase = "LOBBY";
  }

  /** Public state shared with everyone in the room. */
  toState(scenarioName?: string) {
    return {
      code: this.code,
      phase: this.phase,
      scenarioId: this.scenarioId,
      scenarioName: scenarioName ?? null,
      maxPlayers: this.maxPlayers,
      ownerId: this.ownerId,
      managers: [...this.managers],
      players: this.players.map((player) => player.toState(this)),
      observers: this.observers.map((observer) => observer.toState(this)),
    };
  }
}
