
import { io } from "socket.io-client";
import * as readline from "node:readline";

const playerId =
  process.argv[2] ?? "player-001";

const playerName =
  process.argv[3] ?? "Player 1";

let roomId: string | null = null;
let ready = false;

const socket = io(
  "http://localhost:3000"
);

const rl =
  readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

socket.on("connect", () => {
  console.log(
    `Connected: ${socket.id}`
  );

  console.log("");
  console.log("Commands:");
  console.log("C = create lobby");
  console.log("J = join lobby");
  console.log("Y = toggle ready");
  console.log("K = kick player");
  console.log("M = promote manager");
  console.log("U = remove manager");
  console.log("O = become observer");
  console.log("P = return to player");
  console.log("S = select scenario");
  console.log("G = start game");
  console.log("1 = submit kill");
  console.log("2 = submit heal");
  console.log("3 = submit investigate");
  console.log("A = leave room");
  console.log("X = disconnect");
  console.log("R = reconnect");
  console.log("");
});

socket.on(
  "lobby-created",
  (data) => {
    roomId = data.roomId;

    console.log("");
    console.log(
      "LOBBY CREATED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log(
      `Room ID: ${roomId}`
    );

    console.log("");
  }
);

socket.on(
  "room-joined",
  (data) => {
    roomId = data.roomId;

    console.log("");
    console.log(
      "ROOM JOINED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "player-state",
  (data) => {
    console.log("");
    console.log(
      "PLAYER STATE:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "room-state",
  (data) => {
    if (data?.roomId) {
      roomId = data.roomId;
    }

    console.log("");
    console.log(
      "ROOM STATE:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "player-ready-changed",
  (data) => {
    if (
      data?.playerId ===
      playerId
    ) {
      ready = data.ready;
    }

    console.log(
      "PLAYER READY CHANGED:"
    );

    console.dir(data, {
      depth: null,
    });
  }
);

socket.on(
  "scenario-changed",
  (data) => {
    console.log("");
    console.log(
      "SCENARIO CHANGED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "game-started",
  (data) => {
    console.log("");
    console.log(
      "GAME STARTED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "your-role",
  (data) => {
    console.log("");
    console.log(
      "YOUR ROLE:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "game-phase-changed",
  (data) => {
    console.log("");
    console.log(
      "GAME PHASE CHANGED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "player-kicked",
  (data) => {
    console.log("");
    console.log(
      "PLAYER KICKED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "kicked-from-room",
  (data) => {
    console.log("");
    console.log(
      "KICKED FROM ROOM:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "manager-promoted",
  (data) => {
    console.log(
      "MANAGER PROMOTED:"
    );

    console.dir(data, {
      depth: null,
    });
  }
);

socket.on(
  "manager-removed",
  (data) => {
    console.log(
      "MANAGER REMOVED:"
    );

    console.dir(data, {
      depth: null,
    });
  }
);

socket.on(
  "player-became-observer",
  (data) => {
    console.log(
      "PLAYER BECAME OBSERVER:"
    );

    console.dir(data, {
      depth: null,
    });
  }
);

socket.on(
  "observer-became-player",
  (data) => {
    console.log(
      "OBSERVER BECAME PLAYER:"
    );

    console.dir(data, {
      depth: null,
    });
  }
);

socket.on(
  "action-result",
  (data) => {
    console.log("");
    console.log(
      "ACTION RESULT:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "player-abandoned",
  (data) => {
    console.log("");
    console.log(
      "PLAYER ABANDONED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "returned-to-lobby",
  (data) => {
    console.log(
      "RETURNED TO LOBBY:"
    );

    console.dir(data, {
      depth: null,
    });
  }
);

socket.on(
  "room-returned-to-lobby",
  (data) => {
    console.log(
      "ROOM RETURNED TO LOBBY:"
    );

    console.dir(data, {
      depth: null,
    });
  }
);

socket.on(
  "room-left",
  (data) => {
    console.log(
      "ROOM LEFT:"
    );

    console.dir(data, {
      depth: null,
    });

    roomId = null;
  }
);

socket.on(
  "room-error",
  (data) => {
    console.log("");
    console.log(
      "ROOM ERROR:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);

socket.on(
  "game-finished",
  (data) => {
    console.log("");
    console.log(
      "GAME FINISHED:"
    );

    console.dir(data, {
      depth: null,
    });

    console.log("");
  }
);
socket.on(
  "phase-tick",
  (data) => {
    console.log(
      "PHASE TICK:",
      data.phaseId,
      data.remainingSeconds
    );
  }
);

socket.on(
  "phase-ended",
  (data) => {
    console.log("");
    console.log(
      "PHASE ENDED:"
    );
    console.dir(
      data,
      { depth: null }
    );
    console.log("");
  }
);

socket.on(
  "disconnect",
  (reason) => {
    console.log(
      "Disconnected:",
      reason
    );
  }
);

function send(
  event: string,
  data?: unknown
) {
  socket.emit(
    event,
    data
  );
}

function requireRoom() {
  if (!roomId) {
    console.log(
      "No room selected."
    );

    return false;
  }

  return true;
}

function readCommand(
  command: string
) {
  const value =
    command
      .trim()
      .toUpperCase();

  if (value === "C") {
    send(
      "create-lobby",
      {
        playerId,
        name: playerName,
      }
    );

    return;
  }

  if (value === "J") {
    rl.question(
      "Lobby code: ",
      (inputRoomId) => {
        const requestedRoomId =
          inputRoomId.trim();

        if (!requestedRoomId) {
          console.log(
            "Lobby code is required."
          );

          return;
        }

        send(
          "join-room",
          {
            roomId:
              requestedRoomId,
            playerId,
            name: playerName,
          }
        );
      }
    );

    return;
  }

  if (value === "Y") {
    if (!requireRoom()) {
      return;
    }

    ready = !ready;

    send(
      "set-ready",
      {
        roomId,
        ready,
      }
    );

    return;
  }

  if (value === "K") {
    if (!requireRoom()) {
      return;
    }

    rl.question(
      "Player ID: ",
      (targetPlayerId) => {
        const target =
          targetPlayerId.trim();

        if (!target) {
          console.log(
            "Player ID is required."
          );

          return;
        }

        send(
          "kick-player",
          {
            roomId,
            playerId: target,
          }
        );
      }
    );

    return;
  }

  if (value === "M") {
    if (!requireRoom()) {
      return;
    }

    rl.question(
      "Player ID: ",
      (targetPlayerId) => {
        const target =
          targetPlayerId.trim();

        if (!target) {
          console.log(
            "Player ID is required."
          );

          return;
        }

        send(
          "promote-manager",
          {
            roomId,
            playerId: target,
          }
        );
      }
    );

    return;
  }

  if (value === "U") {
    if (!requireRoom()) {
      return;
    }

    rl.question(
      "Player ID: ",
      (targetPlayerId) => {
        const target =
          targetPlayerId.trim();

        if (!target) {
          console.log(
            "Player ID is required."
          );

          return;
        }

        send(
          "remove-manager",
          {
            roomId,
            playerId: target,
          }
        );
      }
    );

    return;
  }

  if (value === "O") {
    if (!requireRoom()) {
      return;
    }

    send(
      "set-observer",
      {
        roomId,
        playerId,
      }
    );

    return;
  }

  if (value === "P") {
    if (!requireRoom()) {
      return;
    }

    send(
      "remove-observer",
      {
        roomId,
        playerId,
      }
    );

    return;
  }

  if (value === "S") {
    if (!requireRoom()) {
      return;
    }

    rl.question(
      "Scenario ID: ",
      (scenarioId) => {
        const id =
          scenarioId.trim();

        if (!id) {
          console.log(
            "Scenario ID is required."
          );

          return;
        }

        send(
          "set-scenario",
          {
            roomId,
            scenarioId: id,
          }
        );
      }
    );

    return;
  }

  if (value === "G") {
    if (!requireRoom()) {
      return;
    }

    send(
      "start-game",
      {
        roomId,
      }
    );

    return;
  }

  if (value === "1") {
    if (!requireRoom()) {
      return;
    }

    rl.question(
      "Target player ID: ",
      (targetPlayerId) => {
        const target =
          targetPlayerId.trim();

        if (!target) {
          console.log(
            "Target player ID is required."
          );

          return;
        }

        send(
          "submit-action",
          {
            actionId: "kill",
            targetPlayerId:
              target,
          }
        );
      }
    );

    return;
  }

  if (value === "2") {
    if (!requireRoom()) {
      return;
    }

    rl.question(
      "Target player ID: ",
      (targetPlayerId) => {
        const target =
          targetPlayerId.trim();

        if (!target) {
          console.log(
            "Target player ID is required."
          );

          return;
        }

        send(
          "submit-action",
          {
            actionId: "heal",
            targetPlayerId:
              target,
          }
        );
      }
    );

    return;
  }

  if (value === "3") {
    if (!requireRoom()) {
      return;
    }

    rl.question(
      "Target player ID: ",
      (targetPlayerId) => {
        const target =
          targetPlayerId.trim();

        if (!target) {
          console.log(
            "Target player ID is required."
          );

          return;
        }

        send(
          "submit-action",
          {
            actionId:
              "investigate",
            targetPlayerId:
              target,
          }
        );
      }
    );

    return;
  }

  if (value === "A") {
    send(
      "leave-room"
    );

    return;
  }

  if (value === "X") {
    socket.disconnect();

    return;
  }

  if (value === "R") {
    socket.connect();

    return;
  }

  console.log(
    "Unknown command"
  );
}

rl.on(
  "line",
  readCommand
);

