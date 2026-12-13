import {
  defaultTiming,
  fillWithCitizens,
  mafiaCountFor,
  type Scenario,
} from "../scenario.ts";

/**
 * Godfather scenario adds an investigator so the town has real information.
 * The doctor keeps the investigator alive long enough to matter.
 */
export const godfatherScenario: Scenario = {
  id: "godfather",
  name: "پدرخوانده",
  description:
    "بازپرس در بازی هست و پدرخوانده برای او شهروند دیده می‌شود؛ شهر باید با استدلال جلو برود.",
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
