import type { Team } from "../game/role.ts";

export type PlayerStatus = "LOBBY" | "PLAYING" | "ABANDONED";

export type PlayerState = {
  id: string;
  name: string;
  seat: number | null;
  alive: boolean;
  connected: boolean;
  status: PlayerStatus;
  ready: boolean;
  isOwner: boolean;
  isManager: boolean;
  isBot: boolean;
  /** Only filled in the private payload for the owning player. */
  roleId?: string | null;
  roleName?: string | null;
  team?: Team | null;
};

export class Player {
  readonly id: string;
  readonly isBot: boolean;
  name: string;
  socketId: string | null;
  connected = true;
  abandoned = false;
  ready = false;
  status: PlayerStatus = "LOBBY";

  alive = true;
  seat: number | null = null;
  roleId: string | null = null;
  team: Team | null = null;
  /** Remaining night-action charges. */
  charges = 0;
  /** Private notes gathered at night (investigations). */
  notes: string[] = [];

  constructor(
    id: string,
    name: string,
    socketId: string | null,
    isBot = false
  ) {
    this.id = id;
    this.name = name;
    this.socketId = socketId;
    this.isBot = isBot;
  }

  get role() {
    return this.roleId;
  }

  setReady(value: boolean): boolean {
    if (this.status !== "LOBBY") {
      return false;
    }

    this.ready = value;

    return true;
  }

  startGame(): void {
    this.status = "PLAYING";
    this.abandoned = false;
    this.alive = true;
    this.ready = false;
    this.notes = [];
  }

  returnToLobby(): void {
    this.status = "LOBBY";
    this.abandoned = false;
    this.alive = true;
    this.ready = false;
    this.roleId = null;
    this.team = null;
    this.seat = null;
    this.charges = 0;
    this.notes = [];
  }

  abandon(): void {
    this.connected = false;
    this.abandoned = true;
    this.status = "ABANDONED";
    this.socketId = null;
    this.ready = false;
  }

  disconnect(): void {
    this.connected = false;
    this.socketId = null;
  }

  reconnect(socketId: string): void {
    this.connected = true;
    this.socketId = socketId;
    this.abandoned = false;
  }

  toState(room: { ownerId: string | null; managers: string[] }): PlayerState {
    return {
      id: this.id,
      name: this.name,
      seat: this.seat,
      alive: this.alive,
      connected: this.connected,
      status: this.status,
      ready: this.ready,
      isOwner: room.ownerId === this.id,
      isManager: room.managers.includes(this.id),
      isBot: this.isBot,
    };
  }

  toPrivateState(): PlayerState {
    return {
      ...this.toState({ ownerId: null, managers: [] }),
      roleId: this.roleId,
      roleName: this.roleId,
      team: this.team,
    };
  }
}
