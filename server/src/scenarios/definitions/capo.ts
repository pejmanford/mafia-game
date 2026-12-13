import {
  defaultTiming,
  fillWithCitizens,
  mafiaCountFor,
  type Scenario,
} from "../scenario.ts";

/**
 * Capo scenario: every mafia kill is unavoidable for the doctor,
 * so the town relies on voting instead of night protection.
 */
export const capoScenario: Scenario = {
  id: "capo",
  name: "کاپو",
  description:
    "کاپو توانایی ویژه دارد؛ شلیک او با درمان جبران نمی‌شود و شهر باید سریع‌تر رأی بدهد.",
  minPlayers: 8,
  maxPlayers: 30,
  timing: { ...defaultTiming, nightSeconds: 60 },
  multiVote: true,
  buildDeck: (playerCount) => {
    const mafia = mafiaCountFor(playerCount);
    const roles: string[] = ["capo"];

    for (let i = 1; i < mafia; i++) {
      roles.push("mafia");
    }

    roles.push("detective");

    return fillWithCitizens(roles, playerCount);
  },
};
