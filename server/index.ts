import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Server, type Socket } from "socket.io";
import { ScenarioManager } from "./src/scenarios/scenario-manager.ts";
import { RoomManager } from "./src/rooms/room-manager.ts";
import { PlayerManager } from "./src/players/player-manager.ts";
import { GameEngine } from "./src/game/game-engine.ts";
import { getRole } from "./src/game/role-definitions.ts";
import type { Room } from "./src/rooms/room.ts";
import type { Player } from "./src/players/player.ts";
import {
  buildPrivateSnapshot,
  buildRoomSnapshot,
} from "./src/server/snapshots.ts";

const PORT = Number(process.env.PORT ?? 3000);
/** Compresses every phase duration; automated tests use a small value. */
const PHASE_SCALE = Number(process.env.PHASE_SCALE ?? 1);
const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, "public");

const scenarioManager = new ScenarioManager();
const roomManager = new RoomManager();
const playerManager = new PlayerManager();
const engines = new Map<string, GameEngine>();
const chatHistory = new Map<string, { from: string; name: string; text: string; at: number }[]>();
const playerRoom = new Map<string, string>();

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const http = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  let pathname = url.pathname === "/" ? "/index.html" : url.pathname;

  // Keep path traversal out of the static root.
  const safePath = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  let filePath = join(PUBLIC_DIR, safePath);

  if (!existsSync(filePath)) {
    filePath = join(PUBLIC_DIR, "index.html");
  }

  try {
    const body = await readFile(filePath);

    res.writeHead(200, {
      "Content-Type": MIME[extname(filePath)] ?? "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("not found");
  }
});

