import { io } from "socket.io-client";
import readline from "node:readline";

const playerId =
  process.argv[2] ?? "player-001";

const playerName =
  process.argv[3] ?? "Test Player";

const socket = io(
  "http://localhost:3000",
  {
    autoConnect: false,
    reconnection: false,
  }
);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

socket.on("connect", () => {
  console.log(
    "Connected:",
    socket.id
  );

  socket.emit("join-room", {
    playerId,
    name: playerName,
    roomId: "room-001",
  });

  console.log("");
  console.log("Commands:");
  console.log("D = disconnect");
  console.log("R = reconnect");
  console.log("A = abandon");
  console.log("");
});

socket.on("room-joined", (data) => {
  console.log(
    "Room joined:",
    data
  );
});

socket.on("player-state", (data) => {
  console.log(
    "Player state:",
    data
  );
});

socket.on("room-error", (message) => {
  console.log(
    "Room error:",
    message
  );
});

socket.on(
  "player-disconnected",
  (data) => {
    console.log(
      "Player disconnected:",
      data
    );
  }
);

socket.on(
  "player-reconnected",
  (data) => {
    console.log(
      "Player reconnected:",
      data
    );
  }
);

socket.on(
  "player-abandoned",
  (data) => {
    console.log(
      "Player abandoned:",
      data
    );
  }
);

socket.on(
  "room-left",
  (data) => {
    console.log(
      "Room left:",
      data
    );
  }
);

socket.on("disconnect", (reason) => {
  console.log(
    "Disconnected:",
    reason
  );
});

rl.on("line", (input) => {
  const command =
    input.trim().toLowerCase();

  if (command === "d") {
    console.log(
      "Closing socket..."
    );

    socket.disconnect();

    return;
  }

  if (command === "r") {
    console.log(
      "Connecting socket..."
    );

    socket.connect();

    return;
  }

  if (command === "a") {
    console.log(
      "Sending abandon..."
    );

    socket.emit(
      "leave-room"
    );

    return;
  }
});

socket.connect();