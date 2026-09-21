import type { Role } from "./role";

export const roleDefinitions: Role[] = [
  {
    id: "godfather",
    name: "Godfather",
    team: "MAFIA",
    actionType: "NIGHT",
    actions: ["kill"],
    repeatable: false,
  },
  {
    id: "doctor",
    name: "Doctor",
    team: "CITIZEN",
    actionType: "NIGHT",
    actions: ["heal"],
    repeatable: false,
  },
  {
    id: "sherlock",
    name: "Sherlock",
    team: "CITIZEN",
    actionType: "NIGHT",
    actions: ["investigate"],
    repeatable: false,
  },
  {
    id: "mafia",
    name: "Mafia",
    team: "MAFIA",
    actionType: "NIGHT",
    actions: ["kill"],
    repeatable: false,
  },
  {
    id: "citizen",
    name: "Citizen",
    team: "CITIZEN",
    actionType: "NONE",
    actions: [],
    repeatable: true,
  },
];