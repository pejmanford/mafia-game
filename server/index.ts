import { Server } from "socket.io";
import { ScenarioManager } from "./src/scenarios/scenario-manager";
import { RoomManager } from "./src/rooms/room-manager";
import { PlayerManager } from "./src/players/player-manager";
import type { GamePhase } from "./src/rooms/room";
import { GameEngine } from "./src/game/game-engine";
import { GameManager } from "./src/game/game-manager";
import type { ActionRequest } from "./src/game/action";

const io = new Server(3000, {
  cors: {
    origin: "*",
  },
});

const roomManager = new RoomManager();
const playerManager = new PlayerManager();
const gameManager =
  new GameManager();

const scenarioManager =
  new ScenarioManager();


const playerRooms = new Map<string, string>();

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
    status: player.status,
    ready: player.ready,
  };
}

function getRoomState(roomId: string) {
  const room = roomManager.getRoom(roomId);

  if (!room) {
    return null;
  }

  return {
    roomId: room.id,
    maxPlayers: room.maxPlayers,
    maxObservers: room.maxObservers,
    scenarioId: room.scenarioId,
    ownerId: room.ownerId,
    managers: room.managers,
    playerCount: room.players.length,
    observerCount: room.observers.length,
    lobbyPlayerCount: room.getLobbyPlayers().length,
    gamePlayerCount: room.getGamePlayers().length,
    abandonedPlayerCount: room.getAbandonedPlayers().length,
    readyPlayerCount:
      room.getLobbyPlayers().filter(
        (player) => player.ready
      ).length,
    allPlayersReady:
      room.areAllPlayersReady(),
    gamePhase: room.gamePhase,
    players: room.players.map(
  (player) => ({
    id: player.id,
    name: player.name,
    connected: player.connected,
    alive: player.alive,
    position: player.position,
    abandoned: player.abandoned,
    status: player.status,
    ready: player.ready,
  })
),
    observers:
  room.observers.map(
    (observer) => ({
      id: observer.id,
      name: observer.name,
      connected:
        observer.connected,
      status: observer.status,
    })
  ),
  };
}

function broadcastRoomState(roomId: string) {
  const roomState = getRoomState(roomId);

  if (!roomState) {
    return;
  }

  io.to(roomId).emit(
    "room-state",
    roomState
  );
}

function findPlayerBySocket(
  roomId: string,
  socketId: string
) {
  const room =
    roomManager.getRoom(roomId);

  if (!room) {
    return null;
  }

  for (const player of room.players) {
    if (player.socketId === socketId) {
      return player;
    }
  }

  for (const observer of room.observers) {
    if (observer.socketId === socketId) {
      return observer;
    }
  }

  return null;
}

function isIntroductionPhase(
  phase: GamePhase
) {
  return phase === "INTRODUCTION";
}

function isGamePhase(
  phase: GamePhase
) {
  return (
    phase === "DAY" ||
    phase === "NIGHT" ||
    phase === "VOTE" ||
    phase === "ACTION" ||
    phase === "SPECIAL"
  );
}

function returnRoomToLobby(
  roomId: string
) {
  const room =
    roomManager.getRoom(roomId);

  if (!room) {
    return;
  }

  room.returnAllPlayersToLobby();

  io.to(roomId).emit(
    "room-returned-to-lobby",
    {
      roomId,
      gamePhase: room.gamePhase,
    }
  );

  broadcastRoomState(roomId);

  console.log(
    `Room ${roomId} returned to lobby`
  );
}

