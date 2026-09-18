import { io } from "socket.io-client";

const playerId = process.argv[2] ?? "player-001";
const playerName = process.argv[3] ?? "Test Player";

const socket = io("http://localhost:3000");

socket.on("connect", () => {
  console.log("Connected:", socket.id);

  socket.emit("join-room", {
    playerId,
    name: playerName,
    roomId: "room-001",
  });
});

socket.on("room-joined", (data) => {
  console.log("Room joined:", data);
});

socket.on("room-error", (message) => {
  console.log("Room error:", message);
});

socket.on("disconnect", () => {
  console.log("Disconnected");
});