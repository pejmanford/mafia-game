import { Room } from "./room.ts";

export class RoomManager {
  private rooms = new Map<string, Room>();

  private generateCode(): string {
    let code: string;

    do {
      code = String(Math.floor(100000 + Math.random() * 900000));
    } while (this.rooms.has(code));

    return code;
  }

  createRoom(maxPlayers = 30): Room {
    const code = this.generateCode();
    const room = new Room(code, maxPlayers);

    this.rooms.set(code, room);

    return room;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  deleteRoom(code: string): boolean {
    return this.rooms.delete(code);
  }

  hasRoom(code: string): boolean {
    return this.rooms.has(code);
  }

  getRooms(): Room[] {
    return Array.from(this.rooms.values());
  }

  getRoomCount(): number {
    return this.rooms.size;
  }
}