io.on("connection", (socket) => {
  console.log(
    "Socket connected:",
    socket.id
  );
  socket.on(
  "submit-action",
  (data: ActionRequest) => {
    const playerId = socket.data.playerId;

    if (!playerId) {
      socket.emit("action-result", {
        status: "REJECTED",
        actionId: data?.actionId,
        playerId: "",
        targetPlayerId:
          data?.targetPlayerId,
        reason: "Player is not identified",
      });

      return;
    }

    const roomId = playerRooms.get(playerId);

    if (!roomId) {
      socket.emit("action-result", {
        status: "REJECTED",
        actionId: data?.actionId,
        playerId,
        targetPlayerId:
          data?.targetPlayerId,
        reason: "Player is not in a room",
      });

      return;
    }

    const room =
      roomManager.getRoom(roomId);

    if (!room) {
      socket.emit("action-result", {
        status: "REJECTED",
        actionId: data?.actionId,
        playerId,
        targetPlayerId:
          data?.targetPlayerId,
        reason: "Room not found",
      });

      return;
    }

    const engine =
      gameManager.getGame(roomId);

    if (!engine) {
      socket.emit("action-result", {
        status: "REJECTED",
        actionId: data?.actionId,
        playerId,
        targetPlayerId:
          data?.targetPlayerId,
        reason: "Game not found",
      });

      return;
    }

    const request: ActionRequest = {
      actionId: data?.actionId,
      playerId,
      targetPlayerId:
        data?.targetPlayerId,
    };

    const result =
      engine.submitAction(request);

    socket.emit(
      "action-result",
      result
    );
  }
);

  socket.on(
    "create-lobby",
    (data: {
      playerId: string;
      name: string;
    }) => {
      let player =
        playerManager.getPlayer(
          data.playerId
        );

      if (!player) {
        player =
          playerManager.createPlayer(
            data.playerId,
            data.name,
            socket.id
          );
      } else {
        player.reconnect(
          socket.id
        );
      }

      const existingRoomId =
        playerRooms.get(
          player.id
        );

      if (existingRoomId) {
        socket.emit(
          "room-error",
          "Player is already in a lobby"
        );

        return;
      }

      const room =
        roomManager.createRoom();

      room.addPlayer(player);

      playerRooms.set(
        player.id,
        room.id
      );

      socket.join(room.id);

      socket.emit(
        "lobby-created",
        {
          roomId: room.id,
          ownerId: room.ownerId,
        }
      );

      socket.emit(
        "room-joined",
        {
          roomId: room.id,
          playerId: player.id,
        }
      );

      socket.emit(
        "player-state",
        getPlayerState(player)
      );

      broadcastRoomState(
        room.id
      );

      console.log(
        `Lobby ${room.id} created by player ${player.id}`
      );
    }
  );

  socket.on(
    "join-room",
    (data: {
      playerId: string;
      name: string;
      roomId: string;
    }) => {
      const room =
        roomManager.getRoom(data.roomId);

      if (!room) {
        socket.emit(
          "room-error",
          "Room not found"
        );

        return;
      }

      let player =
        playerManager.getPlayer(
          data.playerId
        );

      if (!player) {
        if (
          room.players.length >=
          room.maxPlayers
        ) {
          socket.emit(
            "room-error",
            "Room is full"
          );

          return;
        }

        player =
          playerManager.createPlayer(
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
        const oldRoomId =
          playerRooms.get(
            player.id
          );

        if (
          oldRoomId &&
          oldRoomId !== room.id
        ) {
          socket.emit(
            "room-error",
            "Player is already in another room"
          );

          return;
        }

        if (
          player.status ===
          "ABANDONED"
        ) {
          socket.emit(
            "room-error",
            "Player has abandoned the game"
          );

          return;
        }

        const existingPlayer =
          room.getPlayer(
            player.id
          );

        if (!existingPlayer) {
          if (
            room.players.length >=
            room.maxPlayers
          ) {
            socket.emit(
              "room-error",
              "Room is full"
            );

            return;
          }

          room.addPlayer(player);
        }

        player.reconnect(
          socket.id
        );

        playerRooms.set(
          player.id,
          room.id
        );
      }

      socket.join(room.id);

      socket.emit(
        "room-joined",
        {
          roomId: room.id,
          playerId: player.id,
        }
      );

      socket.emit(
        "player-state",
        getPlayerState(player)
      );

      broadcastRoomState(
        room.id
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

  socket.on(
    "set-ready",
    (data: {
      roomId: string;
      ready: boolean;
    }) => {
      const room =
        roomManager.getRoom(
          data.roomId
        );

      if (!room) {
        socket.emit(
          "room-error",
          "Room not found"
        );

        return;
      }

      const player =
        findPlayerBySocket(
          room.id,
          socket.id
        );

      if (!player) {
        socket.emit(
          "room-error",
          "Player is not in this room"
        );

        return;
      }

      if (
        room.isObserver(player.id)
      ) {
        socket.emit(
          "room-error",
          "Observer cannot change ready state"
        );

        return;
      }

      if (
        room.gamePhase !==
        "LOBBY"
      ) {
        socket.emit(
          "room-error",
          "Ready can only be changed in lobby"
        );

        return;
      }

      const changed =
        player.setReady(
          data.ready
        );

      if (!changed) {
        socket.emit(
          "room-error",
          "Player cannot change ready state"
        );

        return;
      }

      io.to(room.id).emit(
        "player-ready-changed",
        {
          playerId: player.id,
          ready: player.ready,
        }
      );

      broadcastRoomState(
        room.id
      );

      console.log(
        `Player ${player.id} ready state changed to ${player.ready}`
      );
    }
  );

  socket.on(
    "kick-player",
    (data: {
      roomId: string;
      playerId: string;
    }) => {
      const room =
        roomManager.getRoom(
          data.roomId
        );

      if (!room) {
        socket.emit(
          "room-error",
          "Room not found"
        );

        return;
      }

      const requester =
        findPlayerBySocket(
          room.id,
          socket.id
        );

      if (!requester) {
        socket.emit(
          "room-error",
          "Player is not in this room"
        );

        return;
      }

      if (
        !room.isOwner(
          requester.id
        )
      ) {
        socket.emit(
          "room-error",
          "Only owner can kick players"
        );

        return;
      }

      if (
        requester.id ===
        data.playerId
      ) {
        socket.emit(
          "room-error",
          "Owner cannot kick himself"
        );

        return;
      }

      const target =
        room.getPlayer(
          data.playerId
        );

      if (!target) {
        socket.emit(
          "room-error",
          "Target player not found"
        );

        return;
      }

      const targetSocketId =
        target.socketId;

      const kicked =
        room.kickPlayer(
          target.id
        );

      if (!kicked) {
        socket.emit(
          "room-error",
          "Player cannot be kicked"
        );

        return;
      }

      playerRooms.delete(
        target.id
      );

      playerManager.deletePlayer(
        target.id
      );

      if (targetSocketId) {
        io.sockets.sockets
          .get(targetSocketId)
          ?.leave(room.id);

        io.to(targetSocketId).emit(
          "kicked-from-room",
          {
            roomId: room.id,
            playerId: target.id,
          }
        );
      }

      io.to(room.id).emit(
        "player-kicked",
        {
          playerId: target.id,
          roomId: room.id,
        }
      );

      broadcastRoomState(
        room.id
      );

      console.log(
        `Player ${target.id} was kicked from room ${room.id} by ${requester.id}`
      );
    }
  );

  socket.on(
  "promote-manager",
  (data: {
    roomId: string;
    playerId: string;
  }) => {
    const room =
      roomManager.getRoom(
        data.roomId
      );

    if (!room) {
      socket.emit(
        "room-error",
        "Room not found"
      );

      return;
    }

    const requester =
      findPlayerBySocket(
        room.id,
        socket.id
      );

    if (!requester) {
      socket.emit(
        "room-error",
        "Player is not in this room"
      );

      return;
    }

    if (
      !room.isOwner(
        requester.id
      )
    ) {
      socket.emit(
        "room-error",
        "Only owner can promote managers"
      );

      return;
    }

    if (
      room.isOwner(
        data.playerId
      )
    ) {
      socket.emit(
        "room-error",
        "Owner cannot be promoted to manager"
      );

      return;
    }

    const target =
      room.getPlayer(
        data.playerId
      );

    if (!target) {
      socket.emit(
        "room-error",
        "Target player not found"
      );

      return;
    }

    if (
      room.isObserver(
        target.id
      )
    ) {
      socket.emit(
        "room-error",
        "Observer cannot become manager"
      );

      return;
    }

    const promoted =
      room.addManager(
        target.id
      );

    if (!promoted) {
      socket.emit(
        "room-error",
        "Player cannot be promoted to manager"
      );

      return;
    }

    io.to(room.id).emit(
      "manager-promoted",
      {
        roomId: room.id,
        playerId: target.id,
      }
    );

    broadcastRoomState(
      room.id
    );

    console.log(
      `Player ${target.id} promoted to manager by ${requester.id}`
    );
  }
);

socket.on(
  "remove-manager",
  (data: {
    roomId: string;
    playerId: string;
  }) => {
    const room =
      roomManager.getRoom(
        data.roomId
      );

    if (!room) {
      socket.emit(
        "room-error",
        "Room not found"
      );

      return;
    }

    const requester =
      findPlayerBySocket(
        room.id,
        socket.id
      );

    if (!requester) {
      socket.emit(
        "room-error",
        "Player is not in this room"
      );

      return;
    }

    if (
      !room.isOwner(
        requester.id
      )
    ) {
      socket.emit(
        "room-error",
        "Only owner can remove managers"
      );

      return;
    }

    if (
      room.isOwner(
        data.playerId
      )
    ) {
      socket.emit(
        "room-error",
        "Owner cannot be removed from manager"
      );

      return;
    }

    const removed =
      room.removeManager(
        data.playerId
      );

    if (!removed) {
      socket.emit(
        "room-error",
        "Player is not a manager"
      );

      return;
    }

    io.to(room.id).emit(
      "manager-removed",
      {
        roomId: room.id,
        playerId: data.playerId,
      }
    );

    broadcastRoomState(
      room.id
    );

    console.log(
      `Player ${data.playerId} removed from managers by ${requester.id}`
    );
  }
);
socket.on(
  "set-observer",
  (data: {
    roomId: string;
    playerId: string;
  }) => {
    const room =
      roomManager.getRoom(
        data.roomId
      );

    if (!room) {
      socket.emit(
        "room-error",
        "Room not found"
      );

      return;
    }

    const requester =
      findPlayerBySocket(
        room.id,
        socket.id
      );

    if (!requester) {
      socket.emit(
        "room-error",
        "Player is not in this room"
      );

      return;
    }

    if (!room.isOwner(requester.id)) {
      socket.emit(
        "room-error",
        "Only owner can set observers"
      );

      return;
    }

    const target =
      room.getPlayer(
        data.playerId
      );

    if (!target) {
      socket.emit(
        "room-error",
        "Target player not found"
      );

      return;
    }

    const observer =
      room.convertPlayerToObserver(
        target.id
      );

    if (!observer) {
      socket.emit(
        "room-error",
        "Player cannot become observer"
      );

      return;
    }

    io.to(room.id).emit(
      "player-became-observer",
      {
        roomId: room.id,
        playerId: observer.id,
      }
    );

    broadcastRoomState(
      room.id
    );
  }
);

socket.on(
  "remove-observer",
  (data: {
    roomId: string;
    playerId: string;
  }) => {
    const room =
      roomManager.getRoom(
        data.roomId
      );

    if (!room) {
      socket.emit(
        "room-error",
        "Room not found"
      );

      return;
    }

    const requester =
      findPlayerBySocket(
        room.id,
        socket.id
      );

    if (!requester) {
      socket.emit(
        "room-error",
        "Player is not in this room"
      );

      return;
    }

    if (!room.isOwner(requester.id)) {
      socket.emit(
        "room-error",
        "Only owner can remove observers"
      );

      return;
    }

    const player =
      room.convertObserverToPlayer(
        data.playerId
      );

    if (!player) {
      socket.emit(
        "room-error",
        "Observer cannot return to players"
      );

      return;
    }

    io.to(room.id).emit(
      "observer-became-player",
      {
        roomId: room.id,
        playerId: player.id,
      }
    );

    broadcastRoomState(
      room.id
    );
  }
);

  socket.on(
  "set-scenario",
  (data: {
    roomId: string;
    scenarioId: string;
  }) => {
    const room =
      roomManager.getRoom(
        data.roomId
      );

    if (!room) {
      socket.emit(
        "room-error",
        "Room not found"
      );

      return;
    }

    const requester =
      findPlayerBySocket(
        room.id,
        socket.id
      );

    if (!requester) {
      socket.emit(
        "room-error",
        "Player is not in this room"
      );

      return;
    }

    if (!room.isOwner(requester.id)) {
      socket.emit(
        "room-error",
        "Only owner can change scenario"
      );

      return;
    }

    if (
      room.gamePhase !==
      "LOBBY"
    ) {
      socket.emit(
        "room-error",
        "Scenario can only be changed in lobby"
      );

      return;
    }

    const scenario =
      scenarioManager.getScenario(
        data.scenarioId
      );

    if (!scenario) {
      socket.emit(
        "room-error",
        "Scenario not found"
      );

      return;
    }

    const playerCount =
      room.getLobbyPlayers().length;

    if (
      playerCount <
        scenario.minPlayers ||
      playerCount >
        scenario.maxPlayers
    ) {
      socket.emit(
        "room-error",
        {
          message:
            "Player count is not valid for this scenario",
          minPlayers:
            scenario.minPlayers,
          maxPlayers:
            scenario.maxPlayers,
          currentPlayers:
            playerCount,
        }
      );

      return;
    }

    room.scenarioId =
      scenario.id;

    for (
      const player of room.players
    ) {
      player.ready = false;
    }

    io.to(room.id).emit(
      "scenario-changed",
      {
        roomId: room.id,
        scenarioId:
          scenario.id,
        scenarioName:
          scenario.name,
      }
    );

    broadcastRoomState(
      room.id
    );

    console.log(
      `Room ${room.id} scenario changed to ${scenario.id}`
    );
  }
);

  socket.on(
  "start-game",
  (data: {
    roomId: string;
  }) => {
    const room =
      roomManager.getRoom(
        data.roomId
      );

    if (!room) {
      socket.emit(
        "room-error",
        "Room not found"
      );

      return;
    }

    const requester =
      findPlayerBySocket(
        room.id,
        socket.id
      );

    if (!requester) {
      socket.emit(
        "room-error",
        "Player is not in this room"
      );

      return;
    }

    if (
      !room.isLobbyManager(
        requester.id
      )
    ) {
      socket.emit(
        "room-error",
        "Only owner or manager can start the game"
      );

      return;
    }

    if (
      room.gamePhase !==
      "LOBBY"
    ) {
      socket.emit(
        "room-error",
        "Game has already started"
      );

      return;
    }

    if (!room.scenarioId) {
      socket.emit(
        "room-error",
        "No scenario selected"
      );

      return;
    }

    const scenario =
      scenarioManager.getScenario(
        room.scenarioId
      );

    if (!scenario) {
      socket.emit(
        "room-error",
        "Scenario not found"
      );

      return;
    }

    if (
      !room.areAllPlayersReady()
    ) {
      const notReadyPlayers =
        room.getNotReadyPlayers();

      socket.emit(
        "room-error",
        {
          message:
            "Not all players are ready",
          players:
            notReadyPlayers.map(
              (player) => ({
                id: player.id,
                name: player.name,
              })
            ),
        }
      );

      return;
    }

    const engine =
  gameManager.createGame(
    room,
    scenario,
    {
      onPhaseStart: (
        phase
      ) => {
        io.to(room.id).emit(
          "game-phase-changed",
          {
            roomId: room.id,
            phaseId: phase.id,
            phaseType: phase.type,
            phaseName: phase.name,
            durationSeconds:
              phase.durationSeconds,
            allowedActions:
              phase.allowedActions ?? [],
          }
        );

        broadcastRoomState(
          room.id
        );

        console.log(
          `Room ${room.id} phase started: ${phase.id}`
        );
      },

      onPhaseTick: (
        phase,
        remainingSeconds
      ) => {
        io.to(room.id).emit(
          "phase-tick",
          {
            roomId: room.id,
            phaseId: phase.id,
            remainingSeconds,
          }
        );
      },

      onPhaseEnd: (
        phase
      ) => {
        io.to(room.id).emit(
          "phase-ended",
          {
            roomId: room.id,
            phaseId: phase.id,
            phaseType: phase.type,
          }
        );
      },

      onGameFinish: () => {
        io.to(room.id).emit(
          "game-finished",
          {
            roomId: room.id,
          }
        );

        broadcastRoomState(
          room.id
        );

        console.log(
          `Game finished in room ${room.id}`
        );
      },
    }
  );

if (!engine) {
  socket.emit(
    "room-error",
    "Game already exists"
  );

  return;
}

    const assignments =
      engine.start();

    if (!assignments) {
      socket.emit(
        "room-error",
        "Game could not be started"
      );

      return;
    }

    io.to(room.id).emit(
      "game-started",
      {
        roomId: room.id,
        scenarioId:
          scenario.id,
        gamePhase:
          room.gamePhase,
      }
    );

    for (
  const assignment of assignments
) {
  const player =
    room.getPlayer(
      assignment.playerId
    );

  if (!player) {
    continue;
  }

  if (!player.socketId) {
    continue;
  }

  io.to(
    player.socketId
  ).emit(
    "your-role",
    {
      playerId:
        player.id,
      role:
        assignment.role.id,
      team:
        assignment.role.team,
      roleName:
        assignment.role.name,
    }
  );
}

    broadcastRoomState(
      room.id
    );

    console.log(
      `Game started in room ${room.id} with scenario ${scenario.id}`
    );
  }
);

  socket.on(
    "set-game-phase",
    (data: {
      roomId: string;
      phase: GamePhase;
    }) => {
      const room =
        roomManager.getRoom(
          data.roomId
        );

      if (!room) {
        socket.emit(
          "room-error",
          "Room not found"
        );

        return;
      }

      room.setPhase(
        data.phase
      );

      io.to(room.id).emit(
        "game-phase-changed",
        {
          roomId: room.id,
          gamePhase:
            room.gamePhase,
        }
      );

      broadcastRoomState(
        room.id
      );

      console.log(
        `Room ${room.id} phase changed to ${room.gamePhase}`
      );
    }
  );

  socket.on(
    "leave-room",
    () => {
      for (
        const [
          playerId,
          roomId
        ] of playerRooms
      ) {
        const player =
          playerManager.getPlayer(
            playerId
          );

        if (
          !player ||
          player.socketId !== socket.id
        ) {
          continue;
        }

        const room =
          roomManager.getRoom(
            roomId
          );

        if (!room) {
          break;
        }

        if (
          isIntroductionPhase(
            room.gamePhase
          )
        ) {
          returnRoomToLobby(
            roomId
          );

          socket.emit(
            "returned-to-lobby",
            {
              roomId,
            }
          );

          break;
        }

        if (
          isGamePhase(
            room.gamePhase
          )
        ) {
          player.abandon();

          socket.emit(
            "player-abandoned",
            {
              playerId,
              roomId,
            }
          );

          socket.to(roomId).emit(
            "player-abandoned",
            {
              playerId,
              roomId
            }
          );

          broadcastRoomState(
            roomId
          );

          console.log(
            `Player ${playerId} abandoned the game`
          );

          break;
        }

        room.removePlayer(
          playerId
        );

        player.abandon();

        socket.emit(
          "room-left",
          {
            roomId,
            playerId,
          }
        );

        playerManager.deletePlayer(
          playerId
        );

        playerRooms.delete(
          playerId
        );

        broadcastRoomState(
          roomId
        );

        console.log(
          `Player ${playerId} left room ${roomId}`
        );

        break;
      }
    }
  );

  socket.on(
    "disconnect",
    () => {
      for (
        const [
          playerId,
          roomId
        ] of playerRooms
      ) {
        const player =
          playerManager.getPlayer(
            playerId
          );

        if (
          !player ||
          player.socketId !== socket.id
        ) {
          continue;
        }

        const room =
          roomManager.getRoom(
            roomId
          );

        if (!room) {
          break;
        }

        player.disconnect();

        socket.to(roomId).emit(
          "player-disconnected",
          {
            playerId,
            roomId
          }
        );

        broadcastRoomState(
          roomId
        );

        console.log(
          `Player ${playerId} disconnected from room ${roomId}`
        );

        if (
          player.reconnectTimer
        ) {
          clearTimeout(
            player.reconnectTimer
          );
        }

        player.reconnectTimer =
          setTimeout(
            () => {
              const currentPlayer =
                playerManager.getPlayer(
                  playerId
                );

              if (
                !currentPlayer ||
                currentPlayer.connected
              ) {
                return;
              }

              const currentRoom =
                roomManager.getRoom(
                  roomId
                );

              if (!currentRoom) {
                return;
              }

              if (
                isIntroductionPhase(
                  currentRoom.gamePhase
                )
              ) {
                returnRoomToLobby(
                  roomId
                );

                console.log(
                  `Room ${roomId} returned to lobby after player ${playerId} disconnected`
                );

                return;
              }

              if (
                isGamePhase(
                  currentRoom.gamePhase
                )
              ) {
                currentPlayer.abandon();

                io.to(roomId).emit(
                  "player-abandoned",
                  {
                    playerId,
                    roomId
                  }
                );

                broadcastRoomState(
                  roomId
                );

                console.log(
                  `Player ${playerId} abandoned game after 60 seconds`
                );

                return;
              }

              currentRoom.removePlayer(
                playerId
              );

              playerManager.deletePlayer(
                playerId
              );

              playerRooms.delete(
                playerId
              );

              broadcastRoomState(
                roomId
              );

              console.log(
                `Player ${playerId} removed after 60 seconds`
              );
            },
            60_000
          );

        break;
      }
    }
  );
  socket.on(
  "finish-game",
  (data: {
    roomId: string;
  }) => {
    const room =
      roomManager.getRoom(
        data.roomId
      );

    if (!room) {
      socket.emit(
        "room-error",
        "Room not found"
      );

      return;
    }

    const player =
      findPlayerBySocket(
        room.id,
        socket.id
      );

    if (!player) {
      socket.emit(
        "room-error",
        "Player is not in this room"
      );

      return;
    }

    if (
      !room.isOwner(
        player.id
      )
    ) {
      socket.emit(
        "room-error",
        "Only owner can finish the game"
      );

      return;
    }

    const finished =
      gameManager.finishGame(
        room.id
      );

    if (!finished) {
      socket.emit(
        "room-error",
        "Game not found"
      );

      return;
    }

    io.to(room.id).emit(
      "game-finished",
      {
        roomId: room.id,
      }
    );

    broadcastRoomState(
      room.id
    );
  }
);
});