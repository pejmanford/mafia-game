import type { Scenario } from "./scenario";
import { classicScenario } from "./classic/classic";

export class ScenarioManager {
  private scenarios = new Map<
    string,
    Scenario
  >();

  constructor() {
    this.register(
      classicScenario
    );
  }

  register(scenario: Scenario) {
    if (
      this.scenarios.has(
        scenario.id
      )
    ) {
      return false;
    }

    this.scenarios.set(
      scenario.id,
      scenario
    );

    return true;
  }

  getScenario(id: string) {
    return this.scenarios.get(id);
  }

  getScenarios() {
    return Array.from(
      this.scenarios.values()
    );
  }

  hasScenario(id: string) {
    return this.scenarios.has(id);
  }
}