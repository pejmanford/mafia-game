export type PlayerRole = string | null;

export type PlayerTeam = string | null;

export type PlayerStatus =
  | "LOBBY"
  | "PLAYING"
  | "ABANDONED";

export class Player {
  public connected = true;
  public socketId: string | null;

  public reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  public alive = true;
  public role: PlayerRole = null;
  public team: PlayerTeam = null;
  public position: number | null = null;

  public abandoned = false;

  public status: PlayerStatus = "LOBBY";

  public ready = false;

  constructor(
    public id: string,
    public name: string,
    socketId: string
  ) {
    this.socketId = socketId;
  }

  setReady(value: boolean) {
    if (this.status !== "LOBBY") {
      return false;
    }

    this.ready = value;

    return true;
  }

  startGame() {
    this.status = "PLAYING";
    this.abandoned = false;
    this.alive = true;
    this.ready = false;
  }

  returnToLobby() {
    this.status = "LOBBY";
    this.abandoned = false;
    this.alive = true;

    this.role = null;
    this.team = null;
    this.position = null;

    this.ready = false;
  }

  abandon() {
    this.connected = false;
    this.abandoned = true;
    this.status = "ABANDONED";
    this.socketId = null;
    this.ready = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  disconnect() {
    this.connected = false;
    this.socketId = null;
  }

  reconnect(socketId: string) {
    this.connected = true;
    this.socketId = socketId;

    if (this.status !== "ABANDONED") {
      this.abandoned = false;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

