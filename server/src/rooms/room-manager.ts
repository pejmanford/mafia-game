import { Room } from "./room";

export class RoomManager {
  private rooms = new Map<string, Room>();

  createRoom(roomId: string) {
    const room = new Room(roomId);

    this.rooms.set(roomId, room);

    return room;
  }

  getRoom(roomId: string) {
    return this.rooms.get(roomId);
  }

  deleteRoom(roomId: string) {
    this.rooms.delete(roomId);
  }
}