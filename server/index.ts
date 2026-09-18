import { Server } from "socket.io";
import { RoomManager } from "./src/rooms/room-manager";
import { PlayerManager } from "./src/players/player-manager";

const io = new Server(3000, {
  cors: {
    origin: "*",
  },
});

const roomManager = new RoomManager();
const playerManager = new PlayerManager();

const playerRooms = new Map<string, string>();

roomManager.createRoom("room-001");

console.log("Mafia server is running on port 3000");

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);
  socket.on("leave-room", () => {
  for (const [playerId, roomId] of playerRooms) {
    const player = playerManager.getPlayer(playerId);

    if (!player || player.socketId !== socket.id) {
      continue;
    }

    const room = roomManager.getRoom(roomId);

    if (room) {
      room.removePlayer(playerId);
    }

    player.abandon();

    playerManager.deletePlayer(playerId);
    playerRooms.delete(playerId);

    socket.leave(roomId);
    io.to(roomId).emit("player-abandoned", {
  playerId,
  roomId,
});

    socket.emit("room-left", {
      roomId,
      playerId,
    });

    console.log(
      `Player ${playerId} left room ${roomId}`
    );

    break;
  }
});
  socket.on("create-room", (roomId: string) => {
  const existingRoom = roomManager.getRoom(roomId);

  if (existingRoom) {
    socket.emit("room-error", "Room already exists");
    return;
  }

  const room = roomManager.createRoom(roomId);

  socket.join(room.id);

  socket.emit("room-created", {
    roomId: room.id,
  });

  console.log(`Room created: ${room.id}`);
});

  socket.on(
    "join-room",
    (data: {
      playerId: string;
      name: string;
      roomId: string;
    }) => {
      let player = playerManager.getPlayer(data.playerId);

      if (!player) {
        player = playerManager.createPlayer(
          data.playerId,
          data.name,
          socket.id
        );
      } else {
        player.reconnect(socket.id);
      }

      const room = roomManager.getRoom(data.roomId);

      if (!room) {
        socket.emit("room-error", "Room not found");
        return;
      }

      const existingPlayer = room.getPlayer(player.id);

      if (!existingPlayer) {
        const added = room.addPlayer(player);

        if (!added) {
          socket.emit("room-error", "Room is full");
          return;
        }
      }

      socket.join(room.id);

      playerRooms.set(player.id, room.id);

      socket.emit("room-joined", {
        roomId: room.id,
        playerId: player.id,
      });

      console.log(
        `Player ${player.id} joined room ${room.id}`
      );
    }
  );

  socket.on("disconnect", () => {
    for (const [playerId, roomId] of playerRooms) {
      const player = playerManager.getPlayer(playerId);

      if (!player || player.socketId !== socket.id) {
        continue;
      }

      player.disconnect();

      console.log(
        `Player ${playerId} disconnected. 60 seconds to reconnect.`
      );

      player.reconnectTimer = setTimeout(() => {
        const currentPlayer = playerManager.getPlayer(playerId);

        if (!currentPlayer || currentPlayer.connected) {
          return;
        }

        const room = roomManager.getRoom(roomId);

        if (room) {
          room.removePlayer(playerId);
        }

        playerManager.deletePlayer(playerId);
        playerRooms.delete(playerId);

        console.log(
          `Player ${playerId} kicked from room ${roomId} after 60 seconds.`
        );
      }, 60_000);

      break;
    }
  });
});