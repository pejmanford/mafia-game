import { Room } from "./room";

export class RoomManager {
  private rooms = new Map<string, Room>();

  private generateLobbyCode() {
    let code: string;

    do {
      code = Math.floor(
        100000 + Math.random() * 900000
      ).toString();
    } while (this.rooms.has(code));

    return code;
  }

  createRoom(maxPlayers: number = 30) {
    const lobbyCode = this.generateLobbyCode();

    const room = new Room(
      lobbyCode,
      maxPlayers
    );

    this.rooms.set(
      lobbyCode,
      room
    );

    return room;
  }

  getRoom(lobbyCode: string) {
    return this.rooms.get(lobbyCode);
  }

  deleteRoom(lobbyCode: string) {
    return this.rooms.delete(lobbyCode);
  }

  hasRoom(lobbyCode: string) {
    return this.rooms.has(lobbyCode);
  }

  getRooms() {
    return Array.from(
      this.rooms.values()
    );
  }

  getRoomCount() {
    return this.rooms.size;
  }
}

