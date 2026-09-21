import { io } from "socket.io-client";
import readline from "node:readline";

const playerId =
  process.argv[2] ?? "player-001";

const playerName =
  process.argv[3] ?? "Test Player";

let currentRoomId: string | null = null;
let isReady = false;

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

  console.log("");

  console.log("Commands:");
  console.log("C = create lobby");
  console.log("J = join lobby");
  console.log("Y = toggle ready");
  console.log("K = kick player");
  console.log("M = promote manager");
  console.log("U = remove manager");
  console.log("S = start game");
  console.log("D = introduction day");
  console.log("N = introduction night");
  console.log("1 = day 1");
  console.log("2 = night 1");
  console.log("3 = day 2");
  console.log("A = abandon");
  console.log("X = disconnect");
  console.log("R = reconnect");

  console.log("");
});

socket.on(
  "lobby-created",
  (data) => {
    currentRoomId =
      data.roomId;

    isReady = false;

    console.log("");
    console.log(
      "LOBBY CREATED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );

    console.log("");

    console.log(
      "Lobby Code:",
      data.roomId
    );
  }
);

socket.on(
  "room-joined",
  (data) => {
    currentRoomId =
      data.roomId;

    isReady = false;

    console.log(
      "Room joined:",
      data
    );
  }
);

socket.on(
  "player-state",
  (data) => {
    isReady =
      data.ready ?? false;

    console.log(
      "PLAYER STATE:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "room-state",
  (data) => {
    const me =
      data.players?.find(
        (player: {
          id: string;
          ready: boolean;
        }) =>
          player.id === playerId
      );

    if (me) {
      isReady =
        me.ready ?? false;
    }

    console.log(
      "ROOM STATE:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "player-ready-changed",
  (data) => {
    console.log(
      "PLAYER READY CHANGED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "manager-promoted",
  (data) => {
    console.log(
      "MANAGER PROMOTED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "manager-removed",
  (data) => {
    console.log(
      "MANAGER REMOVED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "kicked-from-room",
  (data) => {
    console.log(
      "KICKED FROM ROOM:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );

    currentRoomId = null;
    isReady = false;
  }
);

socket.on(
  "player-kicked",
  (data) => {
    console.log(
      "PLAYER KICKED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "game-started",
  (data) => {
    console.log(
      "GAME STARTED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "game-phase-changed",
  (data) => {
    console.log(
      "GAME PHASE CHANGED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "returned-to-lobby",
  (data) => {
    console.log(
      "YOU RETURNED TO LOBBY:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "room-returned-to-lobby",
  (data) => {
    console.log(
      "ROOM RETURNED TO LOBBY:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "player-abandoned",
  (data) => {
    console.log(
      "PLAYER ABANDONED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "player-disconnected",
  (data) => {
    console.log(
      "PLAYER DISCONNECTED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "player-reconnected",
  (data) => {
    console.log(
      "PLAYER RECONNECTED:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "room-left",
  (data) => {
    console.log(
      "ROOM LEFT:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
  }
);

socket.on(
  "room-error",
  (data) => {
    console.log(
      "ROOM ERROR:"
    );

    console.dir(
      data,
      {
        depth: null,
      }
    );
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

rl.on(
  "line",
  (input) => {
    const command =
      input.trim().toLowerCase();

    if (command === "c") {
      socket.emit(
        "create-lobby",
        {
          playerId,
          name: playerName,
        }
      );

      return;
    }

    if (command === "j") {
      rl.question(
        "Lobby Code: ",
        (roomId) => {
          currentRoomId =
            roomId.trim();

          isReady = false;

          socket.emit(
            "join-room",
            {
              playerId,
              name: playerName,
              roomId:
                currentRoomId,
            }
          );
        }
      );

      return;
    }

    if (command === "y") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      isReady =
        !isReady;

      socket.emit(
        "set-ready",
        {
          roomId:
            currentRoomId,
          ready:
            isReady,
        }
      );

      console.log(
        `Ready: ${isReady}`
      );

      return;
    }

    if (command === "k") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      rl.question(
        "Player ID to kick: ",
        (targetPlayerId) => {
          socket.emit(
            "kick-player",
            {
              roomId:
                currentRoomId,
              playerId:
                targetPlayerId.trim(),
            }
          );
        }
      );

      return;
    }

    if (command === "m") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      rl.question(
        "Player ID to promote: ",
        (targetPlayerId) => {
          socket.emit(
            "promote-manager",
            {
              roomId:
                currentRoomId,
              playerId:
                targetPlayerId.trim(),
            }
          );
        }
      );

      return;
    }

    if (command === "u") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      rl.question(
        "Manager ID to remove: ",
        (targetPlayerId) => {
          socket.emit(
            "remove-manager",
            {
              roomId:
                currentRoomId,
              playerId:
                targetPlayerId.trim(),
            }
          );
        }
      );

      return;
    }

    if (command === "s") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      socket.emit(
        "start-game",
        {
          roomId:
            currentRoomId,
        }
      );

      return;
    }

    if (command === "d") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      socket.emit(
        "set-game-phase",
        {
          roomId:
            currentRoomId,
          phase:
            "INTRODUCTION_DAY",
        }
      );

      return;
    }

    if (command === "n") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      socket.emit(
        "set-game-phase",
        {
          roomId:
            currentRoomId,
          phase:
            "INTRODUCTION_NIGHT",
        }
      );

      return;
    }

    if (command === "1") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      socket.emit(
        "set-game-phase",
        {
          roomId:
            currentRoomId,
          phase:
            "DAY_1",
        }
      );

      return;
    }

    if (command === "2") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      socket.emit(
        "set-game-phase",
        {
          roomId:
            currentRoomId,
          phase:
            "NIGHT_1",
        }
      );

      return;
    }

    if (command === "3") {
      if (!currentRoomId) {
        console.log(
          "You are not in a lobby"
        );

        return;
      }

      socket.emit(
        "set-game-phase",
        {
          roomId:
            currentRoomId,
          phase:
            "DAY_2",
        }
      );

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

    if (command === "x") {
      console.log(
        "Disconnecting..."
      );

      socket.disconnect();

      return;
    }

    if (command === "r") {
      console.log(
        "Reconnecting..."
      );

      socket.connect();

      return;
    }
  }
);

socket.connect();