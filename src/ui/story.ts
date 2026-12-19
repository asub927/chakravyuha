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
    speaker: "Guru Drona",
    line: "You learned to enter, boy—did Arjuna teach you the way out?",
  },
  4: {
    beat: 4,
    speaker: "Abhimanyu",
    line: "Then I will carve my own!",
  },
};