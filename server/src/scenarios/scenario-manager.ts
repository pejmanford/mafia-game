import type { Scenario } from "./scenario.ts";
import { classicScenario } from "./definitions/classic.ts";
import { godfatherScenario } from "./definitions/godfather.ts";
import { capoScenario } from "./definitions/capo.ts";
import { detectiveScenario } from "./definitions/detective.ts";
import { sherlockScenario } from "./definitions/sherlock.ts";
import { commandoScenario } from "./definitions/commando.ts";

export class ScenarioManager {
  private scenarios = new Map<string, Scenario>();

  constructor() {
    for (const scenario of [
      classicScenario,
      godfatherScenario,
      capoScenario,
      detectiveScenario,
      sherlockScenario,
      commandoScenario,
    ]) {
      this.scenarios.set(scenario.id, scenario);
    }
  }

  getScenario(id: string): Scenario | undefined {
    return this.scenarios.get(id);
  }

  getScenarios(): Scenario[] {
    return Array.from(this.scenarios.values());
  }

  hasScenario(id: string): boolean {
    return this.scenarios.has(id);
  }

  /** Public shape sent to clients, without the deck builder. */
  listSummaries() {
    return this.getScenarios().map((scenario) => ({
      id: scenario.id,
      name: scenario.name,
      description: scenario.description,
      minPlayers: scenario.minPlayers,
      maxPlayers: scenario.maxPlayers,
    }));
  }
}
