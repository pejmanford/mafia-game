/**
 * End-to-end simulation: drives the real engine through full games
 * (no network) to prove the loop terminates and winners are decided.
 *
 * Run: node sim.ts [games] [players] [scenario]
 */
import { ScenarioManager } from "./src/scenarios/scenario-manager.ts";
import { Room } from "./src/rooms/room.ts";
import { Player } from "./src/players/player.ts";
import { GameEngine } from "./src/game/game-engine.ts";
import { getRole } from "./src/game/role-definitions.ts";

const games = Number(process.argv[2] ?? 20);
const playerCount = Number(process.argv[3] ?? 8);
const scenarioId = process.argv[4] ?? "classic";

const scenarioManager = new ScenarioManager();
const scenario = scenarioManager.getScenario(scenarioId) ?? scenarioManager.getScenario("classic")!;

if (!scenario) {
  console.error("unknown scenario", scenarioId);
  process.exit(1);
}

type Outcome = {
  winner: string | null;
  rounds: number;
  killed: number;
  votes: number;
  deck: Record<string, number>;
};

function makeRoom(): Room {
  const room = new Room("SIM", playerCount);

  for (let i = 0; i < playerCount; i++) {
    const player = new Player(`p${i}`, `Player ${i + 1}`, null);

    room.addPlayer(player);
    player.ready = true;
  }

  room.scenarioId = scenarioId;

  return room;
}

/** Plays one full game to completion. */
async function playOne(): Promise<Outcome> {
  const room = makeRoom();

  let finished = false;
  let votes = 0;

  const engine = new GameEngine(
    room,
    scenario,
    {
      onPhaseStart: () => {},
      onVoteResult: () => {
        votes += 1;
      },
      onGameOver: () => {
        finished = true;
      },
    },
    0.001 // every phase lasts ~1ms so the simulation runs fast
  );

  const started = engine.start();

  if (!started.ok) throw new Error(`start failed: ${started.error}`);

  // Drive actions as soon as a phase becomes active.
  const driver = setInterval(() => {
    if (finished) return;

    if (engine.phase === "NIGHT") {
      botNight(room, engine);
    } else if (engine.phase === "VOTE") {
      // One voter per tick so later voters can see the running tally.
      const voter = room
        .getAlivePlayers()
        .find((player) => !engine.hasVoted(player.id));

      if (voter) botVoteOne(room, engine, voter);
    }
  }, 1);

  // Safety valve: a stuck loop must fail loudly, not hang.
  const timeout = setTimeout(
    () => {
      finished = true;
    },
    20_000
  );

  await new Promise<void>((resolve) => {
    const check = setInterval(() => {
      if (finished) {
        clearInterval(check);
        clearInterval(driver);
        clearTimeout(timeout);
        resolve();
      }
    }, 2);
  });

  // Late phase callbacks may still be scheduled; give them a tick.
  await new Promise((resolve) => setTimeout(resolve, 10));

  const deck: Record<string, number> = {};

  for (const player of room.players) {
    if (!player.roleId) continue;

    deck[player.roleId] = (deck[player.roleId] ?? 0) + 1;
  }

  return {
    winner: engine.winner,
    rounds: engine.roundNumber,
    killed: room.players.filter((player) => !player.alive).length,
    votes,
    deck,
  };
}

function botNight(room: Room, engine: GameEngine): void {
  if (engine.phase !== "NIGHT") return;

  for (const player of room.getAlivePlayers()) {
    if (engine.hasActedTonight(player.id)) continue;
    if (!engine.canActAtNight(player)) continue;

    const role = player.roleId ? getRole(player.roleId) : undefined;

    if (!role?.nightAction) continue;

    const candidates = room
      .getAlivePlayers()
      .filter((target) => target.id !== player.id)
      .filter((target) => (role.team === "MAFIA" ? target.team !== "MAFIA" : true));

    const pool = role.nightAction === "SAVE" ? [player, ...candidates] : candidates;
    const target = pool[Math.floor(Math.random() * pool.length)];

    if (target) engine.submitNightAction(player.id, target.id);
  }
}

function botVoteOne(room: Room, engine: GameEngine, player: Player): void {
  if (engine.phase !== "VOTE") return;
  if (engine.hasVoted(player.id)) return;

  const tally = engine.getVoteTally();
  let leadingId: string | null = null;
  let leadingCount = 0;

  for (const [targetId, count] of tally) {
    if (count > leadingCount) {
      leadingCount = count;
      leadingId = targetId;
    }
  }

  const others = room.getAlivePlayers().filter((target) => target.id !== player.id);
  const pool =
    player.team === "MAFIA"
      ? others.filter((target) => target.team !== "MAFIA")
      : others;
  const finalPool = pool.length > 0 ? pool : others;

  if (finalPool.length === 0) return;

  let target = finalPool[Math.floor(Math.random() * finalPool.length)];

  // Investigated mafia drives the vote.
  if (player.team === "CITIZEN") {
    const known = finalPool.find((candidate) =>
      player.notes.some(
        (note) => note.includes(candidate.name) && note.includes("مافیا")
      )
    );

    if (known) {
      engine.submitVote(player.id, known.id);

      return;
    }
  }

  // Bandwagon onto a target with two or more votes.
  if (player.team === "CITIZEN" && leadingId && leadingCount >= 2) {
    const bandwagon = finalPool.find((candidate) => candidate.id === leadingId);

    if (bandwagon) target = bandwagon;
  }

  // Mafia rescues a bandwagoned teammate.
  if (player.team === "MAFIA" && leadingId) {
    const leader = room.getPlayer(leadingId);

    if (leader?.team === "MAFIA") {
      const alternative = pool.filter((candidate) => candidate.team !== "MAFIA");

      if (alternative.length > 0) {
        target = alternative[Math.floor(Math.random() * alternative.length)] ?? target;
      }
    }
  }

  if (target) engine.submitVote(player.id, target.id);
}

const results: Outcome[] = [];
const wins: Record<string, number> = {};

for (let i = 0; i < games; i++) {
  const outcome = await playOne();

  results.push(outcome);

  const key = outcome.winner ?? "none";
  wins[key] = (wins[key] ?? 0) + 1;
}

const avgRounds = results.reduce((sum, r) => sum + r.rounds, 0) / results.length;
const avgDeaths = results.reduce((sum, r) => sum + r.killed, 0) / results.length;

console.log(`scenario: ${scenarioId}  players: ${playerCount}  games: ${games}`);
console.log(`wins: ${JSON.stringify(wins)}`);
console.log(`avg rounds: ${avgRounds.toFixed(2)}  avg deaths: ${avgDeaths.toFixed(2)}`);
console.log(`sample deck: ${JSON.stringify(results[0]?.deck ?? {})}`);

if (wins.none) {
  console.error(`FAIL: ${wins.none} game(s) ended without a winner`);
  process.exit(1);
}
