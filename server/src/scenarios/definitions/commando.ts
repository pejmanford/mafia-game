import {
  defaultTiming,
  fillWithCitizens,
  mafiaCountFor,
  type Scenario,
} from "../scenario.ts";

/**
 * Commando scenario: the town gets one extra night shot,
 * which can kill mafia but can also backfire on citizens.
 */
export const commandoScenario: Scenario = {
  id: "commando",
  name: "تکاور",
  description:
    "تکاور یک تیر جنگی در شب دارد؛ شهر می‌تواند با آن مافیا را بزند یا اشتباه کند.",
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

    roles.push("doctor", "detective", "commando");

    return fillWithCitizens(roles, playerCount);
  },
};
