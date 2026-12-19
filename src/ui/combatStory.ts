import { ringAtPosition } from "../combat/arena";
import type { CombatState } from "../combat/types";
import { STORY_CAPTIONS, type StoryBeat, type StoryCaption } from "./story";

export class CombatStory {
  private readonly fired = new Set<StoryBeat>();

  reset(): void {
    this.fired.clear();
  }

  opening(): StoryCaption | null {
    if (this.fired.has(1)) return null;
    this.fired.add(1);
    return STORY_CAPTIONS[1];
  }

  poll(state: CombatState): StoryCaption | null {
    if (!this.fired.has(4) && state.sanctumClaimed) {
      this.fired.add(4);
      return STORY_CAPTIONS[4];
    }
    const zone = ringAtPosition(state.player.pos);
    if (!this.fired.has(3) && zone === 1) {
      this.fired.add(3);
      return STORY_CAPTIONS[3];
    }
    if (!this.fired.has(2) && zone === 2) {
      this.fired.add(2);
      return STORY_CAPTIONS[2];
    }
    return null;
  }
}