import type { Role } from "./role";
import { roleDefinitions } from "./role-definitions";

export class RoleManager {
  private roles = new Map<string, Role>();

  constructor() {
    this.registerMany(roleDefinitions);
  }

  register(role: Role) {
    if (this.roles.has(role.id)) {
      return false;
    }

    this.roles.set(role.id, role);

    return true;
  }

  registerMany(roles: Role[]) {
    let registered = 0;

    for (const role of roles) {
      if (this.register(role)) {
        registered++;
      }
    }

    return registered;
  }

  getRole(roleId: string) {
    return this.roles.get(roleId);
  }

  hasRole(roleId: string) {
    return this.roles.has(roleId);
  }

  getRoles() {
    return Array.from(this.roles.values());
  }

  getRoleActions(roleId: string) {
    return (
      this.roles.get(roleId)?.actions ?? []
    );
  }

  canRolePerformAction(
    roleId: string,
    actionId: string
  ) {
    const role = this.roles.get(roleId);

    if (!role) {
      return false;
    }

    return (
      role.actions?.includes(actionId) ?? false
    );
  }
}