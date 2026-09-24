import type { GameAction } from "./action";

export class ActionManager {
  private actions = new Map<string, GameAction>();

  register(action: GameAction) {
    if (this.actions.has(action.id)) {
      return false;
    }

    this.actions.set(action.id, action);

    return true;
  }

  registerMany(actions: GameAction[]) {
    let registered = 0;

    for (const action of actions) {
      if (this.register(action)) {
        registered++;
      }
    }

    return registered;
  }

  getAction(actionId: string) {
    return this.actions.get(actionId);
  }

  hasAction(actionId: string) {
    return this.actions.has(actionId);
  }

  getActions() {
    return Array.from(this.actions.values());
  }

  remove(actionId: string) {
    return this.actions.delete(actionId);
  }

  clear() {
    this.actions.clear();
  }
}