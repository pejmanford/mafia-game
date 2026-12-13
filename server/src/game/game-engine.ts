import type { Room } from "../rooms/room.ts";
import type { Player } from "../players/player.ts";
import type { Scenario } from "../scenarios/scenario.ts";
import { getRole, requireRole } from "./role-definitions.ts";
import { GameTimer } from "./game-timer.ts";
import type {
  GamePhase,
  NightAction,
  NightSummary,
  VoteRecord,
  VoteResult,
  Winner,
} from "./types.ts";

export type EngineEvents = {
  onPhaseStart?: (info: {
    phase: GamePhase;
    label: string;
    seconds: number;
    roundNumber: number;
  }) => void;
  onPhaseTick?: (remaining: number) => void;
  onPhaseEnd?: (phase: GamePhase) => void;
  onNightResult?: (summary: NightSummary) => void;
  onVoteResult?: (result: VoteResult) => void;
  onChat?: (fromId: string, fromName: string, text: string) => void;
  onGameOver?: (info: {
    winner: Winner;
    winnerName: string;
    mafiaIds: string[];
  }) => void;
};

export type ActionResult = {
  ok: boolean;
  error?: string;
  message?: string;
};

export class GameEngine {
  readonly timer = new GameTimer();
  readonly room: Room;
  readonly scenario: Scenario;
  /** Multiplier applied to every phase duration (tests use a small value). */
  readonly timingScale: number;

  phase: GamePhase = "INTRODUCTION";
  phaseLabel = "شب معارفه";
  phaseSeconds = 0;
  roundNumber = 1;
  winner: Winner = null;
  startedAt = Date.now();

  private events: EngineEvents;
  private nightActions = new Map<string, NightAction>();
  private votes = new Map<string, string | null>();
  private lastSavedId: string | null = null;
  private usedCharges = new Map<string, number>();

  constructor(
    room: Room,
    scenario: Scenario,
    events: EngineEvents = {},
    timingScale = 1
  ) {
    this.room = room;
    this.scenario = scenario;
    this.events = events;
    this.timingScale = timingScale;
  }

  private seconds(value: number): number {
    return Math.max(1, Math.round(value * this.timingScale));
  }

  /**
   * Runs one phase. Simulations set timingScale far below 0.02, in which case
   * phases advance on the next tick instead of waiting a whole second.
   */
  private runPhase(
    onTick: (remaining: number) => void,
    onComplete: () => void
  ): void {
    if (this.timingScale < 0.02) {
      onTick(1);
      setTimeout(onComplete, 1);

      return;
    }

    this.timer.start(this.phaseSeconds, onTick, onComplete);
  }

  // ---------------------------------------------------------------- start

  /** Assigns roles and starts the introduction night. */
  start(): ActionResult {
    const players = this.room.players;

    if (players.length < this.scenario.minPlayers) {
      return {
        ok: false,
        error: `برای این سناریو حداقل ${this.scenario.minPlayers} بازیکن لازم است.`,
      };
    }

    if (players.length > this.scenario.maxPlayers) {
      return {
        ok: false,
        error: `حداکثر ${this.scenario.maxPlayers} بازیکن مجاز است.`,
      };
    }

    const deck = this.shuffle(this.scenario.buildDeck(players.length));

    if (deck.length !== players.length) {
      return { ok: false, error: "تخصیص نقش ناموفق بود." };
    }

    const seated = this.shuffle([...players]);

    for (let i = 0; i < seated.length; i++) {
      const player = seated[i]!;
      const roleId = deck[i]!;
      const role = requireRole(roleId);

      player.startGame();
      player.roleId = roleId;
      player.team = role.team;
      player.seat = i + 1;
      player.charges = role.maxUses ?? Infinity;
    }

    this.startIntroduction();

    return { ok: true };
  }

  // ------------------------------------------------------------ turn flow

  private startIntroduction(): void {
    this.phase = "INTRODUCTION";
    this.roundNumber = 1;
    this.phaseLabel = "شب معارفه";
    this.phaseSeconds = this.seconds(this.scenario.timing.introSeconds);

    this.events.onPhaseStart?.({
      phase: "INTRODUCTION",
      label: this.phaseLabel,
      seconds: this.phaseSeconds,
      roundNumber: 1,
    });

    this.room.phase = "INTRODUCTION";

    this.runPhase(
      (remaining) => this.events.onPhaseTick?.(remaining),
      () => this.startNight()
    );
  }

  private startNight(): void {
    if (this.winner) return;

    this.phase = "NIGHT";
    this.roundNumber = Math.max(1, this.roundNumber);
    this.phaseLabel = `شب ${this.roundNumber}`;
    this.phaseSeconds = this.seconds(this.scenario.timing.nightSeconds);
    this.nightActions.clear();

    this.events.onPhaseStart?.({
      phase: "NIGHT",
      label: this.phaseLabel,
      seconds: this.phaseSeconds,
      roundNumber: this.roundNumber,
    });

    this.room.phase = "NIGHT";

    this.runPhase(
      (remaining) => this.events.onPhaseTick?.(remaining),
      () => this.resolveNight()
    );
  }

