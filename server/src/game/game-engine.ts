import { Room } from "../rooms/room";
import type {
  Scenario,
  ScenarioPhase,
} from "../scenarios/scenario";
import { RoleAssignment } from "./role-assignment";
import { GameTimer } from "./game-timer";

export type GameEngineEvents = {
  onPhaseStart?: (phase: ScenarioPhase) => void;
  onPhaseTick?: (phase: ScenarioPhase, remainingSeconds: number) => void;
  onPhaseEnd?: (phase: ScenarioPhase) => void;
  onGameFinish?: () => void;
};

export class GameEngine {
  private roleAssignment = new RoleAssignment();
  private timer = new GameTimer();
  private currentPhase: ScenarioPhase | null = null;
  private running = false;

  constructor(
    private room: Room,
    private scenario: Scenario,
    private events: GameEngineEvents = {}
  ) {}

  start() {
    if (this.running) return false;

    if (this.room.gamePhase !== "LOBBY") return false;

    const players = this.room.getLobbyPlayers();

    if (players.length < this.scenario.minPlayers) return false;
    if (players.length > this.scenario.maxPlayers) return false;

    if (this.scenario.phases.length === 0) return false;

    const assignments = this.roleAssignment.assign(
      players,
      this.scenario.roles
    );

    if (assignments.length !== players.length) {
      return false;
    }

    for (const player of players) {
      player.startGame();
    }

    this.running = true;

    const firstPhase = this.scenario.phases[0];

    if (!firstPhase) {
      this.running = false;
      return false;
    }

    this.startPhase(firstPhase);

    return assignments;
  }

  startPhase(phase: ScenarioPhase) {
    if (!this.running && phase.type !== "FINISHED") {
      return false;
    }

    this.timer.stop();

    this.currentPhase = phase;

    this.room.setPhase(phase.type);

    this.events.onPhaseStart?.(phase);

    if (phase.type === "FINISHED") {
      this.finish();
      return true;
    }

    if (phase.durationSeconds <= 0) {
      this.nextPhase();
      return true;
    }

    this.timer.start(
      phase.durationSeconds,
      (remainingSeconds) => {
        this.events.onPhaseTick?.(
          phase,
          remainingSeconds
        );
      },
      () => {
        this.events.onPhaseEnd?.(phase);
        this.nextPhase();
      }
    );

    return true;
  }

  nextPhase() {
    if (!this.currentPhase) {
      return null;
    }

    const currentPhase = this.currentPhase;

    this.timer.stop();

    this.events.onPhaseEnd?.(currentPhase);

    if (!currentPhase.nextPhaseId) {
      this.finish();
      return null;
    }

    const nextPhase = this.scenario.phases.find(
      (phase) => phase.id === currentPhase.nextPhaseId
    );

    if (!nextPhase) {
      this.finish();
      return null;
    }

    this.startPhase(nextPhase);

    return nextPhase;
  }

  finish() {
    this.timer.stop();

    const finishedPhase =
      this.scenario.phases.find(
        (phase) => phase.type === "FINISHED"
      ) ?? null;

    this.currentPhase = finishedPhase;

    this.room.setPhase("FINISHED");

    this.running = false;

    this.events.onGameFinish?.();
  }

  startTimer(
    onTick: (remaining: number) => void
  ) {
    if (!this.currentPhase) return false;

    if (!this.running) return false;

    this.timer.start(
      this.currentPhase.durationSeconds,
      onTick,
      () => {
        if (this.currentPhase) {
          this.events.onPhaseEnd?.(
            this.currentPhase
          );
        }

        this.nextPhase();
      }
    );

    return true;
  }

  stopTimer() {
    this.timer.stop();
  }

  isRunning() {
    return this.running;
  }

  getRemainingSeconds() {
    return this.timer.getRemainingSeconds();
  }

  getCurrentPhase() {
    return this.currentPhase;
  }

  getPhaseIndex() {
    if (!this.currentPhase) {
      return -1;
    }

    return this.scenario.phases.findIndex(
      (phase) => phase.id === this.currentPhase?.id
    );
  }

  getAllowedActions() {
    return this.currentPhase?.allowedActions ?? [];
  }

  canPerformAction(actionId: string) {
    if (!this.running) return false;

    if (!this.currentPhase) return false;

    return (
      this.currentPhase.allowedActions?.includes(
        actionId
      ) ?? false
    );
  }

  getRoom() {
    return this.room;
  }

  getScenario() {
    return this.scenario;
  }
}