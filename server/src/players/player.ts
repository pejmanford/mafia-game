export type PlayerRole = string | null;
export type PlayerTeam = string | null;

export class Player {
  public connected = true;
  public socketId: string | null;

  public reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  public alive = true;
  public role: PlayerRole = null;
  public team: PlayerTeam = null;
  public position: number | null = null;
  public abandoned = false;

  constructor(
    public id: string,
    public name: string,
    socketId: string
  ) {
    this.socketId = socketId;
  }

  disconnect() {
    this.connected = false;
    this.socketId = null;
  }

  reconnect(socketId: string) {
    this.connected = true;
    this.socketId = socketId;
    this.abandoned = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  abandon() {
    this.connected = false;
    this.abandoned = true;
    this.socketId = null;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}