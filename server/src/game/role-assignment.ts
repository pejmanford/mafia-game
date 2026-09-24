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

    const uniqueRoles = roles.filter(
      (role) => !role.repeatable
    );

    const repeatableRoles = roles.filter(
      (role) => role.repeatable
    );

    if (
      players.length > uniqueRoles.length &&
      repeatableRoles.length === 0
    ) {
      return [];
    }

    const rolePool: Role[] = [];

    const shuffledUniqueRoles =
      this.shuffle([
        ...uniqueRoles,
      ]);

    for (
      const role of shuffledUniqueRoles
    ) {
      if (
        rolePool.length >= players.length
      ) {
        break;
      }

      rolePool.push(role);
    }

    let repeatableIndex = 0;

    while (
      rolePool.length < players.length
    ) {
      const role =
        repeatableRoles[
          repeatableIndex %
            repeatableRoles.length
        ];

      if (!role) {
        return [];
      }

      rolePool.push(role);

      repeatableIndex++;
    }

    this.shuffle(rolePool);

    const assignments: AssignedRole[] = [];

    for (
      let i = 0;
      i < players.length;
      i++
    ) {
      const player = players[i];
      const role = rolePool[i];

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
  ): Role[] {
    const result = [...items];

    for (
      let i = result.length - 1;
      i > 0;
      i--
    ) {
      const randomIndex =
        Math.floor(
          Math.random() * (i + 1)
        );

      const current = result[i];
      const random =
        result[randomIndex];

      if (!current || !random) {
        continue;
      }

      result[i] = random;
      result[randomIndex] = current;
    }

    return result;
  }
}