const io = new Server(http, {
  cors: { origin: "*" },
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

// ------------------------------------------------------------------ helpers

function roomOf(socket: Socket): Room | null {
  const code = socket.data.roomCode as string | undefined;

  if (!code) return null;

  return roomManager.getRoom(code) ?? null;
}

function me(socket: Socket): Player | null {
  const room = roomOf(socket);
  const playerId = socket.data.playerId as string | undefined;

  if (!room || !playerId) return null;

  return room.getPlayer(playerId) ?? null;
}

function fail(socket: Socket, message: string): void {
  socket.emit("error-message", { message });
}

function roomSnapshot(room: Room) {
  return buildRoomSnapshot(room, engines.get(room.code) ?? null, scenarioManager);
}

function pushRoom(room: Room): void {
  io.to(room.code).emit("room-state", roomSnapshot(room));
}

function pushPrivate(player: Player, room: Room): void {
  const engine = engines.get(room.code);

  if (!engine || !player.socketId) return;

  io.to(player.socketId).emit(
    "private-state",
    buildPrivateSnapshot(player.id, room, engine)
  );
}

function pushAllPrivate(room: Room): void {
  const engine = engines.get(room.code);

  if (!engine) return;

  for (const player of room.players) {
    pushPrivate(player, room);
  }
}

function log(room: Room, text: string, kind = "system"): void {
  io.to(room.code).emit("log", { text, kind, at: Date.now() });
}

/** Bots never block the lobby; they are always ready. */
function readyBots(room: Room): void {
  for (const player of room.players) {
    if (player.isBot) player.ready = true;
  }
}

function systemChat(room: Room, text: string): void {
  io.to(room.code).emit("chat", {
    from: "system",
    name: "گرداننده",
    text,
    kind: "system",
    at: Date.now(),
  });
}

// ------------------------------------------------------------ game wiring

function createEngine(room: Room, timingScale = 1): GameEngine {
  const scenario = room.scenarioId
    ? scenarioManager.getScenario(room.scenarioId)
    : undefined;

  if (!scenario) throw new Error("سناریو انتخاب نشده است.");

  const engine = new GameEngine(
    room,
    scenario,
    {
      onPhaseStart: (info) => {
        io.to(room.code).emit("phase", {
          phase: info.phase,
          label: info.label,
          seconds: info.seconds,
          roundNumber: info.roundNumber,
        });

        if (info.phase === "ROLE_REVEAL") {
          log(room, "نقش‌ها پخش شد. کارت نقش خود را ببینید.");
        } else if (info.phase === "MEETING_DAY") {
          log(
            room,
            "روز معارفه آغاز شد. هر بازیکن به نوبت خودش را معرفی می‌کند."
          );
        } else if (info.phase === "MEETING_NIGHT") {
          log(
            room,
            "شب معارفه آغاز شد. مافیا چشم باز می‌کند و هم‌تیمی‌ها را می‌شناسد."
          );
        } else if (info.phase === "NIGHT") {
          log(room, `${info.label} آغاز شد. اقدام‌های شبانه را ثبت کنید.`);
        } else if (info.phase === "DAY") {
          log(room, `${info.label} آغاز شد. به نوبت صحبت کنید.`);
        } else if (info.phase === "VOTE") {
          log(room, `${info.label} آغاز شد. به نوبت رأی بدهید.`);
        }

        pushRoom(room);
        pushAllPrivate(room);

        // Bots: night actions when the night opens, votes when voting opens.
        if (info.phase === "NIGHT") {
          const current = engines.get(room.code);

          if (current) {
            setTimeout(() => {
              runBotNight(room, current);
              pushAllPrivate(room);
            }, Math.min(2_500, info.seconds * 400));
          }
        } else if (info.phase === "VOTE") {
          const current = engines.get(room.code);

          if (current) {
            setTimeout(() => {
              scheduleBotVotes(room, current, info.seconds);
            }, Math.min(2_500, info.seconds * 400));
          }
        }
      },

      onTurn: (info) => {
        io.to(room.code).emit("turn", info);
        pushRoom(room);
        pushAllPrivate(room);
      },

      onPhaseTick: (remaining) => {
        io.to(room.code).emit("tick", {
          remainingSeconds: remaining,
          totalSeconds: engines.get(room.code)?.phaseSeconds ?? 0,
        });
      },

      onNightResult: (summary) => {
        io.to(room.code).emit("night-result", summary);

        if (summary.killed.length === 0) {
          log(room, summary.saved ? "شب آرامی بود؛ درمان موفق بود." : "امشب کسی کشته نشد.");
        } else {
          for (const victim of summary.killed) {
            log(room, `${victim.name} (${victim.roleName}) کشته شد. علت: ${victim.cause}`);
          }
        }
      },

      onVoteResult: (result) => {
        io.to(room.code).emit("vote-result", result);

        if (result.tie) {
          log(room, "آراء مساوی شد؛ کسی اخراج نشد.");
        } else if (result.eliminatedName) {
          log(
            room,
            `${result.eliminatedName} با اکثریت آراء از بازی خارج شد.`
          );
        } else {
          log(room, "هیچ رأی معتبری ثبت نشد.");
        }
      },

      onGameOver: (info) => {
        io.to(room.code).emit("game-over", info);
        log(room, `بازی تمام شد. برنده: ${info.winnerName || "بدون برنده"}`);

        const roster = room.players.map((player) => ({
          id: player.id,
          name: player.name,
          roleName: player.roleId
            ? getRole(player.roleId)?.name ?? player.roleId
            : null,
          team: player.team,
          alive: player.alive,
        }));

        io.to(room.code).emit("game-roster", roster);
        pushRoom(room);
        pushAllPrivate(room);
      },
    },
    timingScale
  );

  engines.set(room.code, engine);

  return engine;
}

// ------------------------------------------------------------- bot support

function pickRandom<T>(items: T[]): T | undefined {
  if (items.length === 0) return undefined;

  return items[Math.floor(Math.random() * items.length)];
}

function runBotNight(room: Room, engine: GameEngine): void {
  if (engine.phase !== "NIGHT") return;

  for (const bot of room.players.filter((player) => player.isBot && player.alive)) {
    if (!engine.canActAtNight(bot)) continue;

    const role = bot.roleId;
    const others = room.getAlivePlayers().filter((player) => player.id !== bot.id);

    if (role === "doctor") {
      // Doctor prefers saving self or a random living player.
      const target = pickRandom(others) ?? bot;
      engine.submitNightAction(bot.id, target.id);
    } else if (role === "detective" || role === "sherlock") {
      const target = pickRandom(others);

      if (target) engine.submitNightAction(bot.id, target.id);
    } else if (role === "commando") {
      // Commando shoots someone outside the citizen team, or abstains.
      const enemy = pickRandom(others.filter((player) => player.team !== "CITIZEN"));

      if (enemy) engine.submitNightAction(bot.id, enemy.id);
    } else if (role === "godfather" || role === "mafia" || role === "capo") {
      const target = pickRandom(others.filter((player) => player.team !== "MAFIA"));

      if (target) engine.submitNightAction(bot.id, target.id);
    }
  }

  pushAllPrivate(room);
}

/**
 * Bots vote one by one so each sees the previous tallies, and they honour the
 * turn order: a bot only votes once it is actually its turn.
 */
function scheduleBotVotes(
  room: Room,
  engine: GameEngine,
  totalSeconds: number
): void {
  const order = engine.getCurrentTurn().order;
  const bots = order
    .map((id) => room.getPlayer(id))
    .filter((player): player is Player => Boolean(player?.isBot && player.alive));

  if (bots.length === 0) return;

  const perTurn = Math.max(
    400,
    Math.min(1_500, (totalSeconds * 1000) / Math.max(1, order.length))
  );

  const step = () => {
    if (engine.phase !== "VOTE") return;

    const waiting = bots.find((bot) => !engine.hasVoted(bot.id));

    if (!waiting) return;

    castBotVote(room, engine, waiting);
    pushAllPrivate(room);

    setTimeout(step, perTurn);
  };

  setTimeout(step, Math.min(1_200, perTurn));
}

function castBotVote(room: Room, engine: GameEngine, bot: Player): void {
  const tally = engine.getVoteTally();
  let leadingId: string | null = null;
  let leadingCount = 0;

  for (const [targetId, count] of tally) {
    if (count > leadingCount) {
      leadingCount = count;
      leadingId = targetId;
    }
  }

  const others = room.getAlivePlayers().filter((player) => player.id !== bot.id);
  const townPool =
    bot.team === "MAFIA"
      ? others.filter((player) => player.team !== "MAFIA")
      : others;
  const pool = townPool.length > 0 ? townPool : others;

  if (pool.length === 0) return;

  // In multi-vote scenarios a bot casts two votes: its strongest read plus the
  // current bandwagon (or a second random pick when neither applies).
  const votesToCast = engine.scenario.multiVote ? 2 : 1;
  const chosen: Player[] = [];

  // An investigation result is decisive.
  if (bot.team === "CITIZEN") {
    const suspected = pool.find((player) =>
      bot.notes.some(
        (note) => note.includes(player.name) && note.includes("مافیا")
      )
    );

    if (suspected) chosen.push(suspected);
  }

  // Bandwagon: pile onto the current leader once a case has formed.
  if (
    bot.team === "CITIZEN" &&
    leadingId &&
    leadingCount >= 2 &&
    !chosen.some((player) => player.id === leadingId)
  ) {
    const leader = pool.find((player) => player.id === leadingId);

    if (leader) chosen.push(leader);
  }

  // Mafia rescues a bandwagoned teammate by voting a citizen instead.
  if (bot.team === "MAFIA" && leadingId) {
    const leader = room.getPlayer(leadingId);

    if (leader?.team === "MAFIA") {
      const alternative = townPool.filter((player) => player.team !== "MAFIA");

      if (alternative.length > 0) chosen.push(pickRandom(alternative)!);
    }
  }

  while (chosen.length < votesToCast) {
    const candidate = pickRandom(
      pool.filter((player) => !chosen.some((pick) => pick.id === player.id))
    );

    if (!candidate) break;

    chosen.push(candidate);
  }

  for (const target of chosen) {
    engine.submitVote(bot.id, target.id);
  }
}

// ----------------------------------------------------------------- sockets

io.on("connection", (socket) => {
  socket.emit("scenarios", scenarioManager.listSummaries());

  socket.on("join", ({ playerId, name }: { playerId?: string; name?: string }) => {
    const id = typeof playerId === "string" ? playerId.slice(0, 64) : "";
    const displayName = (typeof name === "string" ? name.trim() : "").slice(0, 24);

    if (!id || !displayName) {
      fail(socket, "شناسه و نام بازیکن الزامی است.");

      return;
    }

    let player = playerManager.getPlayer(id);

    if (!player) {
      player = playerManager.createPlayer(id, displayName, socket.id);
    } else {
      player.name = displayName;
      player.reconnect(socket.id);

      const existingRoomCode = playerRoom.get(id);

      if (existingRoomCode) {
        const existingRoom = roomManager.getRoom(existingRoomCode);

        if (existingRoom) {
          socket.data.roomCode = existingRoom.code;
          socket.data.playerId = id;
          socket.join(existingRoom.code);

          socket.emit("joined", {
            playerId: id,
            roomCode: existingRoom.code,
            reconnected: true,
          });

          pushRoom(existingRoom);
          pushAllPrivate(existingRoom);

          return;
        }
      }
    }

    socket.data.playerId = id;

    socket.emit("joined", { playerId: id, roomCode: null, reconnected: false });
  });

  socket.on("create-room", ({ name }: { name?: string }) => {
    const playerId = socket.data.playerId as string | undefined;

    if (!playerId) {
      fail(socket, "اول وارد شوید.");

      return;
    }

    const player = playerManager.getPlayer(playerId);

    if (!player) {
      fail(socket, "بازیکن یافت نشد.");

      return;
    }

    if (playerRoom.has(playerId)) {
      fail(socket, "شما هم‌اکنون در یک اتاق هستید.");

      return;
    }

    if (typeof name === "string" && name.trim()) {
      player.name = name.trim().slice(0, 24);
    }

    const room = roomManager.createRoom();

    room.addPlayer(player);
    playerRoom.set(playerId, room.code);
    socket.data.roomCode = room.code;
    socket.join(room.code);

    socket.emit("joined", { playerId, roomCode: room.code, reconnected: false });
    pushRoom(room);

    return;
  });

  socket.on("join-room", ({ code }: { code?: string }) => {
    const playerId = socket.data.playerId as string | undefined;
    const roomCode = (code ?? "").toString().trim();

    if (!playerId) {
      fail(socket, "اول وارد شوید.");

      return;
    }

    const player = playerManager.getPlayer(playerId);

    if (!player) {
      fail(socket, "بازیکن یافت نشد.");

      return;
    }

    const room = roomManager.getRoom(roomCode);

    if (!room) {
      fail(socket, "اتاقی با این کد وجود ندارد.");

      return;
    }

    // Rejoining a room the player already belongs to (reconnect case).
    const existingRoomCode = playerRoom.get(playerId);

    if (existingRoomCode === room.code) {
      socket.join(room.code);
      socket.data.roomCode = room.code;
      socket.emit("joined", { playerId, roomCode: room.code, reconnected: true });
      pushRoom(room);
      pushAllPrivate(room);

      return;
    }

    if (existingRoomCode && existingRoomCode !== room.code) {
      fail(socket, "شما در اتاق دیگری هستید.");

      return;
    }

    if (room.players.length >= room.maxPlayers) {
      fail(socket, "اتاق پر است.");

      return;
    }

    if (room.phase !== "LOBBY") {
      fail(socket, "بازی شروع شده و امکان ورود نیست.");

      return;
    }

    room.addPlayer(player);
    playerRoom.set(playerId, room.code);
    socket.data.roomCode = room.code;
    socket.join(room.code);

    systemChat(room, `${player.name} وارد اتاق شد.`);
    socket.emit("joined", { playerId, roomCode: room.code, reconnected: false });
    pushRoom(room);

    return;
  });

  socket.on("set-ready", ({ ready }: { ready?: boolean }) => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) {
      fail(socket, "شما در اتاقی نیستید.");

      return;
    }

    if (room.phase !== "LOBBY") {
      fail(socket, "فقط در لابی می‌توانید آماده شوید.");

      return;
    }

    player.setReady(Boolean(ready));
    pushRoom(room);
  });

  socket.on("set-scenario", ({ scenarioId }: { scenarioId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) {
      fail(socket, "شما در اتاقی نیستید.");

      return;
    }

    if (room.ownerId !== player.id) {
      fail(socket, "فقط مالک اتاق می‌تواند سناریو را تغییر دهد.");

      return;
    }

    if (room.phase !== "LOBBY") {
      fail(socket, "فقط در لابی می‌توانید سناریو را تغییر دهید.");

      return;
    }

    const scenario = scenarioManager.getScenario(scenarioId ?? "");

    if (!scenario) {
      fail(socket, "سناریوی انتخابی معتبر نیست.");

      return;
    }

    room.scenarioId = scenario.id;

    for (const member of room.players) {
      member.ready = false;
    }

    readyBots(room);

    systemChat(room, `سناریو به «${scenario.name}» تغییر کرد.`);
    pushRoom(room);
  });

  socket.on("add-bot", () => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) {
      fail(socket, "شما در اتاقی نیستید.");

      return;
    }

    if (room.ownerId !== player.id) {
      fail(socket, "فقط مالک اتاق می‌تواند بات اضافه کند.");

      return;
    }

    if (room.phase !== "LOBBY") {
      fail(socket, "در بازی نمی‌توانید بات اضافه کنید.");

      return;
    }

    if (room.players.length >= room.maxPlayers) {
      fail(socket, "اتاق پر است.");

      return;
    }

    const botNumber = room.players.filter((p) => p.isBot).length + 1;
    const botId = `bot-${room.code}-${Date.now()}-${botNumber}`;
    const botNames = [
      "آرش",
      "نیلوفر",
      "کاوه",
      "سارا",
      "بهرام",
      "مینا",
      "رستم",
      "شیرین",
      "بابک",
      "لیلا",
      "کیان",
      "ماهور",
    ];
    const botName =
      botNames[(botNumber - 1) % botNames.length] + ` (بات ${botNumber})`;
    const bot = playerManager.createBot(botId, botName);

    room.addPlayer(bot);
    bot.ready = true;

    systemChat(room, `${bot.name} به اتاق اضافه شد.`);
    pushRoom(room);
  });

  socket.on("remove-bot", ({ playerId }: { playerId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) {
      fail(socket, "شما در اتاقی نیستید.");

      return;
    }

    if (room.ownerId !== player.id) {
      fail(socket, "فقط مالک اتاق می‌تواند بات حذف کند.");

      return;
    }

    if (room.phase !== "LOBBY") {
      fail(socket, "در بازی نمی‌توانید بات حذف کنید.");

      return;
    }

    const target = room.getPlayer(playerId ?? "");

    if (!target?.isBot) {
      fail(socket, "بات معتبر نیست.");

      return;
    }

    room.removePlayer(target.id);
    playerManager.deletePlayer(target.id);
    pushRoom(room);
  });

  socket.on("kick", ({ playerId }: { playerId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) {
      fail(socket, "شما در اتاقی نیستید.");

      return;
    }

    if (room.ownerId !== player.id) {
      fail(socket, "فقط مالک اتاق می‌تواند بازیکن حذف کند.");

      return;
    }

    if (playerId === player.id) {
      fail(socket, "مالک نمی‌تواند خودش را اخراج کند.");

      return;
    }

    const target = room.getPlayer(playerId ?? "");

    if (!target) {
      fail(socket, "بازیکن یافت نشد.");

      return;
    }

    room.removePlayer(target.id);
    playerRoom.delete(target.id);

    if (target.socketId) {
      io.to(target.socketId).emit("kicked", { roomCode: room.code });
      io.sockets.sockets.get(target.socketId)?.leave(room.code);
    }

    if (!target.isBot) {
      playerManager.deletePlayer(target.id);
    }

    systemChat(room, `${target.name} از اتاق اخراج شد.`);
    pushRoom(room);
  });

  socket.on("promote", ({ playerId }: { playerId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player || room.ownerId !== player.id) {
      fail(socket, "فقط مالک اتاق می‌تواند مدیر تعیین کند.");

      return;
    }

    if (!room.addManager(playerId ?? "")) {
      fail(socket, "امکان تعیین مدیر وجود ندارد.");

      return;
    }

    pushRoom(room);
  });

  socket.on("demote", ({ playerId }: { playerId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player || room.ownerId !== player.id) {
      fail(socket, "فقط مالک اتاق می‌تواند مدیر را بردارد.");

      return;
    }

    if (!room.removeManager(playerId ?? "")) {
      fail(socket, "این بازیکن مدیر نیست.");

      return;
    }

    pushRoom(room);
  });

  socket.on("start-game", () => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) {
      fail(socket, "شما در اتاقی نیستید.");

      return;
    }

    if (!room.isLobbyManager(player.id)) {
      fail(socket, "فقط مالک یا مدیر می‌تواند بازی را شروع کند.");

      return;
    }

    if (room.phase !== "LOBBY") {
      fail(socket, "بازی قبلاً شروع شده است.");

      return;
    }

    if (!room.scenarioId) {
      fail(socket, "اول یک سناریو انتخاب کنید.");

      return;
    }

    const scenario = scenarioManager.getScenario(room.scenarioId);

    if (!scenario) {
      fail(socket, "سناریو نامعتبر است.");

      return;
    }

    if (room.players.length < scenario.minPlayers) {
      fail(
        socket,
        `این سناریو حداقل ${scenario.minPlayers} بازیکن می‌خواهد (الان ${room.players.length} نفر).`
      );

      return;
    }

    if (room.players.length > scenario.maxPlayers) {
      fail(socket, `این سناریو حداکثر ${scenario.maxPlayers} بازیکن می‌پذیرد.`);

      return;
    }

    if (!room.areAllPlayersReady()) {
      const waiting = room.getNotReadyPlayers().map((p) => p.name).join("، ");

      fail(socket, `این بازیکنان آماده نیستند: ${waiting}`);

      return;
    }

    // Stale engine from a previous attempt must not block a fresh start.
    engines.get(room.code)?.timer.stop();
    engines.delete(room.code);
    chatHistory.set(room.code, []);

    let engine: GameEngine;

    try {
      engine = createEngine(room, PHASE_SCALE);
    } catch (error) {
      fail(socket, (error as Error).message);

      return;
    }

    const started = engine.start();

    if (!started.ok) {
      engines.delete(room.code);
      fail(socket, started.error ?? "بازی شروع نشد.");

      return;
    }

    io.to(room.code).emit("game-started", {
      scenarioId: scenario.id,
      scenarioName: scenario.name,
    });

    log(room, "بازی شروع شد. نقش شما به‌صورت خصوصی ارسال شد.");
    pushRoom(room);
    pushAllPrivate(room);

    // Bots act automatically once their phase opens.
    setTimeout(() => {
      const current = engines.get(room.code);

      if (current) {
        runBotNight(room, current);
        pushAllPrivate(room);
      }
    }, Math.min(3_000, scenario.timing.revealSeconds * 500));
  });

  socket.on("night-action", ({ targetId }: { targetId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);
    const engine = room ? engines.get(room.code) : undefined;

    if (!room || !player || !engine) {
      fail(socket, "بازی فعال نیست.");

      return;
    }

    const result = engine.submitNightAction(player.id, targetId ?? "");

    if (!result.ok) {
      fail(socket, result.error ?? "اقدام ثبت نشد.");

      return;
    }

    socket.emit("action-ack", { message: result.message ?? "ثبت شد." });
    pushAllPrivate(room);
  });

  socket.on("cancel-night-action", () => {
    const room = roomOf(socket);
    const player = me(socket);
    const engine = room ? engines.get(room.code) : undefined;

    if (!room || !player || !engine) {
      fail(socket, "بازی فعال نیست.");

      return;
    }

    const result = engine.cancelNightAction(player.id);

    if (!result.ok) {
      fail(socket, result.error ?? "لغو نشد.");

      return;
    }

    socket.emit("action-ack", { message: result.message ?? "لغو شد." });
    pushAllPrivate(room);
  });

  socket.on("vote", ({ targetId }: { targetId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);
    const engine = room ? engines.get(room.code) : undefined;

    if (!room || !player || !engine) {
      fail(socket, "بازی فعال نیست.");

      return;
    }

    const result = engine.submitVote(player.id, targetId ?? "");

    if (!result.ok) {
      fail(socket, result.error ?? "رأی ثبت نشد.");

      return;
    }

    pushAllPrivate(room);
    pushRoom(room);
    socket.emit("action-ack", { message: result.message ?? "رأی ثبت شد." });
  });

  socket.on("cancel-vote", ({ targetId }: { targetId?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);
    const engine = room ? engines.get(room.code) : undefined;

    if (!room || !player || !engine) {
      fail(socket, "بازی فعال نیست.");

      return;
    }

    const result = engine.cancelVote(player.id, targetId);

    if (!result.ok) {
      fail(socket, result.error ?? "لغو رأی انجام نشد.");

      return;
    }

    socket.emit("action-ack", { message: result.message ?? "لغو شد." });
    pushAllPrivate(room);
    pushRoom(room);
  });

  socket.on("chat", ({ text }: { text?: string }) => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) return;

    const body = (text ?? "").toString().trim().slice(0, 300);

    if (!body) return;

    // Dead players talk only in the lobby; during play they stay silent.
    if (room.phase !== "LOBBY" && !player.alive) {
      fail(socket, "بازیکنان حذف‌شده نمی‌توانند چت کنند.");

      return;
    }

    const entry = {
      from: player.id,
      name: player.name,
      text: body,
      at: Date.now(),
    };

    const history = chatHistory.get(room.code) ?? [];

    history.push(entry);

    if (history.length > 200) history.shift();

    chatHistory.set(room.code, history);

    io.to(room.code).emit("chat", { ...entry, kind: "player" });
  });

  socket.on("leave-room", () => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) return;

    room.removePlayer(player.id);
    playerRoom.delete(player.id);
    socket.leave(room.code);
    socket.data.roomCode = null;

    systemChat(room, `${player.name} اتاق را ترک کرد.`);

    if (room.players.length === 0) {
      engines.get(room.code)?.timer.stop();
      engines.delete(room.code);
      chatHistory.delete(room.code);
      roomManager.deleteRoom(room.code);
    } else {
      // Leaving mid-game removes the player from the round without stalling it.
      if (room.phase !== "LOBBY" && room.phase !== "FINISHED") {
        player.alive = false;
      }

      pushRoom(room);
    }

    socket.emit("left-room", { roomCode: room.code });
  });

  socket.on("return-to-lobby", () => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) return;

    if (room.ownerId !== player.id) {
      fail(socket, "فقط مالک اتاق می‌تواند به لابی برگردد.");

      return;
    }

    engines.get(room.code)?.timer.stop();
    engines.delete(room.code);
    chatHistory.set(room.code, []);
    room.resetForNewGame();
    readyBots(room);

    io.to(room.code).emit("returned-to-lobby", { roomCode: room.code });
    systemChat(room, "اتاق به لابی برگشت. سناریو را دوباره انتخاب کنید.");
    pushRoom(room);
    io.to(room.code).emit("private-state", null);
  });

  socket.on("disconnect", () => {
    const room = roomOf(socket);
    const player = me(socket);

    if (!room || !player) return;

    player.disconnect();
    pushRoom(room);

    // Give a short grace window before treating a disconnect as abandonment.
    const disconnectAt = Date.now();
    const roomCode = room.code;
    const playerId = player.id;

    setTimeout(() => {
      const current = playerManager.getPlayer(playerId);
      const currentRoom = roomManager.getRoom(roomCode);

      if (!current || !currentRoom || current.connected) return;
      if (Date.now() - disconnectAt < 25_000) return;

      if (currentRoom.phase === "LOBBY") {
        currentRoom.removePlayer(playerId);
        playerRoom.delete(playerId);
        pushRoom(currentRoom);

        return;
      }

      // Mid-game abandonment: the player stays seated but is marked dead.
      if (current.alive) {
        current.alive = false;
        log(currentRoom, `${current.name} از بازی خارج شد (قطع اتصال).`);
      }

      pushRoom(currentRoom);
    }, 27_000);
  });
});

http.listen(PORT, () => {
  console.log(`Mafia Life • http://localhost:${PORT}`);
  console.log(`Scenarios: ${scenarioManager.getScenarios().map((s) => s.id).join(", ")}`);
});
