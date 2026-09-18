export class Player {
  public connected = true;
  public socketId: string | null;
  public reconnectTimer: ReturnType<typeof setTimeout> | null = null;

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

  if (this.reconnectTimer) {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }
}

abandon() {
  this.connected = false;

  if (this.reconnectTimer) {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  this.socketId = null;
}
}