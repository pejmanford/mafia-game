import type { Room } from "../rooms/room.ts";
import type { GameEngine } from "../game/game-engine.ts";
import { getRole } from "../game/role-definitions.ts";
import type { ScenarioManager } from "../scenarios/scenario-manager.ts";

export type PublicPlayer = {
  id: string;
  name: string;
  seat: number | null;
  alive: boolean;
  connected: boolean;
  ready: boolean;
  isOwner: boolean;
  isManager: boolean;
  isBot: boolean;
  status: string;
};

export type RoomSnapshot = {
  code: string;
  phase: string;
  scenarioId: string | null;
  scenarioName: string | null;
  maxPlayers: number;
  ownerId: string | null;
  managers: string[];
  players: PublicPlayer[];
  observers: PublicPlayer[];
  game: null | {
    phase: string;
    phaseLabel: string;
    roundNumber: number;
    remainingSeconds: number;
    totalSeconds: number;
    aliveCount: number;
    winner: string | null;
    winnerName: string | null;
  };
};

export type PrivateSnapshot = {
  playerId: string;
  roleId: string | null;
  roleName: string | null;
  team: string | null;
  description: string | null;
  charges: number | null;
  notes: string[];
  teammates: { id: string; name: string; roleName: string }[];
  actedTonight: boolean;
  voted: boolean;
  canActNow: boolean;
  /** Whether this player's night action is a kill (mafia) or single-target utility. */
  actionKind: string | null;
};

const WINNER_NAMES: Record<string, string> = {
  MAFIA: "تیم مافیا",
  CITIZEN: "تیم شهر",
  NEUTRAL: "تیم مستقل",
};

export function buildRoomSnapshot(
  room: Room,
  engine: GameEngine | null,
  scenarioManager: ScenarioManager
): RoomSnapshot {
  const scenario = room.scenarioId
    ? scenarioManager.getScenario(room.scenarioId)
    : undefined;

  const toPublic = (player: {
    id: string;
    name: string;
    seat: number | null;
    alive: boolean;
    connected: boolean;
    ready: boolean;
    isBot: boolean;
    status: string;
  }): PublicPlayer => ({
    id: player.id,
    name: player.name,
    seat: player.seat,
    alive: player.alive,
    connected: player.connected,
    ready: player.ready,
    isOwner: room.ownerId === player.id,
    isManager: room.managers.includes(player.id),
    isBot: player.isBot,
    status: player.status,
  });

  return {
    code: room.code,
    phase: room.phase,
    scenarioId: room.scenarioId,
    scenarioName: scenario?.name ?? null,
    maxPlayers: room.maxPlayers,
    ownerId: room.ownerId,
    managers: [...room.managers],
    players: room.players.map(toPublic),
    observers: room.observers.map(toPublic),
    game: engine
      ? {
          phase: engine.phase,
          phaseLabel: engine.phaseLabel,
          roundNumber: engine.roundNumber,
          remainingSeconds: engine.getRemaining(),
          totalSeconds: engine.phaseSeconds,
          aliveCount: room.getAlivePlayers().length,
          winner: engine.winner,
          winnerName: engine.winner ? WINNER_NAMES[engine.winner] ?? null : null,
        }
      : null,
  };
}

export function buildPrivateSnapshot(
  playerId: string,
  room: Room,
  engine: GameEngine
): PrivateSnapshot | null {
  const player = room.getPlayer(playerId);

  if (!player) return null;

  const role = player.roleId ? getRole(player.roleId) : undefined;

  return {
    playerId,
    roleId: player.roleId,
    roleName: role?.name ?? null,
    team: player.team,
    description: role?.description ?? null,
    charges: role?.maxUses ? player.charges : null,
    notes: [...player.notes],
    teammates: engine.getTeammates(player),
    actedTonight: engine.hasActedTonight(playerId),
    voted: engine.hasVoted(playerId),
    canActNow: engine.canActAtNight(player),
    actionKind: role?.nightAction ?? null,
  };
}