  private startDay(): void {
    if (this.winner) return;

    this.phase = "DAY";
    this.phaseLabel = `روز ${this.roundNumber}`;
    this.phaseSeconds = this.seconds(this.scenario.timing.daySeconds);

    this.events.onPhaseStart?.({
      phase: "DAY",
      label: this.phaseLabel,
      seconds: this.phaseSeconds,
      roundNumber: this.roundNumber,
    });

    this.room.phase = "DAY";

    this.runPhase(
      (remaining) => this.events.onPhaseTick?.(remaining),
      () => this.startVote()
    );
  }

  private startVote(): void {
    if (this.winner) return;

    this.phase = "VOTE";
    this.phaseLabel = `رأی‌گیری روز ${this.roundNumber}`;
    this.phaseSeconds = this.seconds(this.scenario.timing.voteSeconds);
    this.votes.clear();

    this.events.onPhaseStart?.({
      phase: "VOTE",
      label: this.phaseLabel,
      seconds: this.phaseSeconds,
      roundNumber: this.roundNumber,
    });

    this.room.phase = "VOTE";

    this.runPhase(
      (remaining) => this.events.onPhaseTick?.(remaining),
      () => this.resolveVote()
    );
  }

  // ------------------------------------------------------------ night acts

  /** Validates and records a night action. */
  submitNightAction(
    actorId: string,
    targetId: string
  ): ActionResult {
    if (this.phase !== "NIGHT") {
      return { ok: false, error: "الان فاز شب نیست." };
    }

    const actor = this.room.getPlayer(actorId);

    if (!actor || !actor.alive || actor.status !== "PLAYING") {
      return { ok: false, error: "شما در بازی زنده نیستید." };
    }

    const role = actor.roleId ? getRole(actor.roleId) : undefined;

    if (!role?.nightAction) {
      return { ok: false, error: "نقش شما اقدام شبانه ندارد." };
    }

    if (actor.charges <= 0) {
      return { ok: false, error: "توان استفاده از این اقدام تمام شده است." };
    }

    const target = this.room.getPlayer(targetId);

    if (!target || !target.alive) {
      return { ok: false, error: "هدف معتبر نیست." };
    }

    if (role.nightAction !== "SAVE" && target.id === actor.id) {
      return { ok: false, error: "نمی‌توانید خودتان را هدف بگیرید." };
    }

    if (role.team === "MAFIA" && target.team === "MAFIA") {
      return { ok: false, error: "نمی‌توانید هم‌تیمی خود را بزنید." };
    }

    this.nightActions.set(actorId, { actorId, targetId });

    return { ok: true, message: "اقدام شما ثبت شد." };
  }

  /** Cancels a recorded night action. */
  cancelNightAction(actorId: string): ActionResult {
    if (this.phase !== "NIGHT") {
      return { ok: false, error: "الان فاز شب نیست." };
    }

    this.nightActions.delete(actorId);

    return { ok: true, message: "اقدام شما لغو شد." };
  }

