import {
  defaultTiming,
  fillWithCitizens,
  mafiaCountFor,
  type Scenario,
} from "../scenario.ts";

/**
 * Detective scenario: the detective is guaranteed and the doctor protects,
 * so the town gets the strongest informational footing of the rotation.
 */
export const detectiveScenario: Scenario = {
  id: "detective",
  name: "بازپرس",
  description:
    "بازپرس محور بازی است؛ بررسی شبانه و درمان، شهر را در برابر مافیا مسلح می‌کند.",
  minPlayers: 8,
  maxPlayers: 30,
  timing: defaultTiming,
  multiVote: true,
  buildDeck: (playerCount) => {
    const mafia = mafiaCountFor(playerCount);
    const roles: string[] = ["godfather"];

    for (let i = 1; i < mafia; i++) {
      roles.push("mafia");
    }

    roles.push("doctor", "detective");

    return fillWithCitizens(roles, playerCount);
  },
};
