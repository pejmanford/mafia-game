import type { Scenario } from "../scenario";

export const classicScenario: Scenario = {
  id: "classic",
  name: "Classic",
  minPlayers: 6,
  maxPlayers: 30,

  roles: [
    {
      id: "godfather",
      name: "Godfather",
      team: "MAFIA",
      actionType: "NIGHT",
    },
    {
      id: "mafia",
      name: "Mafia",
      team: "MAFIA",
      actionType: "NIGHT",
    },
    {
      id: "citizen",
      name: "Citizen",
      team: "CITIZEN",
      actionType: "NONE",
    },
  ],

  phases: [
    {
      id: "introduction",
      type: "INTRODUCTION",
      name: "Introduction",
      durationSeconds: 60,
      nextPhaseId: "day-1",
    },
    {
      id: "day-1",
      type: "DAY",
      name: "Day 1",
      durationSeconds: 300,
      nextPhaseId: "night-1",
    },
    {
      id: "night-1",
      type: "NIGHT",
      name: "Night 1",
      durationSeconds: 180,
      nextPhaseId: "day-2",
    },
    {
      id: "day-2",
      type: "DAY",
      name: "Day 2",
      durationSeconds: 300,
      nextPhaseId: "night-2",
    },
    {
      id: "night-2",
      type: "NIGHT",
      name: "Night 2",
      durationSeconds: 180,
      nextPhaseId: "finished",
    },
    {
      id: "finished",
      type: "FINISHED",
      name: "Finished",
      durationSeconds: 0,
    },
  ],
};