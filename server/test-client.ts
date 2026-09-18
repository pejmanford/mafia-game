import { io } from "socket.io-client";
import readline from "node:readline";

const playerId = process.argv[2] ?? "player-001";
const playerName = process.argv[3] ?? "Test Player";

const socket = io("http://localhost:3000");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

socket.on("connect", () => {
  console.log("Connected:", socket.id);

  socket.emit("join-room", {
    playerId,
    name: playerName,
    roomId: "room-001",
  });

  console.log("Press A to abandon.");
});

socket.on("room-joined", (data) => {
  console.log("Room joined:", data);
});

socket.on("room-error", (message) => {
  console.log("Room error:", message);
});

socket.on("player-abandoned", (data) => {
  console.log("Player abandoned:", data);
});

socket.on("room-left", (data) => {
  console.log("Room left:", data);
});

socket.on("disconnect", () => {
  console.log("Disconnected");
});

rl.on("line", (input) => {
  if (input.trim().toLowerCase() === "a") {
    console.log("Sending abandon...");
    socket.emit("leave-room");
  }
});