import {
  defaultTiming,
  fillWithCitizens,
  mafiaCountFor,
  type Scenario,
} from "../scenario.ts";

/**
 * Classic mafia: only the mafia team acts at night.
 * With 6+ players a doctor joins to keep the game survivable.
 */
export const classicScenario: Scenario = {
  id: "classic",
  name: "کلاسیک",
  description:
    "سناریوی پایه مافیا: تیم مافیا در شب شلیک می‌کند و شهر در روز رأی می‌دهد.",
  minPlayers: 5,
  maxPlayers: 30,
  timing: defaultTiming,
  multiVote: true,
  buildDeck: (playerCount) => {
    const mafia = mafiaCountFor(playerCount);
    const roles: string[] = ["godfather"];

    for (let i = 1; i < mafia; i++) {
      roles.push("mafia");
    }

    if (playerCount >= 6) {
      roles.push("doctor");
    }

    return fillWithCitizens(roles, playerCount);
  },
};