  resolveNight(): void {
    this.timer.stop();

    const kills: {
      targetId: string;
      cause: string;
      unavoidable: boolean;
      priority: number;
    }[] = [];

    const investigations: { actorId: string; targetId: string }[] = [];
    let savedId: string | null = null;
    let saved = false;

    // Mafia team kill: majority target among mafia votes.
    const mafiaVotes: string[] = [];

    for (const [actorId, action] of this.nightActions) {
      const actor = this.room.getPlayer(actorId);

      if (!actor?.alive || !action.targetId) continue;

      const role = actor.roleId ? getRole(actor.roleId) : undefined;

      if (!role) continue;

      if (role.nightAction === "KILL" && role.team === "MAFIA") {
        mafiaVotes.push(action.targetId);
      }
    }

    const mafiaTarget = this.pickMajority(mafiaVotes);

    if (mafiaTarget) {
      const capoAlive = this.room
        .getAliveMafia()
        .some((player) => player.roleId === "capo");

      const capoIsKiller =
        capoAlive &&
        Array.from(this.nightActions.entries()).some(([actorId, action]) => {
          const actor = this.room.getPlayer(actorId);

          return (
            actor?.roleId === "capo" && action.targetId === mafiaTarget
          );
        });

      kills.push({
        targetId: mafiaTarget,
        cause: "شلیک مافیا",
        unavoidable: capoIsKiller,
        priority: 10,
      });
    }

    // Non-mafia night actions.
    for (const [actorId, action] of this.nightActions) {
      const actor = this.room.getPlayer(actorId);

      if (!actor?.alive || !action.targetId) continue;

      const role = actor.roleId ? getRole(actor.roleId) : undefined;

      if (!role?.nightAction) continue;

      if (role.nightAction === "SAVE" && role.team === "CITIZEN") {
        savedId = action.targetId;
        saved = true;

        continue;
      }

      if (role.nightAction === "INVESTIGATE") {
        investigations.push({ actorId, targetId: action.targetId });

        continue;
      }

      if (role.nightAction === "SHOOT" || role.nightAction === "KILL") {
        kills.push({
          targetId: action.targetId,
          cause:
            role.nightAction === "SHOOT"
              ? `شلیک ${role.name}`
              : `شلیک ${role.name}`,
          unavoidable: false,
          priority: role.nightPriority ?? 20,
        });
      }
    }

    // Resolve investigations first so results survive the night.
    for (const { actorId, targetId } of investigations) {
      const actor = this.room.getPlayer(actorId);
      const target = this.room.getPlayer(targetId);

      if (!actor || !target) continue;

      const role = actor.roleId ? getRole(actor.roleId) : undefined;

      if (!role) continue;

      if (role.id === "sherlock") {
        const revealed = getRole(target.roleId ?? "");

        actor.notes.push(
          `شب ${this.roundNumber}: ${target.name} نقش «${revealed?.name ?? "نامشخص"}» دارد.`
        );
      } else {
        const shownRole =
          target.roleId === "godfather"
            ? "citizen"
            : target.roleId ?? "";

        const revealed = getRole(shownRole);
        const isMafia = revealed?.team === "MAFIA";

        actor.notes.push(
          `شب ${this.roundNumber}: ${target.name} ${
            isMafia ? "مافیا" : "شهروند"
          } است.`
        );
      }
    }

    // Consume charges.
    for (const actorId of this.nightActions.keys()) {
      const actor = this.room.getPlayer(actorId);
      const role = actor?.roleId ? getRole(actor.roleId) : undefined;

      if (!actor || !role?.maxUses) continue;

      actor.charges -= 1;
      this.usedCharges.set(actorId, (this.usedCharges.get(actorId) ?? 0) + 1);
    }

    // Apply deaths: sort by priority, doctor saves unless unavoidable.
    kills.sort((a, b) => a.priority - b.priority);

    const dead = new Set<string>();
    const summary: NightSummary = { killed: [], saved: false };

    for (const kill of kills) {
      if (dead.has(kill.targetId)) continue;

      const isSaved =
        !kill.unavoidable &&
        savedId === kill.targetId &&
        this.lastSavedId !== kill.targetId;

      if (isSaved) {
        summary.saved = true;

        continue;
      }

      const target = this.room.getPlayer(kill.targetId);

      if (!target || !target.alive) continue;

      target.alive = false;
      dead.add(target.id);

      const role = target.roleId ? getRole(target.roleId) : undefined;

      summary.killed.push({
        playerId: target.id,
        name: target.name,
        roleName: role?.name ?? "نامشخص",
        cause: kill.cause,
      });
    }

    if (savedId) {
      this.lastSavedId = savedId;
    }

    this.nightActions.clear();

    this.events.onNightResult?.(summary);
    this.events.onPhaseEnd?.("NIGHT");

    if (this.checkWin()) return;

    this.startDay();
  }

  // ------------------------------------------------------------- voting

  submitVote(voterId: string, targetId: string | null): ActionResult {
    if (this.phase !== "VOTE") {
      return { ok: false, error: "الان فاز رأی‌گیری نیست." };
    }

    const voter = this.room.getPlayer(voterId);

    if (!voter || !voter.alive || voter.status !== "PLAYING") {
      return { ok: false, error: "شما در بازی زنده نیستید." };
    }

    if (targetId !== null) {
      const target = this.room.getPlayer(targetId);

      if (!target || !target.alive) {
        return { ok: false, error: "هدف رأی معتبر نیست." };
      }
    }

    this.votes.set(voterId, targetId);

    return { ok: true, message: "رأی شما ثبت شد." };
  }

  resolveVote(): void {
    this.timer.stop();

    const records: VoteRecord[] = [];
    const tally = new Map<string, number>();

    for (const [voterId, targetId] of this.votes) {
      const voter = this.room.getPlayer(voterId);
      const target = targetId ? this.room.getPlayer(targetId) : undefined;

      if (!voter?.alive) continue;

      records.push({
        voterId,
        voterName: voter.name,
        targetId: targetId,
        targetName: target?.name ?? null,
      });

      if (targetId) {
        tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
      }
    }

    let max = 0;
    let leaders: string[] = [];

    for (const [targetId, count] of tally) {
      if (count > max) {
        max = count;
        leaders = [targetId];
      } else if (count === max) {
        leaders.push(targetId);
      }
    }

    const tie = leaders.length > 1;
    const eliminatedId = !tie && leaders[0] ? leaders[0] : null;
    const eliminated = eliminatedId
      ? this.room.getPlayer(eliminatedId)
      : undefined;

    if (eliminated && eliminated.alive) {
      eliminated.alive = false;
    }

    const result: VoteResult = {
      votes: records,
      eliminatedId: eliminated?.id ?? null,
      eliminatedName: eliminated?.name ?? null,
      tie,
    };

    this.votes.clear();

    this.events.onVoteResult?.(result);
    this.events.onPhaseEnd?.("VOTE");

    if (this.checkWin()) return;

    this.roundNumber += 1;
    this.startNight();
  }

