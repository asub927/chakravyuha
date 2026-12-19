import type { GameState } from "../game";

export type StoryBeat = 1 | 2 | 3 | 4;

export interface StoryCaption {
  beat: StoryBeat;
  speaker: string;
  line: string;
}

export const STORY_CAPTIONS: Record<StoryBeat, StoryCaption> = {
  1: {
    beat: 1,
    speaker: "Abhimanyu",
    line: "Only I know how to break the Chakravyuha.",
  },
  2: {
    beat: 2,
    speaker: "Jayadratha",
    line: "The Pandavas go no further.",
  },
  3: {
    beat: 3,
    speaker: "Drona & Karna",
    line: "You learned to enter, boy—did Arjuna teach you the way out?",
  },
  4: {
    beat: 4,
    speaker: "Abhimanyu",
    line: "Then I will carve my own!",
  },
};

export class StoryRun {
  private readonly fired = new Set<StoryBeat>();

  reset(): void {
    this.fired.clear();
  }

  opening(state: GameState): StoryCaption | null {
    if (this.fired.has(1)) return null;
    if (state.player.zone !== "rim" || state.turn !== 0) return null;
    this.fired.add(1);
    return STORY_CAPTIONS[1];
  }

  afterTurn(state: GameState): StoryCaption | null {
    if (!this.fired.has(4) && state.sanctumClaimed) {
      this.fired.add(4);
      return STORY_CAPTIONS[4];
    }
    if (!this.fired.has(3) && state.player.zone === 1) {
      this.fired.add(3);
      return STORY_CAPTIONS[3];
    }
    if (!this.fired.has(2) && state.player.zone === 2) {
      this.fired.add(2);
      return STORY_CAPTIONS[2];
    }
    return null;
  }
}
