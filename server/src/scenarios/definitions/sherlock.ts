import {
  defaultTiming,
  fillWithCitizens,
  mafiaCountFor,
  type Scenario,
} from "../scenario.ts";

/**
 * Sherlock scenario: full role reveal on investigation instead of a team check.
 * Stronger than the detective, so the doctor is dropped and the mafia deck
 * keeps the standard size; the town's edge is information, not protection.
 */
export const sherlockScenario: Scenario = {
  id: "sherlock",
  name: "شرلوک",
  description:
    "شرلوک نقش دقیق بازیکنان را می‌بیند؛ بدون پزشک، شهر با اطلاعات به‌جای محافظت بازی می‌کند.",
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

    roles.push("sherlock");

    return fillWithCitizens(roles, playerCount);
  },
};
