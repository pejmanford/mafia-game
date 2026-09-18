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

function getPlayerState(player: any) {
  return {
    id: player.id,
    name: player.name,
    connected: player.connected,
    alive: player.alive,
    role: player.role,
    team: player.team,
    position: player.position,
    abandoned: player.abandoned,
  };
}

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  socket.on(
    "join-room",
    (data: {
      playerId: string;
      name: string;
      roomId: string;
    }) => {
      const room = roomManager.getRoom(data.roomId);

      if (!room) {
        socket.emit("room-error", "Room not found");
        return;
      }

      let player = playerManager.getPlayer(data.playerId);

      if (!player) {
        if (room.players.length >= room.maxPlayers) {
          socket.emit("room-error", "Room is full");
          return;
        }

        player = playerManager.createPlayer(
          data.playerId,
          data.name,
          socket.id
        );

        room.addPlayer(player);

        playerRooms.set(
          player.id,
          room.id
        );
      } else {
        const oldRoomId = playerRooms.get(player.id);

        if (oldRoomId && oldRoomId !== room.id) {
          socket.emit(
            "room-error",
            "Player is already in another room"
          );

          return;
        }

        const existingPlayer = room.getPlayer(
          player.id
        );

        if (!existingPlayer) {
          if (room.players.length >= room.maxPlayers) {
            socket.emit("room-error", "Room is full");
            return;
          }

          room.addPlayer(player);
        }

        player.reconnect(socket.id);

        playerRooms.set(
          player.id,
          room.id
        );
      }

      socket.join(room.id);

      socket.emit("room-joined", {
        roomId: room.id,
        playerId: player.id,
      });

      socket.emit(
        "player-state",
        getPlayerState(player)
      );

      io.to(room.id)
        .except(socket.id)
        .emit(
          "player-reconnected",
          {
            playerId: player.id,
            roomId: room.id,
          }
        );

      console.log(
        `Player ${player.id} joined room ${room.id}`
      );
    }
  );

  socket.on("leave-room", () => {
    for (const [playerId, roomId] of playerRooms) {
      const player =
        playerManager.getPlayer(playerId);

      if (
        !player ||
        player.socketId !== socket.id
      ) {
        continue;
      }

      const room =
        roomManager.getRoom(roomId);

      if (room) {
        room.removePlayer(playerId);
      }

      player.abandon();

      if (player.reconnectTimer) {
        clearTimeout(player.reconnectTimer);
        player.reconnectTimer = null;
      }

      socket.to(roomId).emit(
        "player-abandoned",
        {
          playerId,
          roomId,
        }
      );

      socket.emit("room-left", {
        roomId,
        playerId,
      });

      socket.leave(roomId);

      playerManager.deletePlayer(playerId);
      playerRooms.delete(playerId);

      console.log(
        `Player ${playerId} left room ${roomId}`
      );

      break;
    }
  });

  socket.on("disconnect", () => {
    for (const [playerId, roomId] of playerRooms) {
      const player =
        playerManager.getPlayer(playerId);

      if (
        !player ||
        player.socketId !== socket.id
      ) {
        continue;
      }

      player.disconnect();

      socket.to(roomId).emit(
        "player-disconnected",
        {
          playerId,
          roomId,
        }
      );

      console.log(
        `Player ${playerId} disconnected from room ${roomId}`
      );

      if (player.reconnectTimer) {
        clearTimeout(player.reconnectTimer);
      }

      player.reconnectTimer = setTimeout(() => {
        const currentPlayer =
          playerManager.getPlayer(playerId);

        if (
          !currentPlayer ||
          currentPlayer.connected
        ) {
          return;
        }

        const room =
          roomManager.getRoom(roomId);

        if (room) {
          room.removePlayer(playerId);
        }

        currentPlayer.abandon();

        io.to(roomId).emit(
          "player-abandoned",
          {
            playerId,
            roomId,
          }
        );

        playerManager.deletePlayer(playerId);
        playerRooms.delete(playerId);

        console.log(
          `Player ${playerId} abandoned room ${roomId} after 60 seconds`
        );
      }, 60_000);

      break;
    }
  });
});