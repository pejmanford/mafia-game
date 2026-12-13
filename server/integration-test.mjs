/**
 * Network integration test: drives the real server over Socket.IO.
 * Reproduces the original blocker (start-game failure) and plays a full game.
 *
 * Run: node integration-test.mjs [port] [timingScale]
 */
import { io } from "socket.io-client";

const PORT = process.argv[2] ?? 3000;
const URL = `http://localhost:${PORT}`;

const log = (...args) => console.log(...args);
const fail = (message) => {
  console.error(`FAIL: ${message}`);
  process.exit(1);
};

function connectClient(name) {
  return new Promise((resolve, reject) => {
    const socket = io(URL, { transports: ["websocket"], forceNew: true });
    const playerId = `test-${name}-${Math.random().toString(36).slice(2, 8)}`;
    const client = {
      socket,
      playerId,
      name,
      roomCode: null,
      roomState: null,
      priv: null,
      phase: null,
      errors: [],
      acked: 0,
    };

    socket.on("connect", () => {
      socket.emit("join", { playerId, name });
    });

    socket.on("joined", (data) => {
      client.roomCode = data.roomCode ?? client.roomCode;
      resolve(client);
    });

    socket.on("room-state", (state) => {
      client.roomState = state;
      client.roomCode = state.code;
    });

    socket.on("private-state", (state) => {
      client.priv = state;
    });

    socket.on("phase", (info) => {
      client.phase = info;
    });

    socket.on("error-message", ({ message }) => {
      client.errors.push(message);
    });

    socket.on("action-ack", () => {
      client.acked += 1;
    });

    socket.on("connect_error", reject);
  });
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (predicate()) return;

    await wait(50);
  }

  fail(`timeout waiting for ${label}`);
}

const run = async () => {
  log(`→ connecting to ${URL}`);

  const host = await connectClient("میزبان");
  log(`✓ host joined (socket ${host.socket.id})`);

  host.socket.emit("create-room", { name: "میزبان" });
  await waitFor(() => host.roomState, 4000, "host room state");

  const code = host.roomState.code;
  log(`✓ room created: ${code}`);

  // --- 5 real clients + bots: 6 total so classic's 5-player floor is met
  const guests = [];

  for (let i = 1; i <= 3; i++) {
    const guest = await connectClient(`بازیکن${i}`);
    guest.socket.emit("join-room", { code });
    guests.push(guest);
    await waitFor(() => guest.roomState, 4000, `guest ${i} room state`);
  }

  log(`✓ 3 guests joined (${host.roomState.players.length} players)`);

  // Bots fill the table quickly.
  host.socket.emit("set-scenario", { scenarioId: "classic" });
  await waitFor(() => host.roomState.scenarioId === "classic", 4000, "scenario set");
  log("✓ scenario set: classic");

  for (let i = 0; i < 4; i++) {
    host.socket.emit("add-bot");
    await wait(120);
  }

  await waitFor(() => host.roomState.players.length >= 8, 5000, "8 players");
  log(`✓ bots added (${host.roomState.players.length} players)`);

  // Everyone ready.
  for (const client of [host, ...guests]) {
    client.socket.emit("set-ready", { ready: true });
  }

  await waitFor(
    () => host.roomState.players.every((p) => p.ready),
    5000,
    "all ready"
  );
  log("✓ all players ready");

  // --- the original blocker
  const errorsBefore = host.errors.length;
  host.socket.emit("start-game");

  await waitFor(
    () => host.roomState.phase !== "LOBBY" || host.errors.length > errorsBefore,
    6000,
    "game start"
  );

  if (host.errors.length > errorsBefore) {
    fail(`start-game error: ${host.errors.at(-1)}`);
  }

  if (host.roomState.phase === "LOBBY") {
    fail("game did not leave the lobby");
  }

  log(`✓ game started (phase ${host.roomState.phase}) — original blocker is fixed`);

  // Every participant must receive a private role.
  await waitFor(() => host.priv?.roleId, 5000, "host role");

  for (const guest of guests) {
    await waitFor(() => guest.priv?.roleId, 5000, `${guest.name} role`);
  }

  const roles = [
    [host.name, host.priv.roleName],
    ...guests.map((g) => [g.name, g.priv.roleName]),
  ];

  log(`✓ roles assigned: ${JSON.stringify(roles)}`);

  if (new Set(roles.map(([, role]) => role)).size === 1) {
    fail("every player got the same role");
  }

  // --- play the game to the end
  const clients = [host, ...guests];
  let phasesSeen = new Set();
  let gameOver = null;

  host.socket.on("game-over", (info) => {
    gameOver = info;
  });

  const trackPhase = setInterval(() => {
    phasesSeen.add(host.roomState?.game?.phase ?? host.roomState?.phase);
  }, 100);

  const deadline = Date.now() + 240_000;

  while (Date.now() < deadline && !gameOver) {
    const phase = host.roomState?.game?.phase;

    if (phase === "NIGHT") {
      for (const client of clients) {
        if (!client.priv?.canActNow || client.priv.actedTonight) continue;

        const targets = client.roomState.players.filter(
          (p) => p.alive && p.id !== client.playerId
        );
        const target = targets[Math.floor(Math.random() * targets.length)];

        if (target) {
          client.socket.emit("night-action", { targetId: target.id });
        }
      }
    } else if (phase === "VOTE") {
      for (const client of clients) {
        if (!client.priv?.roleId) continue;

        const already = client.priv.votedFor ?? [];
        const wanted = client.priv.multiVote ? 2 : 1;

        if (already.length >= wanted) continue;

        const targets = client.roomState.players.filter(
          (p) => p.alive && p.id !== client.playerId && !already.includes(p.id)
        );
        const target = targets[Math.floor(Math.random() * targets.length)];

        if (target) {
          client.socket.emit("vote", { targetId: target.id });
        }
      }
    }

    await wait(250);
  }

  clearInterval(trackPhase);

  if (!gameOver) {
    fail(`game did not finish; final room state: ${JSON.stringify(host.roomState?.game)}`);
  }

  log(`✓ game finished — winner: ${gameOver.winnerName}`);
  log(`  phases exercised: ${[...phasesSeen].filter(Boolean).join(" → ")}`);

  // --- return to lobby and start a second game (regression: GameManager reuse)
  host.socket.emit("return-to-lobby");
  await waitFor(() => host.roomState.phase === "LOBBY", 6000, "return to lobby");
  log("✓ returned to lobby");

  const secondStartErrors = host.errors.length;

  // Human players must re-ready after a return to lobby.
  for (const client of clients) {
    client.socket.emit("set-ready", { ready: true });
  }

  await waitFor(
    () => host.roomState.players.every((p) => p.ready),
    5000,
    "all ready for game 2"
  );

  host.socket.emit("start-game");
  await waitFor(
    () =>
      host.roomState.phase !== "LOBBY" ||
      host.errors.length > secondStartErrors,
    6000,
    "second game start"
  );

  if (host.roomState.phase === "LOBBY") {
    fail(`second start failed: ${host.errors.at(-1)}`);
  }

  log("✓ second game started in the same room");

  console.log("\nALL INTEGRATION CHECKS PASSED");

  for (const client of clients) client.socket.disconnect();
  process.exit(0);
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