  // ---------------------------------------------------------- win check

  private checkWin(): boolean {
    const alive = this.room.getAlivePlayers();
    const mafia = alive.filter((player) => player.team === "MAFIA");
    const citizens = alive.filter((player) => player.team === "CITIZEN");
    const neutrals = alive.filter((player) => player.team === "NEUTRAL");

    let winner: Winner = null;

    if (mafia.length === 0 && neutrals.length === 0) {
      winner = "CITIZEN";
    } else if (mafia.length === 0 && citizens.length === 0 && neutrals.length === 1) {
      winner = "NEUTRAL";
    } else if (mafia.length > 0 && mafia.length >= citizens.length + neutrals.length) {
      winner = "MAFIA";
    }

    if (!winner) return false;

    this.finish(winner);

    return true;
  }

  finish(winner: Winner): void {
    this.timer.stop();
    this.phase = "FINISHED";
    this.winner = winner;

    const winnerNames: Record<string, string> = {
      MAFIA: "تیم مافیا",
      CITIZEN: "تیم شهر",
      NEUTRAL: "تیم مستقل",
    };

    this.phaseLabel = winner
      ? `پایان — ${winnerNames[winner] ?? ""}`
      : "پایان بازی";
    this.phaseSeconds = 0;
    this.room.phase = "FINISHED";

    this.events.onPhaseStart?.({
      phase: "FINISHED",
      label: this.phaseLabel,
      seconds: 0,
      roundNumber: this.roundNumber,
    });

    this.events.onPhaseEnd?.("FINISHED");
    this.events.onGameOver?.({
      winner,
      winnerName: winner ? winnerNames[winner] ?? "" : "",
      mafiaIds: this.room.players
        .filter((player) => player.team === "MAFIA")
        .map((player) => player.id),
    });
  }

  /** Host-forced stop. */
  abort(): void {
    this.finish(null);
  }

  // ------------------------------------------------------------ helpers

  getRemaining(): number {
    return this.timer.getRemaining();
  }

  getAliveMafiaNames(): string[] {
    return this.room.getAliveMafia().map((player) => player.name);
  }

  /** Mafia teammates visible to a mafia member during introduction/night. */
  getTeammates(player: Player): { id: string; name: string; roleName: string }[] {
    if (player.team !== "MAFIA") return [];

    return this.room.players
      .filter(
        (other) =>
          other.id !== player.id &&
          other.team === "MAFIA" &&
          other.status === "PLAYING"
      )
      .map((other) => ({
        id: other.id,
        name: other.name,
        roleName: other.roleId ? getRole(other.roleId)?.name ?? "" : "",
      }));
  }

  canActAtNight(player: Player): boolean {
    if (this.phase !== "NIGHT") return false;
    if (!player.alive) return false;

    const role = player.roleId ? getRole(player.roleId) : undefined;

    if (!role?.nightAction) return false;

    return player.charges > 0;
  }

  hasActedTonight(playerId: string): boolean {
    return this.nightActions.has(playerId);
  }

  hasVoted(playerId: string): boolean {
    return this.votes.has(playerId);
  }

  /** Live tally of the running vote, used by bot bandwagon logic. */
  getVoteTally(): Map<string, number> {
    const tally = new Map<string, number>();

    for (const targetId of this.votes.values()) {
      if (!targetId) continue;

      tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
    }

    return tally;
  }

  private pickMajority(values: string[]): string | null {
    if (values.length === 0) return null;

    const tally = new Map<string, number>();

    for (const value of values) {
      tally.set(value, (tally.get(value) ?? 0) + 1);
    }

    let max = 0;
    let winners: string[] = [];

    for (const [value, count] of tally) {
      if (count > max) {
        max = count;
        winners = [value];
      } else if (count === max) {
        winners.push(value);
      }
    }

    const choice = winners[Math.floor(Math.random() * winners.length)] ?? null;

    return choice;
  }

  private shuffle<T>(items: T[]): T[] {
    const result = [...items];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = result[i]!;
      const b = result[j]!;

      result[i] = b;
      result[j] = a;
    }

    return result;
  }
}
