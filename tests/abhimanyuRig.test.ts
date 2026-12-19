import { describe, expect, it } from "vitest";
import {
  abhimanyuAnimState,
  createAbhimanyuRig,
  getDrawStage,
  updateAbhimanyuRig,
} from "../src/game/characters/abhimanyuRig";
import { CHARGED_SHOT_MAX, PERFECT_SHOT_MAX } from "../src/combat/constants";

describe("AbhimanyuRig", () => {
  it("maps draw stages 0 through 3", () => {
    expect(getDrawStage(false, 0)).toBe(0);
    expect(getDrawStage(true, 0.1)).toBe(1);
    expect(getDrawStage(true, CHARGED_SHOT_MAX * 0.6)).toBe(2);
    expect(getDrawStage(true, (CHARGED_SHOT_MAX + PERFECT_SHOT_MAX) / 2)).toBe(3);
  });

  it("transitions to dodge and hides nocked arrow on release", () => {
    const rig = createAbhimanyuRig();
    updateAbhimanyuRig(
      rig,
      {
        time: 0,
        aim: { x: 0, z: 1 },
        moveSpeed: 0,
        drawing: true,
        drawTime: 0.5,
        dodgeTime: 0,
        dodgeDir: { x: 0, z: 0 },
        hitFlash: false,
        shotReleased: false,
      },
      1 / 60,
    );
    expect(abhimanyuAnimState(rig).drawStage).toBeGreaterThan(0);
    expect(rig.nockedArrow.visible).toBe(true);

    updateAbhimanyuRig(
      rig,
      {
        time: 0.1,
        aim: { x: 0, z: 1 },
        moveSpeed: 0,
        drawing: false,
        drawTime: 0,
        dodgeTime: 0,
        dodgeDir: { x: 0, z: 0 },
        hitFlash: false,
        shotReleased: true,
      },
      1 / 60,
    );
    expect(abhimanyuAnimState(rig).state).toBe("release");
    expect(rig.nockedArrow.visible).toBe(false);

    updateAbhimanyuRig(
      rig,
      {
        time: 0.2,
        aim: { x: 0, z: 1 },
        moveSpeed: 0,
        drawing: false,
        drawTime: 0,
        dodgeTime: 0.2,
        dodgeDir: { x: 1, z: 0 },
        hitFlash: false,
        shotReleased: false,
      },
      1 / 60,
    );
    expect(abhimanyuAnimState(rig).state).toBe("dodge");
  });
});