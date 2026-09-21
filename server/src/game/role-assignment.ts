import { Player } from "../players/player";
import type { Role } from "./role";

export type AssignedRole = {
  playerId: string;
  role: Role;
};

export class RoleAssignment {
  assign(
    players: Player[],
    roles: Role[]
  ): AssignedRole[] {
    if (
      players.length === 0 ||
      roles.length === 0
    ) {
      return [];
    }

    const rolePool: Role[] = [];

    for (
      let i = 0;
      i < players.length;
      i++
    ) {
      const role =
        roles[i % roles.length];

      if (!role) {
        continue;
      }

      rolePool.push(role);
    }

    this.shuffle(rolePool);

    const assignments: AssignedRole[] = [];

    for (
      let i = 0;
      i < players.length;
      i++
    ) {
      const player =
        players[i];

      const role =
        rolePool[i];

      if (!player || !role) {
        continue;
      }

      player.role = role.id;
      player.team = role.team;

      assignments.push({
        playerId: player.id,
        role,
      });
    }

    return assignments;
  }

  private shuffle(
    items: Role[]
  ): void {
    const shuffled =
      [...items];

    for (
      let i = shuffled.length - 1;
      i > 0;
      i--
    ) {
      const randomIndex =
        Math.floor(
          Math.random() * (i + 1)
        );

      const current =
        shuffled[i];

      const random =
        shuffled[randomIndex];

      if (!current || !random) {
        continue;
      }

      shuffled[i] = random;
      shuffled[randomIndex] =
        current;
    }

    for (
      let i = 0;
      i < items.length;
      i++
    ) {
      const role =
        shuffled[i];

      if (role) {
        items[i] = role;
      }
    }
  }
}